-- ───────────────────────────────────────────────────────────
-- experiment_refund_75_25_20261202.sql : 퀴즈 환급 재배정 — +3 75% / +4 25% (신규·기존 모두)
--   실험 이름 = refund_2026_12 / 그룹 variant = R3(+3)·R4(+4) / 배정 = md5(user_id + 'refund_2026_12') % 4 (0 → +4)
--   부스트 길이(1일·7일 50:50)는 기존 refund_boost_2026_12 배정을 그대로 쓴다. 그 실험의 환급 값은 새 실험이 켜져 있는 동안 쓰지 않는다.
--
--   ⚠ 이 파일을 실행해도 바뀌는 것은 없다 — 새 실험은 '꺼진 상태'로 만들어진다.
--     켜는 것은 별도 파일(experiment_refund_75_25_on_20261202.sql). 켜는 순간 출시 중인 1.5.0 앱에도 적용된다.
--   실행 = Supabase SQL Editor에 전체 붙여넣고 실행. 다시 실행해도 안전(켜져 있었다면 켜진 상태 유지)
-- ───────────────────────────────────────────────────────────

insert into public.experiment_config (experiment, active) values ('refund_2026_12', false)
on conflict (experiment) do nothing;

create or replace function public.get_or_start_boost()
returns json language plpgsql security definer set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
  c          record;
  a          record;
  v_start    timestamptz;
  v_end      timestamptz;
  v_new      boolean := false;
  v_assigned boolean := false;
  v_active   boolean;
  v_bucket   integer;
  v_days     integer;
  v_refund   integer;
  rc         record;                -- 환급 실험(refund_2026_12) 설정
  ra         record;                -- 환급 실험 배정
  v_ractive  boolean;
  v_rbucket  integer;
  v_rnew     boolean := false;      -- 이번 호출에서 환급 실험에 처음 배정됨
  v_ron      boolean;               -- 환급 실험 값이 적용되는가
begin
  if v_uid is null then return json_build_object('ok', false, 'reason', 'no_auth'); end if;

  select * into c from public.experiment_config where experiment = 'refund_boost_2026_12';
  v_active := coalesce(c.active, false);

  if not exists (select 1 from public.journey_boost where user_id = v_uid) then
    v_days := coalesce(c.default_boost_days, 7);
    if v_active then
      v_bucket := ('x' || substr(md5(v_uid::text || c.experiment), 1, 7))::bit(28)::integer % 4;   -- 0~3
      v_days := case when v_bucket in (0, 2) then 7 else 1 end;                                      -- A·C = 7일 / B·D = 1일
      insert into public.experiment_assignments (user_id, experiment, variant, refund, boost_days, signup_at, plan_at_assign, peak_at_assign)
      select v_uid, c.experiment, (array['A', 'B', 'C', 'D'])[v_bucket + 1],
             case when v_bucket in (0, 1) then 4 else 3 end,                                         -- A·B = +4 / C·D = +3
             v_days, u.created_at, s.plan, s.peak_balance
      from auth.users u left join public.subscriptions s on s.user_id = u.id
      where u.id = v_uid
      on conflict (user_id, experiment) do nothing;
      v_assigned := found;
    end if;
    insert into public.journey_boost (user_id, started_at, ends_at)
    values (v_uid, now(), now() + make_interval(days => v_days))
    on conflict (user_id) do nothing;
    v_new := found;
  end if;

  -- 환급 실험: 켜져 있으면 신규·기존 모두 첫 호출에서 배정(+3 75% / +4 25%). 부스트 길이 배정과 별개(해시에 다른 실험 이름)
  select * into rc from public.experiment_config where experiment = 'refund_2026_12';
  v_ractive := coalesce(rc.active, false);
  if v_ractive then
    v_rbucket := ('x' || substr(md5(v_uid::text || 'refund_2026_12'), 1, 7))::bit(28)::integer % 4;   -- 0 = +4, 1~3 = +3
    insert into public.experiment_assignments (user_id, experiment, variant, refund, signup_at, plan_at_assign, peak_at_assign)
    select v_uid, 'refund_2026_12', case when v_rbucket = 0 then 'R4' else 'R3' end,
           case when v_rbucket = 0 then 4 else 3 end, u.created_at, s.plan, s.peak_balance
    from auth.users u left join public.subscriptions s on s.user_id = u.id
    where u.id = v_uid
    on conflict (user_id, experiment) do nothing;
    v_rnew := found;
  end if;

  select started_at, ends_at into v_start, v_end from public.journey_boost where user_id = v_uid;
  select * into a from public.experiment_assignments where user_id = v_uid and experiment = 'refund_boost_2026_12';

  select * into ra from public.experiment_assignments where user_id = v_uid and experiment = 'refund_2026_12';
  v_ron := v_ractive and ra.user_id is not null;

  -- 환급 실험이 켜져 있으면 그 값, 아니면 지금까지와 같은 값(2×2 실험 배정 → 기본값)
  v_refund := case when v_ron then ra.refund
                   when v_active and a.user_id is not null then a.refund
                   else coalesce(c.default_refund, 4) end;

  return json_build_object(
    'ok', true,
    'started', v_new,
    'start', (extract(epoch from v_start) * 1000)::bigint,
    'end',   (extract(epoch from v_end) * 1000)::bigint,
    'now',   (extract(epoch from now()) * 1000)::bigint,
    'refund', v_refund,
    'experiment', case when v_active and a.user_id is not null then 'refund_boost_2026_12' else null end,
    'group', case when v_active then a.variant else null end,
    'boost_days', a.boost_days,
    'refund_experiment', case when v_ron then 'refund_2026_12' else null end,
    'refund_group', case when v_ron then ra.variant else null end,
    'refund_assigned', v_rnew,                                                                       -- 앱이 refund_assigned 이벤트를 한 번 남김
    'assigned', v_assigned,                                                                          -- 이번 호출에서 처음 배정됨(앱이 experiment_assigned 이벤트를 한 번 남김)
    'signup_at', case when a.signup_at is null then null else (extract(epoch from a.signup_at) * 1000)::bigint end
  );
end;
$$;
grant execute on function public.get_or_start_boost() to authenticated;

select experiment, active, default_refund, default_boost_days from public.experiment_config order by experiment;
