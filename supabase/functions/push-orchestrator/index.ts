// ───────────────────────────────────────────────────────────
// push-orchestrator : 푸시 3단계 중앙 조율 (공지 · 피크 충전 · 넛지를 한 함수에서)
//   요청서 = hub/submissions/2026-12-06_push-design_request_push-stage3-orchestrator.md
//   push-dispatch 를 복사해 만듦(넛지 문구·딥링크·다국어 코드는 그대로). 피크 판정은 push-peak-full,
//   공지 대상 조건은 push-broadcast 와 같다.
//
//   실행: pg_cron 5분마다 POST. 본문 {"dry_run": true} 이면 기록·발송 없이 판정 결과만 push_orchestrator_dryrun 에 남김
//         (dry_run 은 스위치·잠금과 무관). 시험 공지: {"dry_run": true, "test_broadcast": {"title","body","window_start","window_end"}}
//         ?user_id=<id> 를 붙이면 그 유저만 판정(시각 규칙은 그대로).
//
//   순서
//     1) push_switch.orchestrator 가 false 면 종료(switch_off)   2) 실행 잠금(300초)
//     3) 설정 표 push_schedule_config 를 읽음. 못 읽으면 보내지 않음
//     4) 발송 가능 유저 = get_orchestrator_users() — 토큰은 push_sendable_tokens(무효·거절 제외)에서만
//     5) 유형 순위: 1 공지 → 2 피크 → 3 넛지. 한 실행에서 유저당 하나만, 밀린 것은 다음 실행에서 다시 판정
//        공지: 캠페인 범위(없으면 설정 기본) · scheduled_at 이후 첫 현지 범위 · hash(user+캠페인) 칸 · 48시간 뒤 마감 · 앱 사용 중/미접속 무관
//        피크: 2단계 판정(get_peak_full_targets) + 피크 범위 + 앱 사용 중(5분)·미접속 30일 제외
//        넛지: 하루 1회 · hash(user+현지 날짜) 칸 · 앱 사용 중·미접속 30일·대조군 제외 · D2(오늘 학습 → 학습+4시간, 이어가기 유형만)
//     6) 발송량 상한(넛지만): max(volume_min, 지난 7일 같은 시각 넛지 평균 × volume_multiplier) 초과면 넛지 전부 보류(volume_guard)
//        값은 push_orchestrator_params(없으면 50·2). 발송은 send_concurrency(기본 20)명씩 동시에
//     7) 문구 검증(빈 값·{ } null undefined NaN) → 그 유저만 건너뜀
//     8) push_send_log 에 먼저 기록(유일 인덱스 user_id·slot·once_key) → 기록됐을 때만 그 유저의 토큰 전부에 같은 logId 로 발송
//        FCM 결과는 fcm_status(ok/failed)로 표시, 행은 지우지 않음. 무효 토큰 표시·형식 오류 5연속 중단은 0단계 규칙 그대로
//
//   ⚠️ Supabase CLI 미사용 → Dashboard 에디터 직접 붙여넣기 배포(단일 파일, _shared import 불가, FCM 인라인).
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

function pickRandom<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }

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

// ═══════════════════════════════════════════════════════════
// 3단계 orchestrator 전용 코드 (2026-12-06)
// ═══════════════════════════════════════════════════════════

// 판정 기준값. 요청서 설정 표 항목(범위·간격·식사·공지 기본)은 push_schedule_config, 아래는 결정값(D1·D2·§1)이라 코드에 둠.
const IN_APP_MS = 5 * 60 * 1000;            // D1 앱 사용 중 = 발송 직전 5분 안 앱 활동
const LEARN_GAP_MS = 4 * 3600 * 1000;       // D2 마지막 학습 + 4시간
const INACTIVE_MS = 30 * 86400 * 1000;      // §1 ③ 미접속 30일 이상 제외(넛지·피크만, 공지는 Q3로 제외 안 함)

// 운영 값(서버 설정 표 push_orchestrator_params, 재배포 없이 다음 실행부터 반영).
//   표나 행이 없으면 아래 기본값(요청서 §3-3 7번 값)으로 동작 — 상한·속도는 안전 쪽 기본값이 있어 발송을 멈출 이유가 없음.
interface Params { volumeMin: number; volumeMultiplier: number; sendConcurrency: number; broadcastMaxPerRun: number }
async function fetchParams(): Promise<Params> {
  const p: Params = { volumeMin: 50, volumeMultiplier: 2, sendConcurrency: 20, broadcastMaxPerRun: 100 };
  try {
    const r = await rest('push_orchestrator_params?select=key,value');
    if (!r.ok) return p;
    for (const row of await r.json() as { key: string; value: number }[]) {
      const v = Number(row.value);
      if (!Number.isFinite(v) || v <= 0) continue;
      if (row.key === 'volume_min') p.volumeMin = v;
      if (row.key === 'volume_multiplier') p.volumeMultiplier = v;
      if (row.key === 'send_concurrency') p.sendConcurrency = Math.min(50, Math.max(1, Math.floor(v)));
      // 한 실행에서 보내는 공지 수 상한(Edge Function 자원 한도 대응, 2026-12-06). 넘친 유저는 다음 실행에서 다시 판정.
      if (row.key === 'broadcast_max_per_run') p.broadcastMaxPerRun = Math.max(1, Math.floor(v));
    }
  } catch (_) { /* 기본값 */ }
  return p;
}
const BROADCAST_HOURS = 48;                 // Q4 공지 캠페인 유지 시간

// 넛지 우선순위 표 — 위에서부터 먼저. 유저마다 처음으로 문구가 만들어지는 항목 하나만 보낸다.
//   todayOk     = 오늘 학습한 유저(D2)에게도 보낼 수 있는 "이어가기" 유형
//   learnedOnly = 오늘 학습한 유저에게만 쓰는 항목(아래 scale_pattern 전체 항목의 균등 배분을 학습 안 한 유저에겐 그대로 두려고)
//   ▶ 4단계 여정 유형은 이 배열에 끼워 넣는다(예: { source: 'journey_quiz_resume', categories: [...], todayOk: true }).
interface NudgePriority { source: 'journey' | 'scale_abandoned' | 'scale_pattern' | 'general'; categories: string[]; todayOk: boolean; learnedOnly?: boolean }
const NUDGE_PRIORITY: NudgePriority[] = [
  // 4단계 여정 넛지(A·B·D·E·F·G) — 유형별 순서·오늘 학습 허용은 buildJourney 안. 해당 없으면 아래 훈련 넛지로
  { source: 'journey', categories: [], todayOk: true },
  { source: 'scale_abandoned', categories: ['scale_abandoned'], todayOk: true },
  { source: 'scale_pattern', categories: ['scale_level_up'], todayOk: true, learnedOnly: true },
  { source: 'scale_pattern', categories: ['scale_level_up', 'scale_reinforce', 'scale_link_quiz', 'scale_link_progression', 'scale_link_combo'], todayOk: false },
  { source: 'general', categories: ['nudge_repeat', 'nudge_persona'], todayOk: false },
];

const H = () => ({ 'apikey': SERVICE_ROLE, 'Authorization': `Bearer ${SERVICE_ROLE}`, 'Content-Type': 'application/json' });
function rest(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...H(), ...(init.headers as Record<string, string> ?? {}) } });
}
async function rpc<T>(name: string, body: unknown = {}): Promise<T> {
  const r = await rest(`rpc/${name}`, { method: 'POST', body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${name} ${r.status}: ${await r.text()}`);
  return await r.json() as T;
}

// ── 설정 표 ───────────────────────────────────────────────
interface TimeRange { start: number; end: number; step: number }   // 분(0~1440), end 미포함
interface Schedule {
  day: TimeRange; nudgeWeekday: TimeRange[]; nudgeWeekend: TimeRange[]; nudgeExclude: TimeRange[]; peak: TimeRange[]; broadcastDefault: TimeRange;
}
const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fmtMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const inRange = (m: number, r: TimeRange) => m >= r.start && m < r.end;

async function fetchSchedule(): Promise<Schedule | null> {
  try {
    const r = await rest('push_schedule_config?select=kind,day_type,start_time,end_time,step_min&active=is.true');
    if (!r.ok) return null;
    const rows: { kind: string; day_type: string; start_time: string; end_time: string; step_min: number | null }[] = await r.json();
    const rg = (x: typeof rows[number]): TimeRange => ({ start: toMin(x.start_time), end: toMin(x.end_time), step: x.step_min ?? 5 });
    const day = rows.find(x => x.kind === 'day');
    const bd = rows.find(x => x.kind === 'broadcast_default');
    if (!day || !bd) return null;   // 표를 못 읽은 것과 같게 → 보내지 않음
    return {
      day: rg(day),
      nudgeWeekday: rows.filter(x => x.kind === 'nudge' && x.day_type !== 'weekend').map(rg),
      nudgeWeekend: rows.filter(x => x.kind === 'nudge' && x.day_type !== 'weekday').map(rg),
      nudgeExclude: rows.filter(x => x.kind === 'nudge_exclude').map(rg),
      peak: rows.filter(x => x.kind === 'peak').map(rg),
      broadcastDefault: rg(bd),
    };
  } catch (_) {
    return null;
  }
}

// 범위를 간격 칸으로 나눈 칸 시작 시각 목록(제외 시간에 걸린 칸은 뺌)
function slotStarts(ranges: TimeRange[], exclude: TimeRange[]): number[] {
  const out: number[] = [];
  for (const r of ranges) for (let m = r.start; m < r.end; m += r.step) if (!exclude.some(e => inRange(m, e))) out.push(m);
  return out.sort((a, b) => a - b);
}

// ── 현지 시각 ─────────────────────────────────────────────
interface Local { date: string; min: number; weekend: boolean }
function localAt(tz: string | null, at: Date): Local {
  const f = (zone: string): Local => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23',
    }).formatToParts(at).map(x => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, min: (Number(p.hour) % 24) * 60 + Number(p.minute), weekend: p.weekday === 'Sat' || p.weekday === 'Sun' };
  };
  try { return f(tz || 'Asia/Seoul'); } catch (_) { return f('Asia/Seoul'); }
}
const nextDate = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86400e3).toISOString().slice(0, 10);

// FNV-1a 32비트 — 칸 배정용(같은 입력이면 항상 같은 칸)
function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (const c of new TextEncoder().encode(s)) { h ^= c; h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

function badText(s: string | null | undefined): boolean {
  return !s || !s.trim() || /[{}]|\bnull\b|\bundefined\b|\bNaN\b/.test(s);
}

// ── 대상 ──────────────────────────────────────────────────
interface OToken { t: string; l: string | null; p: string | null; n: boolean; k: boolean }
interface OUser { u: string; tz: string; tk: OToken[]; la: string | null; ll: string | null; ho: boolean }

interface PeakFullTarget { user_id: string; token: string; platform: string | null; candidate_full_at: string }

interface BroadcastCampaign {
  id: number; title: string; body: string; scheduled_at: string; status: string;
  window_start: string | null; window_end: string | null;
}

async function markNotified(userId: string, candidateFullAt: string): Promise<void> {
  await rpc('mark_peak_full_notified', { p_user_id: userId, p_at: candidateFullAt });
}

async function fetchPeakMessage(): Promise<{ id: number | null; title: string; body: string }> {
  return (await fetchRandomMessage('peak_full'))
    ?? { id: null, title: '픽이 가득 찼어요!', body: '픽 30개 완충! 지금 코드 연습을 시작해보세요.' };
}

// 오늘(유저 현지) 넛지를 이미 받은 유저. 옛 경로(slot 없음, 전환 당일 dispatch 발송분)도 현지 날짜로 판정.
async function fetchRecentNudges(): Promise<{ user_id: string; sent_at: string; slot: string | null; once_key: string | null }[]> {
  const since = new Date(Date.now() - 36 * 3600e3).toISOString();
  const r = await rest(`push_send_log?select=user_id,sent_at,slot,once_key&push_type=in.(nudge,journey,scale_abandoned,scale_pattern,scale_link)&sent_at=gte.${since}`);
  if (!r.ok) throw new Error(`recent nudges ${r.status}: ${await r.text()}`);
  return await r.json();
}

// ── 판정 결과 ─────────────────────────────────────────────
type Slot = 'broadcast' | 'peak' | 'boost' | 'nudge';
interface Msg {
  push_type: string; category: string; title: string; body: string;
  data: Record<string, string>; deeplink: string | null; template_id: number | null;
}
interface Decision extends Msg {
  user: OUser; slot: Slot; once_key: string; send_date: string; assigned_slot: string | null;
  local_time: string; tokens: string[]; lang: string; after?: () => Promise<void>; broadcastId?: number;
}
interface Skip {
  user_id: string; slot: Slot; reason: string; category?: string; assigned_slot?: string | null;
  local_time?: string; send_date?: string;
}

function userLang(u: OUser): PushLang | null {
  const l = u.tk[0]?.l;
  return l && (PUSH_LANGS as readonly string[]).includes(l) ? l as PushLang : null;
}

// ── 넛지 문구 만들기 (push-dispatch 의 세 단계 본문을 유저 1명 단위로 옮김) ──
interface NudgeCtx {
  scaleNames: Record<string, string>; scaleNamesBy: Record<string, Record<string, string>>;
  levelNamesBy: Record<string, Record<string, string>>; playableQuiz: Set<string>; personaRows: NudgePersonaRow[];
}

async function buildScaleAbandoned(u: OUser, rows: ScaleAbandonedTarget[], lang: PushLang | null, c: NudgeCtx): Promise<Msg | null> {
  const t = rows[Math.floor(Math.random() * rows.length)];
  const msg = await fetchRandomMessage('scale_abandoned');
  if (!msg) return null;
  let title = msg.title;
  let body = fillScalePlaceholders(msg.body, t.scale_key, null, t.nickname, c.scaleNames);
  let templateId: number | null = msg.id;
  const dest = scaleOwnDest(t.scale_key);
  if (lang) {
    const en = await localize(lang, 'scale_abandoned', { name: t.nickname, scale: c.scaleNamesBy[lang][t.scale_key] ?? t.scale_key });
    if (en) { title = en.title; body = en.body; templateId = null; }
  }
  return {
    push_type: 'scale_abandoned', category: 'scale_abandoned', title, body,
    data: { ...dest.data, entry: 'scale_abandoned' }, deeplink: dest.deeplink, template_id: templateId,
  };
}

async function buildScalePattern(
  scaleStat: ScalePatternTarget | undefined, scaleLink: ScaleLinkTarget | undefined,
  allowed: string[], lang: PushLang | null, c: NudgeCtx,
): Promise<Msg | null> {
  const titles: string[] = [];
  const categories: string[] = [];
  if (scaleStat && allowed.includes(scaleStat.category)) { titles.push('스케일 훈련'); categories.push(scaleStat.category); }
  if (scaleLink) {
    for (const [title, category] of Object.entries(SCALE_LINK_TITLE_CATEGORY)) {
      if (allowed.includes(category)) { titles.push(title); categories.push(category); }
    }
  }
  if (!titles.length) return null;
  const msg = await fetchBalancedMessage(titles, categories);
  if (!msg) return null;
  const langKey = lang ?? 'en';
  const scaleLevel = scaleLink ? SCALE_LEVEL_BY_KEY[scaleLink.scale_key]
    : scaleStat ? SCALE_LEVEL_BY_KEY[scaleStat.scale_key] : null;

  let dest: { data: Record<string, string>; deeplink: string } | null = null;
  let body = '';
  let pushType = '';
  let enCtx: TplCtx = {};
  if ((msg.category === 'scale_level_up' || msg.category === 'scale_reinforce') && scaleStat) {
    pushType = 'scale_pattern';
    const destKey = msg.category === 'scale_level_up' ? (scaleStat.next_scale_key ?? scaleStat.scale_key) : scaleStat.scale_key;
    dest = scaleOwnDest(destKey);
    body = fillScalePlaceholders(msg.body, scaleStat.scale_key, scaleStat.next_scale_key, scaleStat.nickname, c.scaleNames);
    enCtx = {
      name: scaleStat.nickname,
      scale: c.scaleNamesBy[langKey][scaleStat.scale_key] ?? scaleStat.scale_key,
      next_scale: scaleStat.next_scale_key ? (c.scaleNamesBy[langKey][scaleStat.next_scale_key] ?? scaleStat.next_scale_key) : undefined,
    };
  } else if (msg.category.startsWith('scale_link_') && scaleLink && scaleLevel != null) {
    pushType = 'scale_link';
    const linkDest = scaleLinkDeeplink(msg.title, scaleLevel);
    if (linkDest) {
      dest = { data: linkDest.data, deeplink: linkDest.deeplink };
      body = msg.body.replaceAll('{닉네임}', scaleLink.nickname || '회원').replaceAll('{레벨}', linkDest.levelText);
      enCtx = { name: scaleLink.nickname, level_short: levelShortI18n(langKey, linkDest.levelType, linkDest.levelValue, c.levelNamesBy[langKey]) };
    }
  }
  if (!dest) return null;
  let title = msg.title;
  let templateId: number | null = msg.id;
  if (lang) {
    const en = await localize(lang, msg.category, enCtx);
    if (en) { title = en.title; body = en.body; templateId = null; }
  }
  return {
    push_type: pushType, category: msg.category, title, body,
    data: { ...dest.data, entry: pushType, category: msg.category }, deeplink: dest.deeplink, template_id: templateId,
  };
}

async function buildGeneral(t: NudgeTarget, lang: PushLang | null, c: NudgeCtx): Promise<Msg | null> {
  const seg = pickSegmentRec(t, c.personaRows);
  const kind: 'repeat' | 'persona' = (!seg && t.last_training && Math.random() < 0.5) ? 'repeat' : 'persona';
  const ownRows = t.persona ? c.personaRows.filter(r => r.persona === t.persona) : [];
  const legacyRec = ownRows.length
    ? (() => { const p = pickByPriority(ownRows); return { training: p.training, levels: p.levels, difficulty: p.difficulty }; })()
    : { training: t.rec_training, levels: t.rec_levels, difficulty: t.rec_difficulty };
  const rec = seg ? seg.rec : legacyRec;
  const trainingOf = (r: { training: string }) => (kind === 'repeat' ? t.last_training! : r.training);
  let useRec = rec;
  let dest = kind === 'repeat'
    ? { data: { entry: 'nudge', trainingHome: trainingOf(rec) }, deeplink: `${trainingOf(rec)}:home` }
    : nudgeDeeplink(rec.training, rec.levels, rec.difficulty, c.playableQuiz);
  if (!dest && seg) {
    useRec = legacyRec;
    dest = nudgeDeeplink(useRec.training, useRec.levels, useRec.difficulty, c.playableQuiz);
  }
  if (!dest) return null;
  const training = trainingOf(useRec);
  const nudgeCategory = kind === 'repeat' ? 'nudge_repeat' : 'nudge_persona';
  const msg = await fetchRandomMessage(nudgeCategory);
  if (!msg) return null;
  const trainingName = TRAINING_NAME[training] ?? training;
  let title = msg.title;
  let templateId: number | null = msg.id;
  let body = msg.body
    .replaceAll('{닉네임}', t.nickname || '회원')
    .replaceAll('{훈련명}', trainingName)
    .replaceAll('{추천컨텐츠}', trainingName);
  if (lang) {
    const nameI = TRAINING_NAME_I18N[lang][training] ?? training;
    const en = await localize(lang, nudgeCategory, { name: t.nickname, training: nameI, pick: nameI });
    if (en) { title = en.title; body = en.body; templateId = null; }
  }
  return { push_type: 'nudge', category: nudgeCategory, title, body, data: dest.data, deeplink: dest.deeplink, template_id: templateId };
}

// ── 기록·발송 ─────────────────────────────────────────────
// 기록 먼저. 'ok' = 새 행, 'dup' = 같은 (user_id, slot, once_key) 가 이미 있음(이미 보냄), 'err' = 그 밖의 실패(보내지 않음)
async function insertLog(d: Decision, id: string): Promise<'ok' | 'dup' | 'err'> {
  try {
    const r = await rest('push_send_log', {
      method: 'POST', headers: { 'Prefer': 'return=minimal' },
      body: JSON.stringify({
        id, user_id: d.user.u, push_type: d.push_type, category: d.category, template_id: d.template_id,
        title: d.title, body: d.body, deeplink: d.deeplink,
        slot: d.slot, send_date: d.send_date, assigned_slot: d.assigned_slot, once_key: d.once_key,
      }),
    });
    if (r.ok) return 'ok';
    if (r.status === 409) return 'dup';
    return 'err';
  } catch (_) {
    return 'err';
  }
}

async function setFcmStatus(id: string, status: 'ok' | 'failed'): Promise<void> {
  try {
    await rest(`push_send_log?id=eq.${id}`, { method: 'PATCH', headers: { 'Prefer': 'return=minimal' }, body: JSON.stringify({ fcm_status: status }) });
  } catch (_) { /* 표시 실패해도 행은 남아 재발송되지 않음 */ }
}

async function writeDryRun(rows: Record<string, unknown>[]): Promise<void> {
  for (let i = 0; i < rows.length; i += 500) {
    await rest('push_orchestrator_dryrun', { method: 'POST', headers: { 'Prefer': 'return=minimal' }, body: JSON.stringify(rows.slice(i, i + 500)) });
  }
}

async function acquireLock(): Promise<boolean> {
  try { return await rpc<boolean>('acquire_push_orchestrator_lock', {}); } catch (_) { return false; }
}
async function releaseLock(): Promise<void> {
  try { await rpc('release_push_orchestrator_lock', {}); } catch (_) { /* TTL 300초로 자동 만료 */ }
}

// ═══════════════════════════════════════════════════════════
// 4단계 여정 푸시 (2026-12-06) — 계획서 hub/reports/push-system, 문구 hub/reports/push-copy/push_copy_20261204.html
//   넛지(하루 1통 안): A 첫 노드 돌파 · B-1 노드 열림 · D 할 일 · E-1 성과 · F-2 평소 빈도 · G-1 여정 시작 유도
//   넛지와 별도(slot 'boost'): C-1 부스트 만료 72시간 전 · C-2 24시간 전 (7일 부스트만)
//   한국어 기기만(문구 번역 전). 이동은 앱 기본(홈 = 여정 지도), 노드 바로가기는 다음 앱 배포 뒤.
//   여정 대상(갈래 선택 또는 진행 기록 있음)은 여정 푸시 3번 연속 무시(탭 없음 + 그 뒤 여정 행동 없음)면 멈추고 훈련 넛지로.
// ═══════════════════════════════════════════════════════════
interface JNode { id: string; title: string; noQuiz?: boolean }
// journey.js JNY_COURSE_COMPING / JNY_COURSE_SOLOING 과 같은 순서(앱에서 바꾸면 여기도)
const J_COMPING: JNode[] = [
  ['fretboard-reading', '기타 지판 읽기'], ['note-names', '음이름과 메이저스케일'], ['chord-first', '첫 코드 잡아보기'],
  ['stroke-basics', '스트로크 기초'], ['little-star', '작은 별 연주하기'], ['cg-chords', 'C,G코드 학습하기'],
  ['minor-chords', '마이너 코드 학습하기'], ['f-chord', '약식 F코드 잡기'], ['strum-expand', '주법 확장하기'],
  ['waltz-68', '왈츠리듬과 6/8리듬'], ['money-calypso', '머니코드와 칼립소주법'], ['triads', '트라이어드 코드'],
  ['diatonic', '다이어토닉 코드의 이해'], ['dominant7', '도미넌트7 코드'], ['pentatonic-g', '펜타토닉 스케일 G폼'],
  ['pentatonic-c', '펜타토닉 스케일 C폼'], ['pentatonic-a', '펜타토닉 스케일 A폼'], ['pentatonic-e', '펜타토닉 스케일 E폼'],
  ['pentatonic-d', '펜타토닉 스케일 D폼'], ['guitar-skills', '기타 필수 스킬'], ['pentatonic-diagonal', '펜타토닉 대각 연결'],
].map(([id, title]) => ({ id, title }));
const J_SOLOING: JNode[] = [
  ['fretboard-reading', '기타 지판 읽기'], ['note-names', '음이름과 메이저스케일'], ['tab-chromatic', 'TAB악보와 크로메틱'],
  ['rhythm-basics', '기초 리듬 훈련'], ['pentatonic-g', '펜타토닉 스케일 G폼'], ['pentatonic-c', '펜타토닉 스케일 C폼'],
  ['pentatonic-a', '펜타토닉 스케일 A폼'], ['pentatonic-e', '펜타토닉 스케일 E폼'], ['pentatonic-d', '펜타토닉 스케일 D폼'],
  ['penta-rhythm', '펜타 수직 리듬 훈련'], ['chromatic-rhythm', '크로메틱 리듬 훈련'], ['guitar-skills', '기타 필수 스킬'],
  ['solo-diagonal', '펜타 대각 이동 훈련'], ['major-c', '메이저 스케일 C폼'], ['major-ag', '메이저 스케일 A,G폼'],
  ['major-ed', '메이저 스케일 E,D폼'], ['power-chords', '파워코드'], ['solo-chords', '필수 코드 암기'],
  ['triads', '트라이어드 코드'], ['dominant7', '도미넌트7 코드'], ['diatonic', '다이어토닉 코드의 이해'],
].map(([id, title]) => ({ id, title, noQuiz: id === 'chromatic-rhythm' }));
const J_WAIT_MS = 6 * 3600 * 1000;           // journey.js JNY_WAIT_MS
const J_BOOST_MIN_MS = 6 * 86400 * 1000;     // 7일 부스트만(1일 부스트 실험 그룹 제외)
const J_IGNORE_STOP = 3;                     // 연속 무시 3번이면 여정 푸시 멈춤
const J_G1_MAX = 2;                          // G-1 최대 2번
const J_F2_MIN_WEEKLY = 1;                   // F-2 "평소 빈도 하한" — 최근 4주 평균 주 1일 이상(구현 세션 결정, 문구안 미정 값)

interface JState {
  kind?: string; created?: string; pro?: boolean;
  p?: { id: string; q: number; lec: string | null; done: string | null; unl: string | null }[];
  b?: { s: string; e: string }; s?: { c: string; at: string; o: boolean }[];
  ja?: string; lf?: { n: string; at: string }; wk?: number[];
}

const batchim = (w: string) => { const c = w.trim().slice(-1).charCodeAt(0); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0; };
const ms = (s?: string | null) => (s ? Date.parse(s) : 0);

// 지금 여정의 진행 행(노드 id는 앞글자를 뗀 것). 1.5.3 앱은 서버에 과정별 이름(c--·s--, 추가 학습 xc--·xs--)으로 저장하고
//  옛 앱은 앞글자 없는 이름 — 앱 버전이 섞여 있는 동안 둘 다 읽는다(앱 규칙 = shared.js JNY_SRV_PREFIX).
//   · 과정별 행이 있으면(1.5.3 유저) 지금 여정 것만, 추가 학습 행은 뺌. 없으면 옛 행(지금까지와 같음)
//   · 완료 시각은 같은 노드의 옛 행과 비교해 이른 쪽 — 업데이트 때 한꺼번에 새로 저장된 노드를 '이번 주 클리어'로 세지 않게
function journeyRows(j: JState): { kind: 'comping' | 'soloing'; prog: Map<string, NonNullable<JState['p']>[number]> } {
  const all = j.p ?? [];
  const legacy = new Map(all.filter(r => !/^x?[cs]--/.test(r.id)).map(r => [r.id, r]));
  const hasC = all.some(r => r.id.startsWith('c--')), hasS = all.some(r => r.id.startsWith('s--'));
  const kind = j.kind === 'soloing' || (!j.kind && hasS && !hasC) ? 'soloing' : 'comping';
  if (!hasC && !hasS) return { kind, prog: legacy };
  const pre = kind === 'soloing' ? 's--' : 'c--';
  const prog = new Map(all.filter(r => r.id.startsWith(pre)).map(r => {
    const id = r.id.slice(pre.length), old = legacy.get(id)?.done;
    return [id, { ...r, id, done: r.done && old && ms(old) < ms(r.done) ? old : r.done }];
  }));
  return { kind, prog };
}

// 여정 넛지 1통 고르기. 없으면 null. learnedToday = D2(오늘 학습) → 이어가기 유형(A·B·D)만
function buildJourney(j: JState, nowMs: number, lc: Local, tz: string, nickname: string | null, learnedToday: boolean): Msg | null {
  const sends = (j.s ?? []).filter(x => !x.c.startsWith('journey_c'));   // 부스트 마감은 넛지와 따로
  const sentAt = (c: string) => sends.filter(x => x.c === c).map(x => ms(x.at));
  const inJourney = !!j.kind || !!(j.p && j.p.length);
  const mk = (code: string, title: string, body: string): Msg => ({
    push_type: 'journey', category: `journey_${code}`, title, body,
    data: { entry: `journey_${code}` }, deeplink: 'journey', template_id: null,
  });
  const sat = (() => { try { return new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(new Date(nowMs)) === 'Sat'; } catch (_) { return false; } })();

  if (!inJourney) {
    // G-1 여정 시작 유도(최대 2번, 하루에 한 번). 코스 2개 소개(①)는 페르소나별 코스 미정이라 ②·토요일 문구로 보냄
    if (learnedToday) return null;
    const g = sentAt('journey_g1');
    if (g.length >= J_G1_MAX) return null;
    return sat
      ? mk('g1', '🎸 기타 알려드릴게요!', "토요일 한가한 시간, '기타 지판 읽기'부터 천천히 배워보면 어떨까요~?")
      : mk('g1', '🎸 기타 여정, 첫 시간만 해볼까요?', "'기타 지판 읽기'부터 시작해봐요. 기타를 처음 잡아도 따라올 수 있게 시작해요.");
  }

  // 3번 연속 무시 → 멈춤(그 뒤 여정 행동이 있으면 다시 셈)
  const last3 = sends.slice(0, J_IGNORE_STOP);
  if (last3.length === J_IGNORE_STOP && last3.every(x => !x.o) && ms(j.ja) < ms(last3[J_IGNORE_STOP - 1].at)) return null;

  const { kind, prog } = journeyRows(j);
  const course = kind === 'soloing' ? J_SOLOING : J_COMPING;
  const q = (i: number) => prog.get(course[i]?.id)?.q ?? 0;
  const lecDone = (i: number) => q(i) >= 1 || !!prog.get(course[i]?.id)?.lec;
  const unitDone = (i: number) => course[i].noQuiz ? lecDone(i) : q(i) >= 3;
  let cur = 0;
  while (cur < course.length && unitDone(cur)) cur++;
  if (cur >= course.length) return null;                       // 여정 완주
  const node = course[cur];
  const openAt = (() => {
    if (cur === 0 || j.pro || prog.get(node.id)?.unl) return 0;
    const prevDone = ms(prog.get(course[cur - 1].id)?.done);
    if (!prevDone) return 0;
    if (j.b && prevDone < ms(j.b.e)) return 0;                // 부스트 중 끝낸 묶음 → 타이머 없음
    return prevDone + J_WAIT_MS;
  })();
  const isNew48 = nowMs - ms(j.created) < 48 * 3600e3;

  // A 첫 노드 돌파(가입 48시간 안)
  if (isNew48) {
    if (cur === 0 && lecDone(0) && q(0) < 3) {
      const a1 = sentAt('journey_a1_1'), a2 = sentAt('journey_a1_2');
      if (!a1.length) return mk('a1_1', '✏️ 첫 퀴즈, 조금 어려웠나요?', '처음엔 많은 분이 여기서 한 번 멈춰요. 끝까지 한 번 도전해봐요!');
      if (!a2.length && localAt(tz, new Date(Math.max(...a1))).date !== lc.date) {
        return mk('a1_2', '✏️ 틀려도 괜찮아요', `'${node.title}'에서 틀린 문제는 맞힐 때까지 도와드려요😉 오늘 한 번만 다시 도전해봐요.`);
      }
    }
    if (cur <= 1 && !lecDone(cur) && j.lf && j.lf.n === node.id && !sentAt('journey_a2').length) {
      if (kind === 'soloing') {
        return mk('a2', '🎸 곧 TAB 악보로 연주해요!', cur === 0
          ? `${nickname ? `${nickname}님, ` : ''}처음 두 강의만 넘기면 TAB 악보로 직접 연주해요😉`
          : `${nickname ? `${nickname}님, ` : ''}다음 강의만 넘기면 TAB 악보로 직접 연주해요😉`);
      }
      return mk('a2', '🎸 곧 첫 코드를 잡아요!', cur === 0 ? '처음 두 강의만 넘기면 코드를 배울 수 있어요!' : '다음 강의만 넘기면 코드를 배워요!');
    }
  }

  // B-1 타이머가 끝나 다음 설명 노드가 열림(열린 지 24시간 안, 한 번). 그보다 오래되면 D-2
  if (openAt > 0 && openAt <= nowMs && nowMs - openAt < 24 * 3600e3 && !lecDone(cur) && !sentAt('journey_b1').some(t => t >= openAt)) {
    return mk('b1', '🗝️ 다음 강의가 열렸어요!', `기타 연습할 준비가 되셨나요~? 바로 '${node.title}'${batchim(node.title) ? '을' : '를'} 배울 수 있어요.`);
  }
  // D 할 일
  if (lecDone(cur) && !node.noQuiz && q(cur) === 2) {
    return mk('d1', '✏️ 퀴즈 1개만 남았어요', `'${node.title}' 마지막 퀴즈만 넘기면 다음으로 가요. 여기까지 해냈으니 금방이에요!`);
  }
  if (cur > 0 && !lecDone(cur) && openAt <= nowMs) {
    const prev = course[cur - 1];
    const days = Math.max(0, Math.floor((nowMs - ms(prog.get(prev.id)?.done)) / 86400e3));
    if (sat) {
      return mk('d2', '🎸 주말은 연습하기 좋은 날!', node.id === 'chord-first'
        ? "토요일 한가한 시간, '첫 코드 잡아보기' 어떤가요~?"
        : `토요일 한가한 시간, '${node.title}' 이어가면 어떨까요~?`);
    }
    if (ms(prog.get(prev.id)?.done)) {
      return mk('d2', '🎸 다음 시간이 준비됐어요',
        `${days > 0 ? `${days}일 전에` : '오늘'} '${prev.title}'${batchim(prev.title) ? '을' : '를'} 다 마쳤어요. 오늘은 '${node.title}'${batchim(node.title) ? '을' : '를'} 배울 수 있어요!`);
    }
  }
  if (lecDone(cur) && !node.noQuiz && q(cur) <= 1) {
    const r = 3 - q(cur);
    return mk('d3', `✏️ 퀴즈 ${r}개면 다음 노드예요`, `'${node.title}'에서 퀴즈 ${r}개가 남았어요. 틀려도 누구나 풀고 넘어갈 수 있어요!`);
  }
  if (learnedToday) return null;                                // E·F 는 이어가기 유형이 아님

  // E-1 이번 주 클리어 노드가 지난주보다 많음(현지 주, 주 1회)
  const weekStart = (d: string) => { const t = Date.parse(`${d}T00:00:00Z`); const wd = (new Date(t).getUTCDay() + 6) % 7; return t - wd * 86400e3; };
  const thisW = weekStart(lc.date), lastW = thisW - 7 * 86400e3;
  const doneWeek = [...prog.values()].filter(r => r.done).map(r => weekStart(localAt(tz, new Date(r.done!)).date));
  const nThis = doneWeek.filter(w => w === thisW).length, nLast = doneWeek.filter(w => w === lastW).length;
  const sentThisWeek = (c: string) => sentAt(c).some(t => weekStart(localAt(tz, new Date(t)).date) === thisW);
  if (nThis > nLast && nThis > 0 && !sentThisWeek('journey_e1')) {
    return mk('e1', `🏆 이번 주 강의 ${nThis}개 클리어!`,
      `${nickname ? `${nickname}님, ` : ''}지난주보다 ${nThis - nLast}개 더 많은 학습을 하셨네요. 아주 좋은 열정이에요🔥`);
  }
  // F-2 설문 목표 없음: 이번 주 연습 0회 + 평소(최근 4주) 주 1일 이상
  const wk = j.wk ?? [];
  const usual = wk.length >= 5 ? (wk[1] + wk[2] + wk[3] + wk[4]) / 4 : 0;
  if ((wk[0] ?? 0) === 0 && usual >= J_F2_MIN_WEEKLY && !sentThisWeek('journey_f2')) {
    return mk('f2', '😂 이번 주 첫 연습, 오늘 어때요?', `평소엔 주 ${usual.toFixed(1)}회 연습하셨어요. 이번 주 첫 연습은 오늘이 어떨까요~?`);
  }
  return null;
}

// 부스트 마감 C-1·C-2(넛지와 별도). 보낼 게 없으면 null
function buildBoost(j: JState, nowMs: number, lc: Local, tz: string): (Msg & { once: string }) | null {
  if (!j.b) return null;
  const s = ms(j.b.s), e = ms(j.b.e);
  if (e - s < J_BOOST_MIN_MS || nowMs >= e) return null;
  const mk = (code: string, title: string, body: string) => ({
    push_type: `journey_${code}`, category: `journey_${code}`, title, body,
    data: { entry: `journey_${code}` }, deeplink: 'journey', template_id: null, once: `${code}:${j.b!.e}`,
  });
  if (nowMs >= e - 24 * 3600e3) {
    const el = localAt(tz, new Date(e));
    const when = el.date === lc.date ? (el.min >= 18 * 60 ? '오늘 밤' : '오늘') : '내일';
    return mk('c2', `🔥 학습 부스트, ${when} 끝나요`, '오늘 끝낸 강의의 다음 강의는 부스트가 끝나도 바로 열려 있어요. 남은 시간 동안 진도 쭉쭉 나가봐요!');
  }
  if (nowMs >= e - 72 * 3600e3) {
    return mk('c1', '🔥 기다림 없는 학습, 3일 남았어요', '3일 뒤부터는 강의 사이에 6시간을 기다려야 해요. 지금은 기다림 없이 배울 수 있어요😉');
  }
  return null;
}

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  let locked = false;
  try {
    // deno-lint-ignore no-explicit-any
    let reqBody: any = null;
    try { reqBody = await req.json(); } catch (_) { /* 본문 없음·JSON 아님 = 실제 실행 */ }
    const dryRun = reqBody?.dry_run === true;
    const testUserId = new URL(req.url).searchParams.get('user_id');

    if (!dryRun) {
      if (!(await isPushSwitchOn('orchestrator'))) return json({ skipped: 'switch_off' });
      locked = await acquireLock();
      if (!locked) return json({ skipped: 'already_running' });
    }

    const sched = await fetchSchedule();
    if (!sched) return json({ skipped: 'no_schedule_config' });
    const params = await fetchParams();

    const now = new Date();
    const nowMs = now.getTime();
    const runAt = now.toISOString();

    const allUsers = await rpc<OUser[]>('get_orchestrator_users');
    const users = new Map<string, OUser>();
    for (const u of allUsers) if (!testUserId || u.u === testUserId) users.set(u.u, u);

    const L = new Map<string, Local>();
    for (const u of users.values()) L.set(u.u, localAt(u.tz, now));
    const inDay = (u: OUser) => inRange(L.get(u.u)!.min, sched.day);
    const inApp = (u: OUser) => !!u.la && nowMs - Date.parse(u.la) < IN_APP_MS;
    const inactive = (u: OUser) => !u.la || nowMs - Date.parse(u.la) >= INACTIVE_MS;

    const decided = new Map<string, Decision>();   // 유저당 하나(순위 높은 것)
    const skips: Skip[] = [];

    // ── 1순위: 공지 ──
    const campaigns: BroadcastCampaign[] = [];
    if (dryRun && reqBody?.test_broadcast) {
      const tb = reqBody.test_broadcast;
      campaigns.push({
        id: -1, title: String(tb.title ?? ''), body: String(tb.body ?? ''), status: 'pending',
        scheduled_at: tb.scheduled_at ?? runAt, window_start: tb.window_start ?? null, window_end: tb.window_end ?? null,
      });
    } else {
      const r = await rest(`push_broadcast?select=id,title,body,scheduled_at,status,window_start,window_end&status=in.(pending,sending)&scheduled_at=lte.${runAt}&order=scheduled_at.asc`);
      if (!r.ok) throw new Error(`push_broadcast ${r.status}: ${await r.text()}`);
      campaigns.push(...await r.json());
    }
    const expired: number[] = [];
    let broadcastPlanned = 0;
    for (const c of campaigns) {
      if (nowMs >= Date.parse(c.scheduled_at) + BROADCAST_HOURS * 3600e3) { expired.push(c.id); continue; }
      const win: TimeRange = {
        start: c.window_start ? toMin(c.window_start) : sched.broadcastDefault.start,
        end: c.window_end ? toMin(c.window_end) : sched.broadcastDefault.end,
        step: sched.broadcastDefault.step,
      };
      const slots = slotStarts([win], []);
      if (!slots.length) continue;
      let eligible: Map<string, string[]>;
      if (c.id === -1) {
        eligible = new Map([...users.values()].map(u => [u.u, u.tk.map(t => t.t)]));
      } else {
        eligible = new Map();
        for (const e of await rpc<{ u: string; t: string }[]>('get_broadcast_eligible', { p_broadcast_id: c.id })) {
          const a = eligible.get(e.u) ?? []; a.push(e.t); eligible.set(e.u, a);
        }
      }
      for (const [uid, toks] of eligible) {
        const u = users.get(uid);
        if (!u || decided.has(uid)) continue;            // 같은 유저의 다른 캠페인은 다음 실행
        const lc = L.get(uid)!;
        const sl = localAt(u.tz, new Date(c.scheduled_at));
        const firstDate = sl.min < win.end ? sl.date : nextDate(sl.date);   // scheduled_at 이후 첫 현지 범위
        if (lc.date !== firstDate || !inRange(lc.min, win) || !inDay(u)) continue;
        const slot = slots[hash32(`${uid}:${c.id}`) % slots.length];
        if (lc.min < slot) continue;
        if (badText(c.title) || badText(c.body)) { skips.push({ user_id: uid, slot: 'broadcast', reason: 'bad_text' }); continue; }
        if (broadcastPlanned >= params.broadcastMaxPerRun) { skips.push({ user_id: uid, slot: 'broadcast', reason: 'broadcast_cap' }); continue; }
        broadcastPlanned++;
        decided.set(uid, {
          user: u, slot: 'broadcast', once_key: String(c.id), send_date: lc.date, assigned_slot: fmtMin(slot),
          local_time: fmtMin(lc.min), tokens: toks, lang: u.tk[0]?.l ?? 'ko', broadcastId: c.id,
          push_type: 'broadcast', category: `broadcast_${c.id}`, title: c.title, body: c.body,
          data: { entry: 'winback' }, deeplink: 'winback', template_id: null,
        });
      }
    }

    // ── 2순위: 피크 충전 완료 ──
    const peakRows = await rpc<PeakFullTarget[]>('get_peak_full_targets');
    const peakByUser = new Map<string, PeakFullTarget>();
    for (const t of peakRows) if (!peakByUser.has(t.user_id)) peakByUser.set(t.user_id, t);
    const peakPlans: { u: OUser; t: PeakFullTarget; toks: string[] }[] = [];
    for (const [uid, t] of peakByUser) {
      const u = users.get(uid);
      if (!u) continue;                                   // 발송 가능 토큰 없음(무효·거절)
      const lc = L.get(uid)!;
      if (!inDay(u) || !sched.peak.some(r => inRange(lc.min, r))) continue;
      const toks = u.tk.filter(x => x.k).map(x => x.t);
      if (!toks.length) continue;
      const base = { user_id: uid, slot: 'peak' as Slot, category: 'peak_full', local_time: fmtMin(lc.min), send_date: lc.date };
      if (inactive(u)) { skips.push({ ...base, reason: 'inactive_30d' }); continue; }
      if (inApp(u)) { skips.push({ ...base, reason: 'in_app' }); continue; }
      if (decided.has(uid)) { skips.push({ ...base, reason: 'lower_priority' }); continue; }
      peakPlans.push({ u, t, toks });
    }
    for (const p of peakPlans) {
      const lc = L.get(p.u.u)!;
      const msg = await fetchPeakMessage();
      let title = msg.title, body = msg.body, templateId = msg.id;
      const lang = userLang(p.u);
      if (lang) {
        const en = await localize(lang, 'peak_full');
        if (en) { title = en.title; body = en.body; templateId = null; }
      }
      if (badText(title) || badText(body)) { skips.push({ user_id: p.u.u, slot: 'peak', reason: 'bad_text' }); continue; }
      decided.set(p.u.u, {
        user: p.u, slot: 'peak', once_key: p.t.candidate_full_at, send_date: lc.date, assigned_slot: null,
        local_time: fmtMin(lc.min), tokens: p.toks, lang: p.u.tk[0]?.l ?? 'ko',
        push_type: 'peak_full', category: 'peak_full', title, body, data: { entry: 'peak_full' }, deeplink: null, template_id: templateId,
        after: () => markNotified(p.u.u, p.t.candidate_full_at),
      });
    }

    // ── 2.5순위: 부스트 마감 C-1·C-2 (넛지와 별도, 한국어 기기만) ──
    const jstate = new Map<string, JState>(Object.entries(await rpc<Record<string, JState>>('get_journey_push_state')));
    for (const u of users.values()) {
      const j = jstate.get(u.u);
      if (!j?.b || userLang(u) || (u.tk[0]?.l && u.tk[0].l !== 'ko')) continue;
      const lc = L.get(u.u)!;
      if (!inDay(u) || !sched.peak.some(r => inRange(lc.min, r))) continue;
      const m = buildBoost(j, nowMs, lc, u.tz);
      if (!m) continue;
      if ((j.s ?? []).some(x => x.c === m.category && Date.parse(x.at) >= Date.parse(j.b!.s))) continue;   // 이번 부스트에 이미 보냄
      const base = { user_id: u.u, slot: 'boost' as Slot, category: m.category, local_time: fmtMin(lc.min), send_date: lc.date };
      if (inactive(u)) { skips.push({ ...base, reason: 'inactive_30d' }); continue; }
      if (inApp(u)) { skips.push({ ...base, reason: 'in_app' }); continue; }
      if (decided.has(u.u)) { skips.push({ ...base, reason: 'lower_priority' }); continue; }
      const { once, ...msg } = m;
      decided.set(u.u, { ...msg, user: u, slot: 'boost', once_key: once, send_date: lc.date, assigned_slot: null,
        local_time: fmtMin(lc.min), tokens: u.tk.map(x => x.t), lang: 'ko' });
    }

    // ── 3순위: 넛지 ──
    const nudgeCands: { u: OUser; lc: Local; assigned: number; learnedToday: boolean; toks: string[] }[] = [];
    let recentNudged: Set<string> | null = null;
    for (const u of users.values()) {
      const lc = L.get(u.u)!;
      if (!inDay(u)) continue;
      const ranges = lc.weekend ? sched.nudgeWeekend : sched.nudgeWeekday;
      const rNow = ranges.find(r => inRange(lc.min, r));
      if (!rNow || sched.nudgeExclude.some(e => inRange(lc.min, e))) continue;
      if ((lc.min - rNow.start) % rNow.step >= 5) continue;           // 10분 간격은 경계(현지 분 % 10 = 0) 실행에서만
      const slots = slotStarts(ranges, sched.nudgeExclude);
      if (!slots.length) continue;
      const assigned = slots[hash32(`${u.u}:${lc.date}`) % slots.length];
      if (lc.min < assigned) continue;                                 // 배정 칸 전
      const toks = u.tk.filter(x => x.n).map(x => x.t);
      if (!toks.length) continue;
      if (!recentNudged) {
        recentNudged = new Set();
        for (const r of await fetchRecentNudges()) {
          const ru = users.get(r.user_id);
          if (!ru) continue;
          const today = L.get(r.user_id)!.date;
          if (r.slot === 'nudge' ? r.once_key === today : localAt(ru.tz, new Date(r.sent_at)).date === today) recentNudged.add(r.user_id);
        }
      }
      if (recentNudged.has(u.u)) continue;                             // 오늘 이미 받음(하루 1통)
      const base = { user_id: u.u, slot: 'nudge' as Slot, assigned_slot: fmtMin(assigned), local_time: fmtMin(lc.min), send_date: lc.date };
      if (u.ho) { skips.push({ ...base, reason: 'holdout' }); continue; }
      if (inactive(u)) { skips.push({ ...base, reason: 'inactive_30d' }); continue; }
      if (inApp(u)) { skips.push({ ...base, reason: 'in_app' }); continue; }
      if (decided.has(u.u)) { skips.push({ ...base, reason: 'lower_priority' }); continue; }
      const learnedToday = !!u.ll && localAt(u.tz, new Date(u.ll)).date === lc.date;
      if (learnedToday && nowMs < Date.parse(u.ll!) + LEARN_GAP_MS) { skips.push({ ...base, reason: 'learned_recent' }); continue; }
      nudgeCands.push({ u, lc, assigned, learnedToday, toks });
    }

    if (nudgeCands.length) {
      const [abandonedRaw, statRaw, linkRaw, generalRaw] = await Promise.all([
        fetchScaleAbandonedTargets(), fetchScalePatternTargets(), fetchScaleLinkTargets(), fetchNudgeTargets(),
      ]);
      const group = <T extends { user_id: string }>(rows: T[]) => {
        const m = new Map<string, T[]>(); for (const r of rows) { const a = m.get(r.user_id) ?? []; a.push(r); m.set(r.user_id, a); } return m;
      };
      const ab = group(abandonedRaw), st = group(statRaw), lk = group(linkRaw), gn = group(generalRaw);
      const { namesBy: levelNamesBy, playable: playableQuiz } = await fetchLevelNames();
      const { names: scaleNames, namesBy: scaleNamesBy } = await fetchScaleLevelNames();
      const ctx: NudgeCtx = { scaleNames, scaleNamesBy, levelNamesBy, playableQuiz, personaRows: await fetchNudgePersonaRows() };

      for (const c of nudgeCands) {
        const uid = c.u.u;
        const base = { user_id: uid, slot: 'nudge' as Slot, assigned_slot: fmtMin(c.assigned), local_time: fmtMin(c.lc.min), send_date: c.lc.date };
        const lang = userLang(c.u);
        let msg: Msg | null = null;
        let hadSource = false;
        for (const p of NUDGE_PRIORITY) {
          if (c.learnedToday ? !p.todayOk : p.learnedOnly) continue;
          if (p.source === 'journey') {
            const j = jstate.get(uid);
            const ko = !lang && (!c.u.tk[0]?.l || c.u.tk[0].l === 'ko');   // 여정 문구는 한국어만
            if (j && ko) { msg = buildJourney(j, nowMs, c.lc, c.u.tz, gn.get(uid)?.[0]?.nickname ?? null, c.learnedToday); if (msg) hadSource = true; }
          }
          else if (p.source === 'scale_abandoned' && ab.has(uid)) { hadSource = true; msg = await buildScaleAbandoned(c.u, ab.get(uid)!, lang, ctx); }
          else if (p.source === 'scale_pattern' && (st.has(uid) || lk.has(uid))) {
            hadSource = true;
            msg = await buildScalePattern(st.get(uid)?.[0], lk.get(uid)?.[0], p.categories, lang, ctx);
          }
          else if (p.source === 'general' && gn.has(uid)) { hadSource = true; msg = await buildGeneral(gn.get(uid)![0], lang, ctx); }
          if (msg) break;
        }
        if (!msg) {
          if (c.learnedToday) skips.push({ ...base, reason: 'no_allowed_type' });
          else if (hadSource) skips.push({ ...base, reason: 'no_message' });
          continue;   // 넛지 대상 함수 어디에도 없는 유저(유휴 3일 이상 등)는 기록하지 않음
        }
        if (badText(msg.title) || badText(msg.body)) { skips.push({ ...base, category: msg.category, reason: 'bad_text' }); continue; }
        decided.set(uid, {
          ...msg, user: c.u, slot: 'nudge', once_key: c.lc.date, send_date: c.lc.date, assigned_slot: fmtMin(c.assigned),
          local_time: fmtMin(c.lc.min), tokens: c.toks, lang: c.u.tk[0]?.l ?? 'ko',
        });
      }
    }

    // ── 발송량 상한(넛지만 — 피크·공지는 대상 아님, 2026-12-06 사용자 결정) ──
    let aborted: string | null = null;
    const np = [...decided.values()].filter(d => d.slot === 'nudge');
    const baseline = Number(await rpc<number>('get_push_volume_baseline', { p_at: runAt })) || 0;
    const volumeLimit = Math.max(params.volumeMin, baseline * params.volumeMultiplier);
    if (np.length > volumeLimit) {
      aborted = 'volume_guard';
      for (const d of np) {
        decided.delete(d.user.u);
        skips.push({ user_id: d.user.u, slot: d.slot, reason: 'volume_guard', category: d.category, assigned_slot: d.assigned_slot, local_time: d.local_time, send_date: d.send_date });
      }
    }

    const decisions = [...decided.values()];
    const count = (s: Slot) => decisions.filter(d => d.slot === s).length;
    const reasons: Record<string, number> = {};
    for (const s of skips) { const k = `${s.slot}:${s.reason}`; reasons[k] = (reasons[k] ?? 0) + 1; }
    const summary = {
      users: users.size, would_send: { broadcast: count('broadcast'), peak: count('peak'), boost: count('boost'), nudge: count('nudge') },
      skipped: reasons, volume: { planned: np.length, limit: volumeLimit }, expired_campaigns: expired, aborted,
    };

    // ── dry-run: 기록·발송 없이 결과만 남김 ──
    if (dryRun) {
      await writeDryRun([
        { run_at: runAt, decision: 'run', detail: summary },
        ...decisions.map(d => ({
          run_at: runAt, user_id: d.user.u, slot: d.slot, decision: 'would_send', category: d.category,
          assigned_slot: d.assigned_slot, local_time: d.local_time, send_date: d.send_date, lang: d.lang,
          tokens: d.tokens.length, title: d.title, body: d.body,
        })),
        ...skips.map(s => ({
          run_at: runAt, user_id: s.user_id, slot: s.slot, decision: 'skip', reason: s.reason, category: s.category ?? null,
          assigned_slot: s.assigned_slot ?? null, local_time: s.local_time ?? null, send_date: s.send_date ?? null,
        })),
      ]);
      return json({ dry_run: true, ...summary });
    }

    // ── 실제 발송 ──
    for (const id of expired) await rest('rpc/finish_broadcast', { method: 'POST', body: JSON.stringify({ p_id: id, p_sent: 0, p_failed: 0, p_done: true }) });

    const sent = { broadcast: 0, peak: 0, boost: 0, nudge: 0 };
    const failed = { broadcast: 0, peak: 0, boost: 0, nudge: 0 };
    let dup = 0, logErr = 0, pruned = 0;
    const bcount = new Map<number, { sent: number; failed: number }>();
    const guard = newFcmGuard();

    if (decisions.length) {
      const sa = loadServiceAccount();
      const accessToken = await getAccessToken(sa);
      // 유저 단위로 params.send_concurrency 명씩 동시에 처리(한 유저의 토큰들은 차례로). 묶음마다 형식 오류 중단을 확인.
      const sendOne = async (d: Decision) => {
        const logId = crypto.randomUUID();
        const ins = await insertLog(d, logId);
        if (ins === 'dup') { dup++; if (d.after) await d.after().catch(() => {}); return; }
        if (ins === 'err') { logErr++; return; }
        let anyOk = false;
        for (const tok of d.tokens) {
          if (guard.aborted) break;
          const data: Record<string, string> = {};
          for (const [k, v] of Object.entries({ ...d.data, logId })) data[k] = String(v);
          const r = await fcmSend(sa, accessToken, tok, d.title, d.body, data);
          if (r.ok) { anyOk = true; guard.badPayloadStreak = 0; }
          else if (await handleFcmFailure(guard, r, tok)) pruned++;
        }
        await setFcmStatus(logId, anyOk ? 'ok' : 'failed');
        if (anyOk) { sent[d.slot]++; if (d.after) await d.after().catch(() => {}); }
        else failed[d.slot]++;
        if (d.broadcastId != null) {
          const b = bcount.get(d.broadcastId) ?? { sent: 0, failed: 0 };
          if (anyOk) b.sent++; else b.failed++;
          bcount.set(d.broadcastId, b);
        }
      };
      for (let i = 0; i < decisions.length; i += params.sendConcurrency) {
        if (guard.aborted) break;
        await Promise.all(decisions.slice(i, i + params.sendConcurrency).map(sendOne));
      }
    }

    for (const [id, b] of bcount) {
      const c = campaigns.find(x => x.id === id);
      if (c?.status === 'pending') {
        await rest(`push_broadcast?id=eq.${id}&status=eq.pending`, { method: 'PATCH', headers: { 'Prefer': 'return=minimal' }, body: JSON.stringify({ status: 'sending' }) });
      }
      await rest('rpc/finish_broadcast', { method: 'POST', body: JSON.stringify({ p_id: id, p_sent: b.sent, p_failed: b.failed, p_done: false }) });
    }

    return json({ ...summary, sent, failed, duplicate: dup, log_error: logErr, pruned, aborted: guard.aborted ?? aborted });
  } catch (e) {
    return json({ error: String(e) }, 500);
  } finally {
    if (locked) await releaseLock();
  }
});
