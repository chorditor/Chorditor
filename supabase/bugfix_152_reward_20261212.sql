-- ───────────────────────────────────────────────────────────
-- bugfix_152_reward_20261212.sql : 1.5.2 버그픽스 보상 — 피크상자 3개, 계정당 1회 (2026-12-12 사용자 지정)
--   원인 버그: 여정 점 찍기에서 정답을 전부 찍고 엉뚱한 점을 더 찍으면 오답풀이에서 진행 불가
--   앱: shared.js checkBugfix152 / claimBugfix152 (1.5.2 앱에서만 호출 — 대상 = 1.5.2 앱을 연 모든 유저, 신규 포함)
--   이후 보상에도 쓸 수 있게 수령 기록 테이블은 보상 키(reward_key) 단위
--   실행 = Supabase SQL Editor에 전체 붙여넣고 실행. 다시 실행해도 안전
-- ───────────────────────────────────────────────────────────

create table if not exists public.reward_claims (
  user_id    uuid        not null references auth.users(id) on delete cascade,
  reward_key text        not null,
  amount     integer     not null,
  claimed_at timestamptz not null default now(),
  primary key (user_id, reward_key)
);
alter table public.reward_claims enable row level security;
drop policy if exists reward_claims_select_own on public.reward_claims;
create policy reward_claims_select_own on public.reward_claims
  for select to authenticated using (user_id = auth.uid());

-- 받았는지 조회
create or replace function public.get_bugfix_152_status()
returns json language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then return json_build_object('ok', false, 'reason', 'no_auth'); end if;
  return json_build_object('ok', true, 'claimed',
    exists (select 1 from public.reward_claims where user_id = auth.uid() and reward_key = 'bugfix_1_5_2'));
end;
$$;
grant execute on function public.get_bugfix_152_status() to authenticated;

-- 수령: 피크상자 +3, 계정당 1회
create or replace function public.claim_bugfix_152()
returns json language plpgsql security definer set search_path = public
as $$
declare v_n integer; v_box integer;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'reason', 'no_auth'); end if;
  perform 1 from public.subscriptions where user_id = auth.uid() for update;
  if not found then return json_build_object('ok', false, 'reason', 'no_row'); end if;
  insert into public.reward_claims (user_id, reward_key, amount) values (auth.uid(), 'bugfix_1_5_2', 3)
    on conflict do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then return json_build_object('ok', false, 'reason', 'already'); end if;
  update public.subscriptions set peakbox_count = peakbox_count + 3
    where user_id = auth.uid() returning peakbox_count into v_box;
  return json_build_object('ok', true, 'reward', 3, 'peakbox_count', v_box);
end;
$$;
grant execute on function public.claim_bugfix_152() to authenticated;

-- 확인: 테이블·함수 2개가 있으면 전부 OK
select 'reward_claims 테이블' as item, case when to_regclass('public.reward_claims') is not null then 'OK' else 'NG' end as result
union all select 'get_bugfix_152_status', case when to_regprocedure('public.get_bugfix_152_status()') is not null then 'OK' else 'NG' end
union all select 'claim_bugfix_152',      case when to_regprocedure('public.claim_bugfix_152()') is not null then 'OK' else 'NG' end;
