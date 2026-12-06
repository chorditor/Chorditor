// ───────────────────────────────────────────────────────────
// push-trial-expiry : 1만 다운로드 7일 체험권 — 만료 하루 전(클레임 6일차) 리마인드.
//   get_trial_expiry_targets() 대상에게 고정 문구 1회 발송(push_trial_expiry.sql).
//   pg_cron 이 15분마다 HTTP POST (push_cron_trial_expiry.sql) — 현지 시각이 08:30 인 유저에게만 발송.
//
//   ⚠️ Supabase CLI 미사용 → Dashboard 에디터 직접 붙여넣기 배포.
//   Dashboard 배포는 단일 파일이라 ../_shared/fcm.ts import 불가 → FCM 로직 인라인.
// ───────────────────────────────────────────────────────────

import { SignJWT, importPKCS8 } from 'https://esm.sh/jose@5.9.6';

// A안 확정 문구 (2026-09-11)
const PUSH_TITLE = 'Pro 체험이 곧 끝나요';
const PUSH_BODY  = '7일 체험권이 내일 종료돼요. 남은 시간 동안 마음껏 써보세요!';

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

interface Target {
  user_id: string;
  token: string;
  platform: string | null;
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const rpcHeaders = {
  'apikey': SERVICE_ROLE,
  'Authorization': `Bearer ${SERVICE_ROLE}`,
  'Content-Type': 'application/json',
};

async function fetchTargets(): Promise<Target[]> {
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_trial_expiry_targets`, {
    method: 'POST', headers: rpcHeaders, body: '{}',
  });
  if (!resp.ok) throw new Error(`targets error ${resp.status}: ${await resp.text()}`);
  return await resp.json();
}

// 응답 미확인 시 sent 처리돼 다음 크론에 중복발송 → 반드시 체크.
async function markNotified(userId: string, atIso: string): Promise<void> {
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/mark_trial_expiry_notified`, {
    method: 'POST', headers: rpcHeaders,
    body: JSON.stringify({ p_user_id: userId, p_at: atIso }),
  });
  if (!resp.ok) throw new Error(`markNotified failed ${resp.status}: ${await resp.text()}`);
}

// 발송 1건 기록(CTR 분모, push_send_log). id를 FCM data.logId로 실어 클릭과 1:1 매칭.
async function logPush(row: {
  id: string; user_id: string; push_type: string;
  title: string; body: string; deeplink?: string | null;
}): Promise<void> {
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/push_send_log`, {
      method: 'POST',
      headers: { ...rpcHeaders, 'Prefer': 'return=minimal' },
      body: JSON.stringify(row),
    });
  } catch (_) { /* 로깅 실패가 발송을 막으면 안 됨 */ }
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

async function acquireLock(): Promise<boolean> {
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/acquire_trial_expiry_lock`, {
    method: 'POST', headers: rpcHeaders, body: '{}',
  });
  if (!resp.ok) return false;
  return await resp.json();
}

async function releaseLock(): Promise<void> {
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/rpc/release_trial_expiry_lock`, {
      method: 'POST', headers: rpcHeaders, body: '{}',
    });
  } catch (_e) { /* TTL(90초)로 자동 만료 */ }
}

// 법정 광고성 정보 발송 제한시간대: 21:00~08:00 — 받는 기기의 현지 시각 기준.
//   시간대 = push_tokens.tz, 없거나 알 수 없는 값이면 Asia/Seoul.
//   get_push_token_tz() = 서울이 아닌 기기만 담은 { token: tz } 객체 한 값(행수 제한에 안 잘림).
async function fetchTokenTz(): Promise<Map<string, string>> {
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_push_token_tz`, {
      method: 'POST',
      headers: {
        'apikey': SERVICE_ROLE,
        'Authorization': `Bearer ${SERVICE_ROLE}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
    if (!resp.ok) return new Map();
    return new Map(Object.entries((await resp.json()) as Record<string, string>));
  } catch (_) {
    return new Map();
  }
}

function localHour(tz: string | undefined): number {
  const hourIn = (zone: string) => Number(
    new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', hour12: false }).format(new Date())
  ) % 24;
  try {
    return hourIn(tz || 'Asia/Seoul');
  } catch (_) {
    return hourIn('Asia/Seoul');
  }
}

function isNightRestricted(tz?: string): boolean {
  const h = localHour(tz);
  return h >= 21 || h < 8;
}

// 지금 현지 시각이 hhmi(예: '0830')인 user_id 집합 (get_push_users_at_local(), push_due_users.sql).
//   시간대 = 기기의 push_tokens.tz, 없으면 Asia/Seoul.
async function fetchUsersAtLocal(hhmi: string): Promise<Set<string>> {
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_push_user_ids_at_local`, {
    method: 'POST', headers: rpcHeaders,
    body: JSON.stringify({ p_hhmi: hhmi, p_isodow: null }),
  });
  if (!resp.ok) throw new Error(`users at local error ${resp.status}: ${await resp.text()}`);
  return new Set((await resp.json()) as string[]); // 배열 한 값 — 행수 제한에 안 잘림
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

Deno.serve(async (_req) => {
  let locked = false;
  try {
    // 발송 스위치(push_switch.trial_expiry)가 꺼졌거나 못 읽으면 아무것도 보내지 않음(잠금도 안 잡음)
    if (!(await isPushSwitchOn('trial_expiry'))) {
      return new Response(JSON.stringify({ skipped: 'switch_off' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const testUserId = new URL(_req.url).searchParams.get('user_id');

    // 현지 08:30 인 유저만 대상(cron 15분 간격). 없으면 바로 종료. ?user_id= 테스트는 시각 무관.
    const dueUsers = testUserId ? null : await fetchUsersAtLocal('0830');
    if (dueUsers && dueUsers.size === 0) {
      return new Response(JSON.stringify({ skipped: 'no_due_users' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    locked = await acquireLock();
    if (!locked) {
      return new Response(JSON.stringify({ skipped: 'already_running' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const sa = loadServiceAccount();
    const accessToken = await getAccessToken(sa);

    // 현지 08:30 인 유저 + 기기가 야간(21~08시)이 아닌 것만(유저의 다른 기기가 다른 시간대일 때 대비).
    // 건너뛴 대상은 sent 표시를 안 하므로 다음 날 현지 08:30 에 다시 대상이 됨. ?user_id= 테스트는 시각 무관.
    const tokenTz = await fetchTokenTz();
    const targets = (await fetchTargets())
      .filter(t => testUserId
        ? t.user_id === testUserId
        : dueUsers!.has(t.user_id) && !isNightRestricted(tokenTz.get(t.token)));
    let sent = 0, failed = 0, pruned = 0;
    const tokenLangs = await fetchTokenLangs();
    const guard = newFcmGuard();

    for (const t of targets) {
      if (guard.aborted) break;
      try {
        const logId = crypto.randomUUID();
        let title = PUSH_TITLE, body = PUSH_BODY;
        const lang = tokenLangs.get(t.token);
        if (lang) {
          const en = await localize(lang, 'trial_expiry');
          if (en) { title = en.title; body = en.body; }
        }
        const r = await fcmSend(
          sa, accessToken, t.token, title, body,
          { entry: 'trial_expiry', logId },
        );
        if (r.ok) {
          guard.badPayloadStreak = 0;
          await markNotified(t.user_id, new Date().toISOString());
          await logPush({
            id: logId, user_id: t.user_id, push_type: 'trial_expiry',
            title, body, deeplink: 'trial_expiry',
          });
          sent++;
        } else {
          failed++;
          if (await handleFcmFailure(guard, r, t.token)) pruned++;
        }
      } catch (_e) {
        failed++; // markNotified 실패 등 → 다음 크론에 재시도, 나머지 대상은 계속
      }
    }

    return new Response(JSON.stringify({ targets: targets.length, sent, failed, pruned, aborted: guard.aborted }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  } finally {
    if (locked) await releaseLock();
  }
});
