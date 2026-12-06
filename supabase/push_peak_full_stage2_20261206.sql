-- ───────────────────────────────────────────────────────────
-- push_peak_full_stage2_20261206.sql : 푸시 개편 2단계 — 피크 충전 완료 판정 수정
--   변경 전: 저장 잔액 >= 30 이면 peak_updated_at 을 "충전 완료 시각"으로 봄
--            → 소모·상자·출석으로 잔액이 바뀌어도 "가득 찼어요"가 나갈 수 있었음.
--   변경 후: 저장 잔액 < 30 이고, 시간 충전으로 30에 닿는 시각이 지났고, 아직 알리지 않은 유저만.
--            (반환 열·인자·권한 그대로, 함수 본문만 교체 → push-peak-full 코드 변경 없음)
--   선행: consume_peak_cap_fix_20261206.sql (라이브 적용 완료) — 소모 시 peak_updated_at 갱신.
--   0단계의 pt.invalid_at is null 조건은 유지.
-- 통째로 한 번에 실행.
-- ───────────────────────────────────────────────────────────

create or replace function public.get_peak_full_targets()
returns table (
  user_id  uuid,
  token    text,
  platform text,
  candidate_full_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select pt.user_id, pt.token, pt.platform, c.candidate_full_at
  from public.subscriptions sub
  join public.push_tokens pt on pt.user_id = sub.user_id
  cross join lateral (
    select sub.peak_updated_at + make_interval(mins => (30 - sub.peak_balance) * 30) as candidate_full_at
  ) c
  where sub.plan = 'free'
    and sub.peak_balance < 30           -- 저장 잔액이 30 미만인 경로만(시간 충전으로 30에 닿은 경우)
    and pt.token is not null
    and pt.invalid_at is null
    and pt.peakfull_enabled = true     -- 설정 > 푸시알림 > 픽 충전 완료 OFF 시 제외
    and c.candidate_full_at <= now()
    and (sub.peak_full_notified_at is null or sub.peak_full_notified_at < c.candidate_full_at);
$$;

grant execute on function public.get_peak_full_targets() to service_role;
