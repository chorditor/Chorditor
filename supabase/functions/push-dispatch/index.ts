// ───────────────────────────────────────────────────────────
// push-dispatch : 중단인지형 + 성적형/연동형 + 넛지 자동 발송 디스패처 (cron 호출)
//   윈백은 push-winback 함수로 분리됨(2026-07-31) — 윈백은 하루 1회.
//   이 함수는 유저별 접속 시간대 패턴(16시조/2045조)으로 개인화되어 하루 1인 1건만 발송됨.
//   발송 시각은 유저 기기의 현지 시각 기준(push_tokens.tz, 없으면 Asia/Seoul):
//   cron 이 15분마다 호출 → get_push_due_users() 가 "지금 현지 시각이 16:00 또는 20:45 이고
//   그게 자기 조인 유저"만 돌려줌 → 그 유저만 대상. 해당자가 없으면 바로 종료.
//   조 분류는 매 호출 시 analytics_events 를 현지 시간으로 다시 집계하므로, 접속 패턴이
//   바뀌면 자동으로 갱신됨(별도 캐시/저장 없음).
//   ?time_slot= 파라미터는 더 이상 쓰지 않음(옛 cron 이 붙여 보내도 무시).
//
//   1순위) get_quiz_abandoned_targets() + get_scale_abandoned_targets()
//          — 중단인지형, 퀴즈·스케일 동등 경쟁(2026-07-31 스케일 추가) 유저당 랜덤 1개
//   2순위) get_quiz_pattern_targets() + get_quiz_link_targets()
//          + get_scale_pattern_targets() + get_scale_link_targets()
//          — 성적형(누적평균 기준 레벨업/챌린지·재정비)과 연동형(마지막 세션 기준 →
//            나머지 훈련 랜덤 추천)을 퀴즈·스케일 4개 소스 동등 경쟁, 유저당 랜덤 1개
//   3순위) get_nudge_targets()          — 위 조건에 아무것도 해당 안 되는 유저 캐치올.
//          유휴 0~2일(3일↑은 push-winback 담당). 마지막 훈련 재유도(repeat) /
//          페르소나별 추천(persona, push_nudge_persona 테이블) 50:50.
//
//   한국어가 아닌 기기(push_tokens.lang = en·ja·es)는 같은 category 의 push_templates_<lang> 문구로 바꿔 발송.
//   스케일 쪽 RPC/테이블이 없는 환경(스케일 푸시 SQL 미배포)에서는 스케일 없이 동작.
//
//   같은 호출 안에서 하루 1인 1건: 위 순서대로 우선순위 적용, 이미 발송된 user_id는
//   다음 단계에서 스킵(sentUsers Set).
//
//   ⚠️ Supabase CLI 미사용 → Dashboard 에디터 직접 붙여넣기 배포.
//   Dashboard 배포는 단일 파일이라 ../_shared/fcm.ts import 불가 →
//   FCM 발송 로직을 이 파일 안에 인라인으로 포함 (self-contained).
//   호출:  pg_cron 이 매일 16:00 KST / 20:45 KST 에 각각 HTTP POST
// ───────────────────────────────────────────────────────────

import { SignJWT, importPKCS8 } from 'https://esm.sh/jose@5.9.6';

interface ServiceAccount {
  client_email: string;
  private_key: string;
  project_id: string;
  token_uri: string;
}

function loadServiceAccount(): ServiceAccount {
  const raw = Deno.env.get('FIREBASE_SERVICE_ACCOUNT');
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT not set');
  return JSON.parse(raw) as ServiceAccount;
}

async function getAccessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const key = await importPKCS8(sa.private_key, 'RS256');
  const jwt = await new SignJWT({
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
  })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(sa.client_email)
    .setSubject(sa.client_email)
    .setAudience(sa.token_uri)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);

  const resp = await fetch(sa.token_uri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  if (!resp.ok) throw new Error(`token error ${resp.status}: ${await resp.text()}`);
  const json = await resp.json();
  return json.access_token as string;
}

async function fcmSend(
  sa: ServiceAccount,
  accessToken: string,
  token: string,
  title: string,
  body: string,
  data: Record<string, string> = {},
): Promise<{ ok: boolean; status: number; text: string }> {
  const url = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;
  const message = {
    message: {
      token,
      notification: { title, body },
      data,
      android: {
        priority: 'HIGH',
        notification: { channel_id: 'chorditor_push' },
      },
    },
  };
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(message),
  });
  return { ok: resp.ok, status: resp.status, text: await resp.text() };
}

interface NudgeTarget {
  user_id: string;
  token: string;
  platform: string | null;
  nickname: string | null;
  last_training: string | null;   // 가장 최근 활동한 훈련(없으면 null)
  rec_training: string;           // 페르소나 추천 훈련
  rec_levels: string;             // 딥링크에 넘길 레벨값(콤마 다중값 가능)
  rec_difficulty: string | null;  // combo 전용 low/high
  // 유형 연계(push_nudge_server.sql 2026-11-02). 옛 SQL 이 라이브면 없을 수 있어 optional.
  persona?: string | null;
  engagement_type?: string | null; // heavy_user / habitual / immersive / light_user / insufficient_data
  pref_type?: string | null;       // comping / soloing / harmony / toolkit / unclassified
  least_area?: string | null;      // 선호 패턴을 뺀 반주·솔로·화성 중 가장 덜 한 영역
}

interface QuizPatternTarget {
  user_id: string;
  token: string;
  platform: string | null;
  category: 'quiz_level_up' | 'quiz_challenge' | 'quiz_reinforce';
  level_id: string;
  next_level_id: string | null;
  challenge_id: string | null;
}

interface QuizAbandonedTarget {
  user_id: string;
  token: string;
  platform: string | null;
  level_id: string;
}

interface QuizLinkTarget {
  user_id: string;
  token: string;
  platform: string | null;
  level_id: string;
}

interface ScaleAbandonedTarget {
  user_id: string;
  token: string;
  platform: string | null;
  nickname: string | null;
  scale_key: string;
}

interface ScaleLinkTarget {
  user_id: string;
  token: string;
  platform: string | null;
  nickname: string | null;
  scale_key: string;
}

interface ScalePatternTarget {
  user_id: string;
  token: string;
  platform: string | null;
  nickname: string | null;
  category: 'scale_level_up' | 'scale_reinforce';
  scale_key: string;
  next_scale_key: string | null;
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

// 일반 넛지 대상 조회. DB 캐시가 빈 첫 호출은 REST 시간 제한(8초)에 걸려 500 이 날 수 있고,
// 직후 다시 부르면 0.5초 안에 끝남(2026-11-02 실측) → 실패하면 잠깐 쉬고 최대 3번까지 재시도.
async function fetchNudgeTargets(): Promise<NudgeTarget[]> {
  let lastErr = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_nudge_targets`, {
        method: 'POST',
        headers: {
          'apikey': SERVICE_ROLE,
          'Authorization': `Bearer ${SERVICE_ROLE}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
      });
      if (resp.ok) return await resp.json();
      lastErr = `${resp.status}: ${await resp.text()}`;
    } catch (e) {
      lastErr = String(e);
    }
    if (attempt < 3) await new Promise(r => setTimeout(r, 1500));
  }
  throw new Error(`nudge targets error ${lastErr}`);
}

async function fetchQuizPatternTargets(): Promise<QuizPatternTarget[]> {
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_quiz_pattern_targets`, {
    method: 'POST',
    headers: {
      'apikey': SERVICE_ROLE,
      'Authorization': `Bearer ${SERVICE_ROLE}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  if (!resp.ok) throw new Error(`quiz pattern targets error ${resp.status}: ${await resp.text()}`);
  return await resp.json();
}

async function fetchQuizAbandonedTargets(): Promise<QuizAbandonedTarget[]> {
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_quiz_abandoned_targets`, {
    method: 'POST',
    headers: {
      'apikey': SERVICE_ROLE,
      'Authorization': `Bearer ${SERVICE_ROLE}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  if (!resp.ok) throw new Error(`quiz abandoned targets error ${resp.status}: ${await resp.text()}`);
  return await resp.json();
}

async function fetchQuizLinkTargets(): Promise<QuizLinkTarget[]> {
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_quiz_link_targets`, {
    method: 'POST',
    headers: {
      'apikey': SERVICE_ROLE,
      'Authorization': `Bearer ${SERVICE_ROLE}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  if (!resp.ok) throw new Error(`quiz link targets error ${resp.status}: ${await resp.text()}`);
  return await resp.json();
}

async function fetchScaleAbandonedTargets(): Promise<ScaleAbandonedTarget[]> {
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_scale_abandoned_targets`, {
    method: 'POST',
    headers: {
      'apikey': SERVICE_ROLE,
      'Authorization': `Bearer ${SERVICE_ROLE}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  if (resp.status === 404) return []; // 스케일 푸시 SQL 미배포 환경 — 스케일 없이 진행
  if (!resp.ok) throw new Error(`scale abandoned targets error ${resp.status}: ${await resp.text()}`);
  return await resp.json();
}

async function fetchScaleLinkTargets(): Promise<ScaleLinkTarget[]> {
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_scale_link_targets`, {
    method: 'POST',
    headers: {
      'apikey': SERVICE_ROLE,
      'Authorization': `Bearer ${SERVICE_ROLE}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  if (resp.status === 404) return []; // 스케일 푸시 SQL 미배포 환경 — 스케일 없이 진행
  if (!resp.ok) throw new Error(`scale link targets error ${resp.status}: ${await resp.text()}`);
  return await resp.json();
}

async function fetchScalePatternTargets(): Promise<ScalePatternTarget[]> {
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_scale_pattern_targets`, {
    method: 'POST',
    headers: {
      'apikey': SERVICE_ROLE,
      'Authorization': `Bearer ${SERVICE_ROLE}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  if (resp.status === 404) return []; // 스케일 푸시 SQL 미배포 환경 — 스케일 없이 진행
  if (!resp.ok) throw new Error(`scale pattern targets error ${resp.status}: ${await resp.text()}`);
  return await resp.json();
}

// level_id → 표시이름 맵 + 플레이 가능한 레벨 집합 (quiz_level_names 테이블, 소프트코딩)
//   playable=false 는 아직 미구현 레벨(9·10·11·c3) — 딥링크 대상에서 제외해야 함.
async function fetchLevelNames(): Promise<{ names: Record<string, string>; namesBy: Record<string, Record<string, string>>; playable: Set<string> }> {
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/quiz_level_names?select=*`, {
    headers: { 'apikey': SERVICE_ROLE, 'Authorization': `Bearer ${SERVICE_ROLE}` },
  });
  if (!resp.ok) throw new Error(`quiz level names error ${resp.status}: ${await resp.text()}`);
  // deno-lint-ignore no-explicit-any
  const rows: any[] = await resp.json(); // display_name_<lang> 컬럼은 push_i18n.sql 로 추가
  return {
    names: Object.fromEntries(rows.map(r => [r.level_id, r.display_name])),
    namesBy: Object.fromEntries(['en', 'ja', 'es'].map(l =>
      [l, Object.fromEntries(rows.map(r => [r.level_id, r[`display_name_${l}`] ?? r.display_name]))])),
    playable: new Set(rows.filter(r => r.playable).map(r => r.level_id)),
  };
}

// scale_key → 표시이름 맵 (scale_level_names 테이블, 소프트코딩)
//   display_name_<lang> 은 push_i18n.sql 로 추가됨 — 스케일 푸시를 배포할 때 같이 적용할 것.
async function fetchScaleLevelNames(): Promise<{ names: Record<string, string>; namesBy: Record<string, Record<string, string>> }> {
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/scale_level_names?select=*`, {
    headers: { 'apikey': SERVICE_ROLE, 'Authorization': `Bearer ${SERVICE_ROLE}` },
  });
  if (resp.status === 404) return { names: {}, namesBy: { en: {}, ja: {}, es: {} } }; // 스케일 푸시 SQL 미배포 환경
  if (!resp.ok) throw new Error(`scale level names error ${resp.status}: ${await resp.text()}`);
  // deno-lint-ignore no-explicit-any
  const rows: any[] = await resp.json();
  return {
    names: Object.fromEntries(rows.map(r => [r.scale_key, r.display_name])),
    namesBy: Object.fromEntries(['en', 'ja', 'es'].map(l =>
      [l, Object.fromEntries(rows.map(r => [r.scale_key, r[`display_name_${l}`] ?? r.display_name]))])),
  };
}

// ── 연동형(3번) 레벨 → 추천 콘텐츠 딥링크 매핑 ──────────────────
const SCALE_KEY_BY_LEVEL: Record<number, string> = {
  1: 'major', 2: 'pentatonic', 3: 'blues', 4: 'natural-minor', 5: 'harmonic-minor',
  6: 'secondary-iv', 7: 'secondary-v', 8: 'secondary-ii', 9: 'secondary-vi', 10: 'secondary-iii',
};
function pickRandom<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }

// ⚠️ 불변식: 푸시 목적지는 오직 title 에서만 파생된다.
//   push_message_templates.title = 그 문구가 유도하는 훈련 = 딥링크 대상.
//   목적지를 title 이외의 값(카테고리·랜덤 등)으로 정하면 타이틀과 실제 이동 화면이
//   어긋나므로, 딥링크 생성은 반드시 이 함수 한 곳만 거칠 것.
//   quizLevel = 코드맞추기 레벨(콘텐츠 난이도 매핑 기준), quizTarget = '코드 맞추기'일 때 이동할 레벨.
//   보낼 수 없는 조합은 null 반환.
function deeplinkByTitle(
  title: string,
  quizLevel: number,
  quizTarget: string | null,
): { data: Record<string, string>; deeplink: string } | null {
  if (title === '코드 맞추기') {
    const lv = quizTarget ?? String(quizLevel);
    return { data: { quizLevel: lv }, deeplink: `quiz:${lv}` };
  }
  if (title === '스케일 훈련') {
    const scaleKey = resolveScaleKey(quizLevel);
    return { data: { scaleKey }, deeplink: `scale:${scaleKey}` };
  }
  if (title === '코드반주 훈련') {
    const progNo = resolveProgressionNo(quizLevel);
    return { data: { progNo }, deeplink: `progression:${progNo}` };
  }
  if (title === '리하모니 화성학') {
    const comboChapter = resolveComboChapter(quizLevel);
    return { data: { comboChapter, comboDifficulty: 'low' }, deeplink: `combo:${comboChapter}` };
  }
  return null;
}

// title 별 후보 category (연동형). '코드 맞추기'는 유저 자격에 따라 동적으로 결정됨.
const LINK_TITLE_CATEGORY: Record<string, string> = {
  '스케일 훈련':      'quiz_link_scale',
  '코드반주 훈련':    'quiz_link_progression',
  '리하모니 화성학':   'quiz_link_combo',
};

function resolveScaleKey(quizLevel: number): string {
  const lv =
    quizLevel <= 2 ? 1 :
    quizLevel <= 5 ? pickRandom([1, 2, 3, 4]) :
    quizLevel <= 8 ? pickRandom([1, 2, 3, 4, 5]) :
    pickRandom([5, 6, 7, 8, 9, 10]);
  return SCALE_KEY_BY_LEVEL[lv];
}
function resolveProgressionNo(quizLevel: number): string {
  return quizLevel <= 4 ? '1' : quizLevel <= 8 ? '2' : '2,4';
}
function resolveComboChapter(quizLevel: number): string {
  return quizLevel <= 5 ? pickRandom(['1', '2'])
    : quizLevel <= 8 ? pickRandom(['1', '2', '3', '4'])
    : pickRandom(['3', '4', '5', '6', '7', '8']);
}

// ── 스케일 연동형(3번) 레벨(1~25) → 추천 콘텐츠 딥링크 매핑 ──────
//   코드반주(진행)는 문구에 레벨 언급이 없어 전체 범위로 고정(합의사항, 2026-07-31).
const SCALE_LINK_TITLE_CATEGORY: Record<string, string> = {
  '코드 맞추기':      'scale_link_quiz',
  '코드반주 훈련':    'scale_link_progression',
  '리하모니 화성학':   'scale_link_combo',
};

function resolveQuizFromScaleLevel(scaleLevel: number): string {
  return scaleLevel <= 5 ? pickRandom(['1', '2', '3', '4'])
    : scaleLevel <= 10 ? pickRandom(['3', '4', '5', '6', '7', '8'])
    : pickRandom(['6', '7', '8', 'c1', 'c2']);
}
function resolveComboFromScaleLevel(scaleLevel: number): string {
  return scaleLevel <= 5 ? pickRandom(['1', '2'])
    : scaleLevel <= 10 ? pickRandom(['1', '2', '3', '4'])
    : pickRandom(['3', '4', '5', '6', '7', '8']);
}
// 문구의 {레벨} 자리에 들어갈 표시값(퀴즈/조합만 레벨 언급, 코드반주(진행)는 미사용)
function scaleLinkLevelText(chosenType: string, value: string): string {
  if (chosenType === 'quiz')  return value.startsWith('c') ? `${value} 챌린지` : `레벨${value}`;
  if (chosenType === 'combo') return `${value}장`;
  return value;
}

// 스케일 연동형(3번) 전용 딥링크. quiz/combo 는 스케일 레벨 기준 버킷(위 두 함수),
// 코드반주(진행)는 레벨 무관 전체 추천(콤마 다중값, 클라이언트가 랜덤 선택).
function scaleLinkDeeplink(
  title: string, scaleLevel: number,
): { data: Record<string, string>; deeplink: string; levelText: string; levelType: string; levelValue: string } | null {
  if (title === '코드 맞추기') {
    const lv = resolveQuizFromScaleLevel(scaleLevel);
    return { data: { quizLevel: lv }, deeplink: `quiz:${lv}`, levelText: scaleLinkLevelText('quiz', lv), levelType: 'quiz', levelValue: lv };
  }
  if (title === '코드반주 훈련') {
    return { data: { progNo: '1,2,4' }, deeplink: 'progression:1,2,4', levelText: '', levelType: '', levelValue: '' };
  }
  if (title === '리하모니 화성학') {
    const chapter = resolveComboFromScaleLevel(scaleLevel);
    return {
      data: { comboChapter: chapter, comboDifficulty: 'low' },
      deeplink: `combo:${chapter}`, levelText: scaleLinkLevelText('combo', chapter),
      levelType: 'combo', levelValue: chapter,
    };
  }
  return null;
}

// 스케일 자신을 목적지로 하는 문구(중단인지형/성적형) 전용 — scale_key 를 이미 알고 있으므로
// deeplinkByTitle 의 quizLevel 기반 버킷 로직을 거치지 않고 직접 구성.
function scaleOwnDest(scaleKey: string): { data: Record<string, string>; deeplink: string } {
  return { data: { scaleKey }, deeplink: `scale:${scaleKey}` };
}

// 스케일 표시명 — '메이저 스케일' 처럼 이름 자체로 레벨을 특정하기 충분해 따옴표만 감쌈
// (퀴즈의 levelLabel 은 'N - 이름' 형식이지만 스케일은 이름이 이미 레벨을 특정함).
function scaleLabel(scaleKey: string, names: Record<string, string>): string {
  return `'${names[scaleKey] ?? scaleKey}'`;
}

function fillScalePlaceholders(
  text: string, scaleKey: string, nextScaleKey: string | null,
  nickname: string | null, names: Record<string, string>,
): string {
  let out = text;
  out = out.replaceAll('{스케일명}', scaleLabel(scaleKey, names));
  out = out.replaceAll('{닉네임}', nickname || '회원');
  if (nextScaleKey) out = out.replaceAll('{다음레벨명}', scaleLabel(nextScaleKey, names));
  return out;
}

// 지금 넛지를 받을 차례인 user_id 집합 (get_push_due_user_ids(), 현지 시각 기준 — push_due_users.sql).
async function fetchDueUsers(): Promise<Set<string>> {
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_push_due_user_ids`, {
    method: 'POST',
    headers: {
      'apikey': SERVICE_ROLE,
      'Authorization': `Bearer ${SERVICE_ROLE}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  if (!resp.ok) throw new Error(`due users error ${resp.status}: ${await resp.text()}`);
  return new Set((await resp.json()) as string[]); // 배열 한 값 — 행수 제한에 안 잘림
}

// 발송 1건 기록(CTR 분모). id를 FCM data.logId로 실어보내 클릭과 1:1 매칭.
async function logPush(row: {
  id: string; user_id: string; push_type: string;
  category?: string | null; template_id?: number | null;
  title: string; body: string; deeplink?: string | null;
}): Promise<void> {
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/push_send_log`, {
      method: 'POST',
      headers: {
        'apikey': SERVICE_ROLE,
        'Authorization': `Bearer ${SERVICE_ROLE}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal',
      },
      body: JSON.stringify(row),
    });
  } catch (_) { /* 로깅 실패가 발송을 막으면 안 됨 */ }
}

// title 균등 배분 문구 조회(get_balanced_push_message).
//   ① 자격 있는 title 중 균등 랜덤 1개 → ② 그 title 안에서 행 랜덤.
//   문구 개수가 많은 훈련으로 발송이 쏠리는 것을 방지.
async function fetchBalancedMessage(
  titles: string[], categories: string[],
): Promise<{ id: number; category: string; title: string; body: string } | null> {
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_balanced_push_message`, {
      method: 'POST',
      headers: {
        'apikey': SERVICE_ROLE,
        'Authorization': `Bearer ${SERVICE_ROLE}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_titles: titles, p_categories: categories }),
    });
    if (!resp.ok) return null;
    const rows = await resp.json();
    return rows?.[0] ?? null;
  } catch (_) {
    return null;
  }
}

// push_message_templates(category)에서 랜덤 1개 조회. 실패/빈 카테고리면 null(스킵).
async function fetchRandomMessage(category: string): Promise<{ id: number; title: string; body: string } | null> {
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_random_push_message`, {
      method: 'POST',
      headers: {
        'apikey': SERVICE_ROLE,
        'Authorization': `Bearer ${SERVICE_ROLE}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_category: category }),
    });
    if (!resp.ok) return null;
    const rows = await resp.json();
    return rows?.[0] ?? null;
  } catch (_) {
    return null;
  }
}

// 볼드 미지원(플레인 알림 텍스트) 대신 '레벨N - 이름' 작은따옴표 강조 형식
function levelLabel(levelId: string, names: Record<string, string>): string {
  const name = names[levelId] ?? levelId;
  return `'레벨${levelId} - ${name}'`;
}

function fillQuizPlaceholders(text: string, t: QuizPatternTarget, names: Record<string, string>): string {
  let out = text;
  out = out.replaceAll('{레벨명}', levelLabel(t.level_id, names));
  if (t.next_level_id) out = out.replaceAll('{다음레벨명}', levelLabel(t.next_level_id, names));
  if (t.challenge_id)  out = out.replaceAll('{챌린지명}', names[t.challenge_id] ?? '챌린지');
  return out;
}

// ── 발송 스위치(push_switch) · FCM 실패 판정 — 6개 발송 함수 공통 (2026-12-06 0단계) ──
// 스위치: 자기 type 의 enabled 가 true 일 때만 발송. 표를 못 읽으면(오류·행 없음) 보내지 않는다.
async function isPushSwitchOn(type: string): Promise<boolean> {
  try {
    const resp = await fetch(
      `${SUPABASE_URL}/rest/v1/push_switch?type=eq.${encodeURIComponent(type)}&select=enabled`,
      { headers: { 'apikey': SERVICE_ROLE, 'Authorization': `Bearer ${SERVICE_ROLE}` } },
    );
    if (!resp.ok) return false;
    const rows = await resp.json();
    return rows?.[0]?.enabled === true;
  } catch (_) {
    return false;
  }
}

// 토큰 무효 표시(행은 지우지 않음). 이미 표시된 토큰은 처음 시각을 유지(사고 시각 기준 복구용).
async function markTokenInvalid(token: string): Promise<void> {
  try {
    await fetch(
      `${SUPABASE_URL}/rest/v1/push_tokens?token=eq.${encodeURIComponent(token)}&invalid_at=is.null`,
      {
        method: 'PATCH',
        headers: {
          'apikey': SERVICE_ROLE,
          'Authorization': `Bearer ${SERVICE_ROLE}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=minimal',
        },
        body: JSON.stringify({ invalid_at: new Date().toISOString() }),
      },
    );
  } catch (_) { /* 표시 실패 = 다음 실행에 다시 실패·재표시, 발송은 계속 */ }
}

// 실행 1회의 판정 상태. 성공 1건이면 badPayloadStreak 를 0으로(발송 성공 분기에서 초기화).
interface FcmGuard { badPayloadStreak: number; aborted: string | null }
function newFcmGuard(): FcmGuard { return { badPayloadStreak: 0, aborted: null }; }

// 실패 응답 판정. 토큰 무효 표시를 했으면 true.
//   404 / UNREGISTERED / INVALID_ARGUMENT + fieldViolations.field = 'message.token' → 토큰 무효 표시
//   그 밖의 INVALID_ARGUMENT(우리 메시지 형식 오류) → 토큰 유지, 연속 5건이면 guard.aborted = 'payload_error'
async function handleFcmFailure(
  g: FcmGuard, r: { status: number; text: string }, token: string,
): Promise<boolean> {
  const err = (() => { try { return JSON.parse(r.text)?.error; } catch { return null; } })();
  const details: any[] = Array.isArray(err?.details) ? err.details : [];
  const code = details.find((d: any) => d?.errorCode)?.errorCode ?? err?.status;
  const tokenField = details.some((d: any) =>
    Array.isArray(d?.fieldViolations) && d.fieldViolations.some((v: any) => v?.field === 'message.token'));
  if (r.status === 404 || code === 'UNREGISTERED' || (code === 'INVALID_ARGUMENT' && tokenField)) {
    await markTokenInvalid(token);
    return true;
  }
  if (code === 'INVALID_ARGUMENT' && ++g.badPayloadStreak >= 5) g.aborted = 'payload_error';
  return false;
}

// ── 다국어 푸시 (push_templates_<lang>) ─────────────────────
//   대상 선정·딥링크는 한국어 문구(title=목적지) 기준으로 그대로 결정하고,
//   기기 언어(push_tokens.lang)가 아래 목록에 있으면 보내기 직전에 같은 category 의
//   그 언어 문구로 바꿔 끼움. category ↔ 목적지 훈련은 1:1 이라 title 이 딥링크와 어긋나지 않음.
//   문구를 못 찾으면 한국어 그대로 발송. 언어 추가 = 목록에 코드 추가 + push_templates_<lang> 테이블.
const PUSH_LANGS = ['en', 'ja', 'es'] as const;
type PushLang = typeof PUSH_LANGS[number];

const TRAINING_NAME_I18N: Record<PushLang, Record<string, string>> = {
  en: { quiz: 'Chord Quiz', scale: 'Scale Blocks', progression: 'Chord Accompaniment', combo: 'Reharm Quiz' },
  ja: { quiz: 'コードクイズ', scale: 'スケールブロック', progression: 'コード伴奏', combo: 'リハモクイズ' },
  es: { quiz: 'Quiz de Acordes', scale: 'Bloques de Escalas', progression: 'Acompañamiento de Acordes', combo: 'Quiz de Reharm' },
};

// 레벨·장 표기
const L10N: Record<PushLang, {
  level: (n: string) => string; chapter: (n: string) => string;
  levelLabel: (n: string, name: string) => string; challenge: string;
}> = {
  en: { level: n => `Level ${n}`, chapter: n => `Chapter ${n}`, levelLabel: (n, name) => `Level ${n}: ${name}`, challenge: 'Challenge' },
  ja: { level: n => `レベル${n}`, chapter: n => `第${n}章`, levelLabel: (n, name) => `レベル${n}「${name}」`, challenge: 'チャレンジ' },
  es: { level: n => `Nivel ${n}`, chapter: n => `Capítulo ${n}`, levelLabel: (n, name) => `Nivel ${n}: ${name}`, challenge: 'Desafío' },
};

// 기기 토큰 → 언어 (한국어가 아닌 기기만). get_push_token_langs() 는 { token: lang } 객체 한 값 —
// 행 단위 응답은 최대 행수(기본 1000)에서 잘리기 때문. 구버전 앱은 lang 을 안 보내 'ko' 로 남는다.
async function fetchTokenLangs(): Promise<Map<string, PushLang>> {
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_push_token_langs`, {
      method: 'POST',
      headers: {
        'apikey': SERVICE_ROLE,
        'Authorization': `Bearer ${SERVICE_ROLE}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
    if (!resp.ok) return new Map();
    const obj = (await resp.json()) as Record<string, string>;
    const out = new Map<string, PushLang>();
    for (const [token, lang] of Object.entries(obj)) {
      if ((PUSH_LANGS as readonly string[]).includes(lang)) out.set(token, lang as PushLang);
    }
    return out;
  } catch (_) {
    return new Map();
  }
}

// 언어·category 별 문구(호출 1회 동안 캐시) → 랜덤 1개
const i18nTemplateCache = new Map<string, { title: string; body: string }[]>();
async function fetchRandomMessageI18n(lang: PushLang, category: string): Promise<{ title: string; body: string } | null> {
  const key = `${lang}:${category}`;
  let rows = i18nTemplateCache.get(key);
  if (!rows) {
    try {
      const resp = await fetch(
        `${SUPABASE_URL}/rest/v1/push_templates_${lang}?select=title,body&active=is.true&category=eq.${encodeURIComponent(category)}`,
        { headers: { 'apikey': SERVICE_ROLE, 'Authorization': `Bearer ${SERVICE_ROLE}` } },
      );
      rows = resp.ok ? await resp.json() : [];
    } catch (_) {
      rows = [];
    }
    i18nTemplateCache.set(key, rows!);
  }
  return rows!.length ? rows![Math.floor(Math.random() * rows!.length)] : null;
}

type TplCtx = Record<string, string | null | undefined>;

// placeholder 치환. 닉네임 호칭은 문구에서 대괄호로 감싸 둔다: "[{name}, ]your week…", "[{name}さん、]…"
//   닉네임이 있으면 대괄호만 벗기고, 없으면 대괄호 구간을 통째로 뺀다(언어와 무관).
//   뺀 뒤 문장이 라틴 소문자로 시작하면 대문자로 올린다("your week…" → "Your week…").
function fillTpl(text: string, ctx: TplCtx): string {
  const name = ctx.name || '';
  let out = text.replace(/\[([^\[\]]*\{name\}[^\[\]]*)\]/g, (_m, seg: string) => (name ? seg : ''));
  out = out.replaceAll('{name}', () => name);
  for (const [k, v] of Object.entries(ctx)) {
    if (k !== 'name' && v != null) out = out.replaceAll(`{${k}}`, () => v);
  }
  if (!name) out = out.replace(/^[a-zà-öø-ÿ]/, c => c.toUpperCase());
  return out;
}

async function localize(lang: PushLang, category: string, ctx: TplCtx = {}): Promise<{ title: string; body: string } | null> {
  const msg = await fetchRandomMessageI18n(lang, category);
  if (!msg) return null;
  return { title: fillTpl(msg.title, ctx), body: fillTpl(msg.body, ctx) };
}

// 레벨 표시: "Level 3: Essential Chords" / "レベル3「必須コード」" (챌린지 c1~c3 은 이름만)
function levelLabelI18n(lang: PushLang, levelId: string, names: Record<string, string>): string {
  const name = names[levelId] ?? levelId;
  return levelId.startsWith('c') ? name : L10N[lang].levelLabel(levelId, name);
}
// 스케일 연동형 {level_short}: "Level 3" / "Chapter 3" / 챌린지는 이름
function levelShortI18n(lang: PushLang, type: string, value: string, names: Record<string, string>): string {
  if (type === 'quiz')  return value.startsWith('c') ? (names[value] ?? L10N[lang].challenge) : L10N[lang].level(value);
  if (type === 'combo') return L10N[lang].chapter(value);
  return value;
}

// 훈련 id → 표시명. 일반넛지의 title(=목적지) 과 {훈련명}/{추천컨텐츠} 치환에 공용.
const TRAINING_NAME: Record<string, string> = {
  quiz: '코드 맞추기',
  scale: '스케일 훈련',
  progression: '코드반주 훈련',
  combo: '리하모니 화성학',
};

// 스케일 훈련 레벨(1~25) → scale-level.html ?key= 슬러그 (scale-training.html data-key 와 동일)
const SCALE_SLUG_BY_LEVEL: Record<string, string> = {
  '1': 'major', '2': 'pentatonic', '3': 'blues', '4': 'natural-minor', '5': 'harmonic-minor',
  '6': 'secondary-iv', '7': 'secondary-v', '8': 'secondary-ii', '9': 'secondary-vi', '10': 'secondary-iii',
  '11': 'ionian', '12': 'dorian', '13': 'phrygian', '14': 'lydian', '15': 'mixolydian',
  '16': 'aeolian', '17': 'locrian', '18': 'melodic-minor', '19': 'altered', '20': 'phrygian-dominant',
  '21': 'lydian-dominant', '22': 'mixolydian-b9b13', '23': 'mixolydian-b13', '24': 'locrian-sharp2',
  '25': 'locrian-sharp6',
};
// scale_key → 레벨 숫자(위 맵의 역방향). 스케일 연동형(3번)에서 scale_key → 레벨버킷 계산에 사용.
const SCALE_LEVEL_BY_KEY: Record<string, number> = Object.fromEntries(
  Object.entries(SCALE_SLUG_BY_LEVEL).map(([lv, key]) => [key, parseInt(lv, 10)]),
);

// 일반넛지 딥링크: 훈련 + 레벨범위(push_nudge_persona.levels) → FCM data.
//   progression/combo 는 콤마 다중값을 클라이언트가 직접 필터·랜덤 처리하므로 그대로 전달
//   (미구현 레벨이 섞여 있어도 클라이언트가 걸러냄 → 구현되면 자동 포함).
//   quiz/scale 은 단일값만 받으므로 여기서 1개 선택. quiz 는 미구현 레벨 제외 필요.
function nudgeDeeplink(
  training: string, levels: string, difficulty: string | null, playableQuiz: Set<string>,
): { data: Record<string, string>; deeplink: string } | null {
  const base: Record<string, string> = { entry: 'nudge' };
  const list = levels.split(',').map(s => s.trim()).filter(Boolean);
  if (!list.length) return null;

  if (training === 'quiz') {
    const usable = list.filter(lv => playableQuiz.has(lv));
    if (!usable.length) return null;           // 전부 미구현 레벨이면 스킵
    const lv = pickRandom(usable);
    return { data: { ...base, quizLevel: lv }, deeplink: `quiz:${lv}` };
  }
  if (training === 'scale') {
    const usable = list.filter(lv => SCALE_SLUG_BY_LEVEL[lv]);
    if (!usable.length) return null;
    const slug = SCALE_SLUG_BY_LEVEL[pickRandom(usable)];
    return { data: { ...base, scaleKey: slug }, deeplink: `scale:${slug}` };
  }
  if (training === 'progression') {
    return { data: { ...base, progNo: levels }, deeplink: `progression:${levels}` };
  }
  if (training === 'combo') {
    return {
      data: { ...base, comboChapter: levels, comboDifficulty: difficulty || 'low' },
      deeplink: `combo:${levels}:${difficulty || 'low'}`,
    };
  }
  return null;
}

// ── 일반넛지 유형 연계 추천 (2026-11-02) ──────────────────────────
//   잘 쓰는 유저(heavy_user·habitual)는 선호 패턴 영역의 훈련을 추천한다.
//     같은 레벨 70% / 한 단계 위 20% / 덜 하는 영역 10% (비율은 NUDGE_MIX 한 곳)
//   · 레벨 = push_nudge_persona 의 페르소나 레벨 범위(실제로 자주 쓰는 레벨을 따로 집계하지는 않음)
//   · 한 단계 위 = 다음 페르소나의 같은 훈련 범위. 최상위거나 해당 훈련 행이 없으면 같은 레벨로
//   · 덜 하는 영역 = SQL 의 least_area. 해당 영역에 이 페르소나 행이 없으면 같은 레벨로
//   잘 안 쓰는 유저, 툴킷·미분류 선호, 프로필 없는 유저는 null → 기존 repeat/persona 50:50 그대로.
const NUDGE_ACTIVE_TYPES = ['heavy_user', 'habitual'];
const NUDGE_MIX = { same: 0.7, up: 0.2 };   // 나머지(0.1)는 덜 하는 영역
const PERSONA_TIERS = ['unboxing', 'beginner', 'sheet_reader', 'home_master'];
const AREA_TRAININGS: Record<string, string[]> = {
  comping: ['quiz', 'progression'],   // 반주: 코드 맞추기 · 코드반주
  soloing: ['scale'],
  harmony: ['combo'],
};

interface NudgePersonaRow {
  persona: string; training: string; levels: string; difficulty: string | null; priority: number;
}

async function fetchNudgePersonaRows(): Promise<NudgePersonaRow[]> {
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/push_nudge_persona?select=*&active=is.true`, {
      headers: { 'apikey': SERVICE_ROLE, 'Authorization': `Bearer ${SERVICE_ROLE}` },
    });
    return resp.ok ? await resp.json() : [];
  } catch (_) {
    return [];
  }
}

// priority 가중 랜덤(낮을수록 자주) — get_nudge_targets 의 `order by random() * priority` 와 같은 규칙
function pickByPriority(rows: NudgePersonaRow[]): NudgePersonaRow {
  let best = rows[0];
  let bestScore = Infinity;
  for (const r of rows) {
    const score = Math.random() * r.priority;   // 행마다 한 번만 뽑아 비교
    if (score < bestScore) { best = r; bestScore = score; }
  }
  return best;
}

function pickSegmentRec(
  t: NudgeTarget, rows: NudgePersonaRow[],
): { rec: { training: string; levels: string; difficulty: string | null }; bucket: 'same' | 'up' | 'other' } | null {
  if (!t.persona || !t.engagement_type || !NUDGE_ACTIVE_TYPES.includes(t.engagement_type)) return null;
  const prefTrainings = t.pref_type ? AREA_TRAININGS[t.pref_type] : undefined;
  if (!prefTrainings) return null;   // 툴킷·미분류·값 없음
  const rowsFor = (persona: string, trainings: string[]) =>
    rows.filter(r => r.persona === persona && trainings.includes(r.training));

  const same = rowsFor(t.persona, prefTrainings);
  if (!same.length) return null;

  let pool = same;
  let bucket: 'same' | 'up' | 'other' = 'same';
  const roll = Math.random();
  if (roll >= NUDGE_MIX.same) {
    if (roll < NUDGE_MIX.same + NUDGE_MIX.up) {
      const i = PERSONA_TIERS.indexOf(t.persona);
      const next = i >= 0 ? PERSONA_TIERS[i + 1] : undefined;
      const up = next ? rowsFor(next, prefTrainings) : [];
      if (up.length) { pool = up; bucket = 'up'; }
    } else {
      const otherTrainings = t.least_area ? AREA_TRAININGS[t.least_area] : undefined;
      const other = otherTrainings ? rowsFor(t.persona, otherTrainings) : [];
      if (other.length) { pool = other; bucket = 'other'; }
    }
  }
  const pick = pickByPriority(pool);
  return { rec: { training: pick.training, levels: pick.levels, difficulty: pick.difficulty }, bucket };
}

Deno.serve(async (_req) => {
  try {
    // 발송 스위치(push_switch.nudge)가 꺼졌거나 못 읽으면 아무것도 보내지 않음
    if (!(await isPushSwitchOn('nudge'))) {
      return new Response(JSON.stringify({ skipped: 'switch_off' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 테스트용: ?user_id=xxx 붙이면 그 유저 하나로만 좁혀서 발송(운영 cron은 파라미터 없이 호출하므로 영향 없음)
    const testUserId = new URL(_req.url).searchParams.get('user_id');
    // 테스트용: ?all=1 붙이면 발송 시각과 무관하게 전체 대상. (?user_id= 도 시각 무관)
    const ignoreTime = !!testUserId || new URL(_req.url).searchParams.get('all') === '1';

    // 지금 현지 시각이 발송 시간인 유저만 대상. 없으면 FCM 인증·대상 조회 전에 바로 종료.
    const dueUsers = ignoreTime ? null : await fetchDueUsers();
    if (dueUsers && dueUsers.size === 0) {
      return new Response(JSON.stringify({ skipped: 'no_due_users' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const matchesTimeSlot = (userId: string) => !dueUsers || dueUsers.has(userId);

    const sa = loadServiceAccount();
    const accessToken = await getAccessToken(sa);

    // 하루 1인 1건(이 호출 안에서) 보장 — 발송 완료된 user_id 여기 누적, 이후 단계에서 스킵
    const sentUsers = new Set<string>();
    let pruned = 0;
    // FCM 실패 판정 상태 — 세 단계(중단인지형·성적형·일반 넛지)에 걸쳐 하나. 형식 오류 연속 5건이면 이후 전부 중단.
    const guard = newFcmGuard();

    // 레벨 표시이름(성적형·중단인지형 공용) + 플레이 가능 레벨(일반넛지 딥링크용) — 한 번만 조회
    const { names: levelNames, namesBy: levelNamesBy, playable: playableQuiz } = await fetchLevelNames();
    const { names: scaleNames, namesBy: scaleNamesBy } = await fetchScaleLevelNames();
    const tokenLangs = await fetchTokenLangs();

    // ── 1순위: 중단인지형 — 퀴즈·스케일 동등 경쟁, 유저당 랜덤 1개 ──
    type AbandonedCandidate =
      | { source: 'quiz';  t: QuizAbandonedTarget }
      | { source: 'scale'; t: ScaleAbandonedTarget };

    const [quizAbandonedRaw, scaleAbandonedRaw] = await Promise.all([
      fetchQuizAbandonedTargets(), fetchScaleAbandonedTargets(),
    ]);

    const byUser1 = new Map<string, AbandonedCandidate[]>();
    let quizAbandonedCount = 0, scaleAbandonedCount = 0;
    const push1 = (userId: string, c: AbandonedCandidate) => {
      if (sentUsers.has(userId) || (testUserId && userId !== testUserId) || !matchesTimeSlot(userId)) return;
      if (c.source === 'quiz') quizAbandonedCount++; else scaleAbandonedCount++;
      const arr = byUser1.get(userId) ?? [];
      arr.push(c);
      byUser1.set(userId, arr);
    };
    for (const t of quizAbandonedRaw)  push1(t.user_id, { source: 'quiz',  t });
    for (const t of scaleAbandonedRaw) push1(t.user_id, { source: 'scale', t });

    let aSent = 0, aFailed = 0, aSkipped = 0;
    for (const [userId, candidates] of byUser1) {
      if (guard.aborted) break;
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      const token = pick.t.token;
      const lang: PushLang = tokenLangs.get(token) ?? 'en';

      if (pick.source === 'quiz') {
        const t = pick.t;
        const msg = await fetchRandomMessage('quiz_abandoned');
        if (!msg) { aSkipped++; continue; }
        let title = msg.title;
        let body = msg.body.replaceAll('{레벨명}', levelLabel(t.level_id, levelNames));
        let templateId: number | null = msg.id;
        // 중단인지형은 "풀던 레벨로 돌아가기"라 title 은 항상 '코드 맞추기' 고정.
        // 목적지는 다른 경로와 동일하게 title 에서 파생시켜 불일치 가능성을 없앰.
        const dest = deeplinkByTitle(msg.title, parseInt(t.level_id, 10), t.level_id);
        if (!dest) { aSkipped++; continue; }
        const logId = crypto.randomUUID();
        if (tokenLangs.has(token)) {
          const en = await localize(lang, 'quiz_abandoned', { level: levelLabelI18n(lang, t.level_id, levelNamesBy[lang]) });
          if (en) { title = en.title; body = en.body; templateId = null; }
        }
        const data = { ...dest.data, entry: 'quiz_abandoned', logId };
        const r = await fcmSend(sa, accessToken, token, title, body, data);
        if (r.ok) {
          guard.badPayloadStreak = 0;
          await logPush({
            id: logId, user_id: userId, push_type: 'quiz_abandoned',
            category: 'quiz_abandoned', template_id: templateId,
            title, body, deeplink: dest.deeplink,
          });
          sentUsers.add(userId); aSent++;
        } else {
          aFailed++;
          if (await handleFcmFailure(guard, r, token)) pruned++;
        }
      } else {
        const t = pick.t;
        const msg = await fetchRandomMessage('scale_abandoned');
        if (!msg) { aSkipped++; continue; }
        let title = msg.title;
        let body = fillScalePlaceholders(msg.body, t.scale_key, null, t.nickname, scaleNames);
        let templateId: number | null = msg.id;
        const dest = scaleOwnDest(t.scale_key);
        const logId = crypto.randomUUID();
        if (tokenLangs.has(token)) {
          const en = await localize(lang, 'scale_abandoned', {
            name: t.nickname, scale: scaleNamesBy[lang][t.scale_key] ?? t.scale_key,
          });
          if (en) { title = en.title; body = en.body; templateId = null; }
        }
        const data = { ...dest.data, entry: 'scale_abandoned', logId };
        const r = await fcmSend(sa, accessToken, token, title, body, data);
        if (r.ok) {
          guard.badPayloadStreak = 0;
          await logPush({
            id: logId, user_id: userId, push_type: 'scale_abandoned',
            category: 'scale_abandoned', template_id: templateId,
            title, body, deeplink: dest.deeplink,
          });
          sentUsers.add(userId); aSent++;
        } else {
          aFailed++;
          if (await handleFcmFailure(guard, r, token)) pruned++;
        }
      }
    }

    // ── 2순위: 성적형·연동형 — 퀴즈·스케일 4가지 소스 동등 경쟁, 유저당 랜덤 1개 ──
    //   (중단인지형 받은 유저 제외). 소스: quizStat/quizLink/scaleStat/scaleLink.
    type Pattern2Candidate =
      | { source: 'quizStat';  t: QuizPatternTarget }
      | { source: 'quizLink';  t: QuizLinkTarget }
      | { source: 'scaleStat'; t: ScalePatternTarget }
      | { source: 'scaleLink'; t: ScaleLinkTarget };

    const [quizStatRaw, quizLinkRaw, scaleStatRaw, scaleLinkRaw] = await Promise.all([
      fetchQuizPatternTargets(), fetchQuizLinkTargets(),
      fetchScalePatternTargets(), fetchScaleLinkTargets(),
    ]);

    const byUser2 = new Map<string, Pattern2Candidate[]>();
    let quizStatCount = 0, quizLinkCount = 0, scaleStatCount = 0, scaleLinkCount = 0;
    const push2 = (userId: string, c: Pattern2Candidate) => {
      if (sentUsers.has(userId) || (testUserId && userId !== testUserId) || !matchesTimeSlot(userId)) return;
      if (c.source === 'quizStat') quizStatCount++;
      else if (c.source === 'quizLink') quizLinkCount++;
      else if (c.source === 'scaleStat') scaleStatCount++;
      else scaleLinkCount++;
      const arr = byUser2.get(userId) ?? [];
      arr.push(c);
      byUser2.set(userId, arr);
    };
    for (const t of quizStatRaw)  push2(t.user_id, { source: 'quizStat',  t });
    for (const t of quizLinkRaw)  push2(t.user_id, { source: 'quizLink',  t });
    for (const t of scaleStatRaw) push2(t.user_id, { source: 'scaleStat', t });
    for (const t of scaleLinkRaw) push2(t.user_id, { source: 'scaleLink', t });

    let qSent = 0, qFailed = 0, qSkipped = 0;       // quiz_pattern
    let lSent = 0, lFailed = 0, lSkipped = 0;       // quiz_link
    let sqSent = 0, sqFailed = 0, sqSkipped = 0;    // scale_pattern
    let slSent = 0, slFailed = 0, slSkipped = 0;    // scale_link

    for (const [userId, candidates] of byUser2) {
      if (guard.aborted) break;
      const quizStat  = candidates.find(c => c.source === 'quizStat')?.t  as QuizPatternTarget  | undefined;
      const quizLink  = candidates.find(c => c.source === 'quizLink')?.t  as QuizLinkTarget     | undefined;
      const scaleStat = candidates.find(c => c.source === 'scaleStat')?.t as ScalePatternTarget | undefined;
      const scaleLink = candidates.find(c => c.source === 'scaleLink')?.t as ScaleLinkTarget    | undefined;
      const token = (quizStat ?? quizLink ?? scaleStat ?? scaleLink)!.token;
      const lang: PushLang = tokenLangs.get(token) ?? 'en';

      // 콘텐츠 난이도 매핑 기준: 퀴즈 쪽(연동형 우선, 없으면 성적형 레벨) / 스케일 쪽(scale_key→레벨숫자)
      const quizLevel = quizLink ? parseInt(quizLink.level_id, 10)
        : quizStat ? parseInt(quizStat.level_id, 10) : null;
      const scaleLevel = scaleLink ? SCALE_LEVEL_BY_KEY[scaleLink.scale_key]
        : scaleStat ? SCALE_LEVEL_BY_KEY[scaleStat.scale_key] : null;

      // '코드 맞추기'로 뽑혔을 때 이동할 레벨: level_up→다음레벨 / challenge→챌린지 / reinforce→현재
      const quizTarget = quizStat
        ? (quizStat.category === 'quiz_level_up'   ? quizStat.next_level_id :
           quizStat.category === 'quiz_challenge'  ? quizStat.challenge_id  :
           quizStat.level_id)
        : null;

      // 이 유저가 받을 자격이 있는 title/category 만 후보로 — 그 안에서 title 균등 랜덤
      const titles: string[] = [];
      const categories: string[] = [];
      if (quizStat)  { titles.push('코드 맞추기'); categories.push(quizStat.category); }
      if (scaleStat) { titles.push('스케일 훈련'); categories.push(scaleStat.category); }
      if (quizLink) {
        for (const [title, category] of Object.entries(LINK_TITLE_CATEGORY)) {
          if (deeplinkByTitle(title, quizLevel!, null) === null) continue; // 보낼 수 없는 조합 제외
          titles.push(title);
          categories.push(category);
        }
      }
      if (scaleLink) {
        for (const [title, category] of Object.entries(SCALE_LINK_TITLE_CATEGORY)) {
          titles.push(title);
          categories.push(category);
        }
      }
      if (!titles.length) continue;

      const msg = await fetchBalancedMessage(titles, categories);
      if (!msg) { qSkipped++; continue; }

      let dest: { data: Record<string, string>; deeplink: string } | null = null;
      let body = '';
      let pushType = '';
      let enCtx: TplCtx = {};

      if (msg.category === 'quiz_level_up' || msg.category === 'quiz_challenge' || msg.category === 'quiz_reinforce') {
        pushType = 'quiz_pattern';
        dest = deeplinkByTitle(msg.title, quizLevel!, quizTarget);
        body = fillQuizPlaceholders(msg.body, quizStat!, levelNames);
        enCtx = {
          level: levelLabelI18n(lang, quizStat!.level_id, levelNamesBy[lang]),
          next_level: quizStat!.next_level_id ? levelLabelI18n(lang, quizStat!.next_level_id, levelNamesBy[lang]) : undefined,
          challenge: quizStat!.challenge_id ? (levelNamesBy[lang][quizStat!.challenge_id] ?? L10N[lang].challenge) : undefined,
        };
      } else if (msg.category === 'scale_level_up' || msg.category === 'scale_reinforce') {
        pushType = 'scale_pattern';
        const destKey = msg.category === 'scale_level_up'
          ? (scaleStat!.next_scale_key ?? scaleStat!.scale_key)
          : scaleStat!.scale_key;
        dest = scaleOwnDest(destKey);
        body = fillScalePlaceholders(msg.body, scaleStat!.scale_key, scaleStat!.next_scale_key, scaleStat!.nickname, scaleNames);
        enCtx = {
          name: scaleStat!.nickname,
          scale: scaleNamesBy[lang][scaleStat!.scale_key] ?? scaleStat!.scale_key,
          next_scale: scaleStat!.next_scale_key
            ? (scaleNamesBy[lang][scaleStat!.next_scale_key] ?? scaleStat!.next_scale_key) : undefined,
        };
      } else if (msg.category.startsWith('scale_link_')) {
        pushType = 'scale_link';
        const linkDest = scaleLinkDeeplink(msg.title, scaleLevel!);
        if (linkDest) {
          dest = { data: linkDest.data, deeplink: linkDest.deeplink };
          body = msg.body.replaceAll('{닉네임}', scaleLink!.nickname || '회원').replaceAll('{레벨}', linkDest.levelText);
          enCtx = {
            name: scaleLink!.nickname,
            level_short: levelShortI18n(lang, linkDest.levelType, linkDest.levelValue, levelNamesBy[lang]),
          };
        }
      } else { // quiz_link_*
        pushType = 'quiz_link';
        dest = deeplinkByTitle(msg.title, quizLevel!, null);
        body = msg.body.replaceAll('{레벨명}', levelLabel(quizLink!.level_id, levelNames));
        enCtx = { level: levelLabelI18n(lang, quizLink!.level_id, levelNamesBy[lang]) };
      }

      if (!dest) {
        if (pushType === 'quiz_pattern') qSkipped++;
        else if (pushType === 'scale_pattern') sqSkipped++;
        else if (pushType === 'scale_link') slSkipped++;
        else lSkipped++;
        continue;
      }

      const logId = crypto.randomUUID();
      let title = msg.title;
      let templateId: number | null = msg.id;
      if (tokenLangs.has(token)) {
        const en = await localize(lang, msg.category, enCtx);
        if (en) { title = en.title; body = en.body; templateId = null; }
      }
      const data = { ...dest.data, entry: pushType, category: msg.category, logId };
      const r = await fcmSend(sa, accessToken, token, title, body, data);
      if (r.ok) {
        guard.badPayloadStreak = 0;
        await logPush({
          id: logId, user_id: userId, push_type: pushType,
          category: msg.category, template_id: templateId,
          title, body, deeplink: dest.deeplink,
        });
        sentUsers.add(userId);
        if (pushType === 'quiz_pattern') qSent++;
        else if (pushType === 'scale_pattern') sqSent++;
        else if (pushType === 'scale_link') slSent++;
        else lSent++;
      } else {
        if (pushType === 'quiz_pattern') qFailed++;
        else if (pushType === 'scale_pattern') sqFailed++;
        else if (pushType === 'scale_link') slFailed++;
        else lFailed++;
        if (await handleFcmFailure(guard, r, token)) pruned++;
      }
    }

    // ── 3순위: 일반 넛지 발송 (성적형·중단인지형 받은 유저 제외) ──
    //   잘 쓰는 유저(헤비·습관형)는 선호 패턴 추천(pickSegmentRec) — 같은 레벨/한 단계 위/덜 하는 영역.
    //   그 외 유저는 repeat(마지막 훈련 한 번 더) / persona(페르소나 추천) 50:50.
    //   단, 훈련 기록이 전혀 없으면 repeat 이 성립하지 않으므로 persona 로 발송.
    const nudgeTargetsRaw = await fetchNudgeTargets();
    const nudgeTargets = nudgeTargetsRaw.filter(t =>
      !sentUsers.has(t.user_id) && (!testUserId || t.user_id === testUserId) && matchesTimeSlot(t.user_id));
    let nSent = 0, nFailed = 0, nSkipped = 0;
    const segCount = { same: 0, up: 0, other: 0 };   // 유형 연계로 보낸 건수(버킷별)
    const personaRows = nudgeTargets.length ? await fetchNudgePersonaRows() : [];
    for (const t of nudgeTargets) {
      if (guard.aborted) break;
      const lang: PushLang = tokenLangs.get(t.token) ?? 'en';
      // 잘 쓰는 유저는 선호 패턴 추천(seg), 그 외는 기존 repeat/persona 50:50
      const seg = pickSegmentRec(t, personaRows);
      const kind: 'repeat' | 'persona' =
        (!seg && t.last_training && Math.random() < 0.5) ? 'repeat' : 'persona';
      // 기존 페르소나 추천: SQL 의 rec_* 는 한 번의 호출 안에서 같은 페르소나 전원에게 똑같이 나오므로
      // (2026-11-02 확인) 유저마다 push_nudge_persona 행에서 priority 가중 랜덤으로 다시 뽑는다.
      // 행을 못 가져왔거나 페르소나 행이 없으면 SQL 값을 그대로 쓴다.
      const ownRows = t.persona ? personaRows.filter(r => r.persona === t.persona) : [];
      const legacyRec = ownRows.length
        ? (() => { const p = pickByPriority(ownRows); return { training: p.training, levels: p.levels, difficulty: p.difficulty }; })()
        : { training: t.rec_training, levels: t.rec_levels, difficulty: t.rec_difficulty };
      const rec = seg ? seg.rec : legacyRec;

      // 목적지 훈련 → title. 다른 경로와 동일하게 title 이 곧 딥링크 대상.
      const trainingOf = (r: { training: string }) => (kind === 'repeat' ? t.last_training! : r.training);
      let useRec = rec;
      let dest = kind === 'repeat'
        ? { data: { entry: 'nudge', trainingHome: trainingOf(rec) }, deeplink: `${trainingOf(rec)}:home` }
        : nudgeDeeplink(rec.training, rec.levels, rec.difficulty, playableQuiz);
      // 유형 연계 추천이 보낼 수 없는 조합이면(미구현 레벨 등) 기존 페르소나 추천으로 대체
      if (!dest && seg) {
        useRec = legacyRec;
        dest = nudgeDeeplink(useRec.training, useRec.levels, useRec.difficulty, playableQuiz);
      } else if (dest && seg) {
        segCount[seg.bucket]++;
      }
      if (!dest) { nSkipped++; continue; }
      const training = trainingOf(useRec);

      const nudgeCategory = kind === 'repeat' ? 'nudge_repeat' : 'nudge_persona';
      const msg = await fetchRandomMessage(nudgeCategory);
      if (!msg) { nSkipped++; continue; }

      const trainingName = TRAINING_NAME[training] ?? training;
      let title = msg.title;
      let templateId: number | null = msg.id;
      let body = msg.body
        .replaceAll('{닉네임}', t.nickname || '회원')
        .replaceAll('{훈련명}', trainingName)
        .replaceAll('{추천컨텐츠}', trainingName);

      const logId = crypto.randomUUID();
      const data = { ...dest.data, logId };
      // 일반넛지 title 은 훈련명이 아니라 DB의 중립 문구를 그대로 사용.
      // 훈련을 지칭하지 않으므로 어떤 딥링크가 붙어도 불일치가 생기지 않음.
      if (tokenLangs.has(t.token)) {
        const trainingNameEn = TRAINING_NAME_I18N[lang][training] ?? training;
        const en = await localize(lang, nudgeCategory, { name: t.nickname, training: trainingNameEn, pick: trainingNameEn });
        if (en) { title = en.title; body = en.body; templateId = null; }
      }
      const r = await fcmSend(sa, accessToken, t.token, title, body, data);
      if (r.ok) {
        guard.badPayloadStreak = 0;
        await logPush({
          id: logId, user_id: t.user_id, push_type: 'nudge',
          category: nudgeCategory,
          template_id: templateId, title, body, deeplink: dest.deeplink,
        });
        sentUsers.add(t.user_id);
        nSent++;
      } else {
        nFailed++;
        if (await handleFcmFailure(guard, r, t.token)) pruned++;
      }
    }

    return new Response(JSON.stringify({
      due_users: dueUsers ? dueUsers.size : 'all',
      abandoned: { quiz: quizAbandonedCount, scale: scaleAbandonedCount, sent: aSent, failed: aFailed, skipped: aSkipped },
      quiz_pattern: { targets: quizStatCount, sent: qSent, failed: qFailed, skipped: qSkipped },
      quiz_link: { targets: quizLinkCount, sent: lSent, failed: lFailed, skipped: lSkipped },
      scale_pattern: { targets: scaleStatCount, sent: sqSent, failed: sqFailed, skipped: sqSkipped },
      scale_link: { targets: scaleLinkCount, sent: slSent, failed: slFailed, skipped: slSkipped },
      nudge:   { targets: nudgeTargets.length,   sent: nSent, failed: nFailed, skipped: nSkipped, segment: segCount },
      pruned,
      aborted: guard.aborted,
    }), { headers: { 'Content-Type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
});
