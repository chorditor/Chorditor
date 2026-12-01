-- ───────────────────────────────────────────────────────────
-- push_consent_20261201.sql : 푸시 수신 동의 — 선택 기록 테이블 + 토큰 쓰기 RPC
--   계획 = hub/submissions/2026-12-01_dev-verify_plan_push-consent-fix.md §2·§10 (반영 순서 1)
--   목적 = 유저가 직접 끈 뒤에는 푸시가 가지 않게 한다. 직접 한 선택은 서버에 남겨 재설치·새 기기에서도 유지한다.
--
--   만드는 것
--     push_choice            유저별 마지막 직접 선택(on/off + 출처 app/os). 앱은 직접 읽고 쓰지 못하고 RPC로만.
--     push_token_register    이 기기 토큰을 본인 계정으로 저장(같은 기기 다른 계정이면 새 계정으로 옮김)
--     push_token_unregister  이 기기 토큰을 본인 계정에서 삭제
--     push_choice_set        직접 한 선택을 기록
--     push_choice_get        본인 선택 기록(없으면 null)
--   초기 데이터 = push_block(온보딩 "나중에"·OS 거부 명단) → push_choice off 로 복사. push_block 은 보상 명단용으로 남긴다.
--
--   건드리지 않는 것 = push_tokens 의 기존 정책(INSERT·UPDATE·SELECT), 발송 함수, 임시 차단 트리거.
--     → 구버전 앱 동작은 그대로다. INSERT 정책 삭제는 새 앱 배포 확인 후(반영 순서 3).
--   주의 = 임시 차단 트리거(push_tokens_block_gate)가 켜져 있는 동안은 명단 유저의 register 도 조용히 버려진다(해제 = 순서 5).
--
--   실행 = 새 앱 배포 전에 Supabase SQL Editor에 전체 붙여넣고 실행. 다시 실행해도 안전(if not exists / or replace / do nothing)
-- ───────────────────────────────────────────────────────────

create table if not exists public.push_choice (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state   text not null check (state in ('on', 'off')),
  source  text not null check (source in ('app', 'os')),   -- app = 앱 안에서 고름 / os = OS 권한 창·OS 설정
  at      timestamptz not null default now()
);

alter table public.push_choice enable row level security;
revoke all on public.push_choice from anon, authenticated;


-- 이 기기 토큰을 본인 계정으로 저장.
--   같은 토큰이 다른 계정에 있으면(같은 기기 다른 계정 로그인) 새 계정으로 옮긴다.
--   세부 토글(nudge·winback·peakfull)은 같은 계정이 다시 저장할 때 서버 값을 유지한다
--   (설정의 세부 토글은 계정의 모든 기기 행을 바꾸므로, 다른 기기의 옛 값으로 덮어쓰지 않게).
create or replace function public.push_token_register(
  p_token    text,
  p_platform text,
  p_lang     text,
  p_tz       text,
  p_nudge    boolean,
  p_winback  boolean,
  p_peakfull boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  u uuid := auth.uid();
begin
  if u is null then raise exception 'push_token_register: not authenticated'; end if;
  if p_token is null or length(p_token) = 0 or length(p_token) > 4096 then
    raise exception 'push_token_register: bad token';
  end if;

  insert into public.push_tokens as t
    (user_id, token, platform, lang, tz, nudge_enabled, winback_enabled, peakfull_enabled, updated_at)
  values
    (u, p_token, left(p_platform, 16), coalesce(nullif(left(p_lang, 8), ''), 'ko'), left(p_tz, 64),
     coalesce(p_nudge, true), coalesce(p_winback, true), coalesce(p_peakfull, true), now())
  on conflict (token) do update set
    user_id          = excluded.user_id,
    platform         = excluded.platform,
    lang             = excluded.lang,
    tz               = excluded.tz,
    nudge_enabled    = case when t.user_id = excluded.user_id then t.nudge_enabled    else excluded.nudge_enabled    end,
    winback_enabled  = case when t.user_id = excluded.user_id then t.winback_enabled  else excluded.winback_enabled  end,
    peakfull_enabled = case when t.user_id = excluded.user_id then t.peakfull_enabled else excluded.peakfull_enabled end,
    updated_at       = now();
end;
$$;

-- 이 기기 토큰을 본인 계정에서 삭제(본인 행만).
create or replace function public.push_token_unregister(p_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  u uuid := auth.uid();
begin
  if u is null then raise exception 'push_token_unregister: not authenticated'; end if;
  if p_token is null or length(p_token) = 0 then return; end if;
  delete from public.push_tokens where token = p_token and user_id = u;
end;
$$;

-- 직접 한 선택을 기록(마지막 선택이 남는다).
create or replace function public.push_choice_set(p_state text, p_source text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  u uuid := auth.uid();
begin
  if u is null then raise exception 'push_choice_set: not authenticated'; end if;
  if p_state not in ('on', 'off') or p_source not in ('app', 'os') then
    raise exception 'push_choice_set: bad value';
  end if;
  insert into public.push_choice (user_id, state, source, at)
  values (u, p_state, p_source, now())
  on conflict (user_id) do update set state = excluded.state, source = excluded.source, at = excluded.at;
end;
$$;

-- 본인 선택 기록. 없으면 null.
create or replace function public.push_choice_get()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  u uuid := auth.uid();
  r jsonb;
begin
  if u is null then raise exception 'push_choice_get: not authenticated'; end if;
  select jsonb_build_object('state', c.state, 'source', c.source, 'at', c.at)
    into r
    from public.push_choice c
   where c.user_id = u;
  return r;
end;
$$;

-- 실행 권한: 로그인 유저만
revoke all on function public.push_token_register(text, text, text, text, boolean, boolean, boolean) from public, anon;
revoke all on function public.push_token_unregister(text) from public, anon;
revoke all on function public.push_choice_set(text, text) from public, anon;
revoke all on function public.push_choice_get() from public, anon;
grant execute on function public.push_token_register(text, text, text, text, boolean, boolean, boolean) to authenticated;
grant execute on function public.push_token_unregister(text) to authenticated;
grant execute on function public.push_choice_set(text, text) to authenticated;
grant execute on function public.push_choice_get() to authenticated;


-- 초기 데이터: 온보딩 "나중에" → off/app, "알림 받기" 후 OS 허용 안 됨 → off/os.
-- 이미 기록이 있는 유저는 건드리지 않는다(다시 실행해도 새 앱이 남긴 선택을 덮지 않음).
insert into public.push_choice (user_id, state, source, at)
select b.user_id, 'off', case when b.reason = 'later' then 'app' else 'os' end, b.source_at
  from public.push_block b
 where exists (select 1 from auth.users au where au.id = b.user_id)
on conflict (user_id) do nothing;


-- 확인: 함수 4개, 기록 행 수 = 명단 행 수(탈퇴 유저 제외)
select
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('push_token_register', 'push_token_unregister', 'push_choice_set', 'push_choice_get')) as 함수수_기대4,
  (select count(*) from public.push_choice) as 선택기록_행수,
  (select count(*) from public.push_block b where exists (select 1 from auth.users au where au.id = b.user_id)) as 명단_행수_같아야함;
