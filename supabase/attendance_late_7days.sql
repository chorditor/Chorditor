-- 늦게 도착한 출석 7일까지 인정 (1.5.3, 2026-12-24) — attend_v3 만 교체. 이 파일 전체를 실행. 새 앱을 내기 전에 먼저 적용
create or replace function public.attend_v3(p_id uuid, p_day date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_date  date;
  v_month integer;
  r       record;
  v_day    integer;
  v_makeup integer;
  v_reward integer := 0;
  v_adv    boolean := false;
  v_has    boolean;
  v_res    jsonb;
begin
  if v_uid is null or p_id is null then
    return jsonb_build_object('ok', false, 'reason', 'no_auth');
  end if;

  select att_day, att_last_date, att_makeup_left, att_month, att_req_id, att_req_result
    into r
    from public.subscriptions
    where user_id = v_uid
    for update;

  if not found then return jsonb_build_object('ok', false, 'reason', 'no_row'); end if;
  if r.att_req_id = p_id then return r.att_req_result; end if;   -- 다시 온 요청

  -- 늦게 도착한 출석은 7일 전까지 끝낸 날로(2026-12-24). 날짜는 기기가 알려 주므로 그보다 오래됐거나 미래면 오늘
  v_date  := case when p_day between v_today - 7 and v_today - 1 then p_day else v_today end;
  v_month := extract(year from v_date)::integer * 100 + extract(month from v_date)::integer;
  v_day    := r.att_day;
  v_makeup := r.att_makeup_left;
  v_has    := exists (select 1 from public.attendance_days where user_id = v_uid and day = v_date);

  if r.att_month > v_month then   -- 지난달 출석이 늦게 도착: 날짜만 남기고 새 달 칸은 그대로
    insert into public.attendance_days (user_id, day) values (v_uid, v_date) on conflict do nothing;
    return jsonb_build_object('ok', true, 'advanced', false, 'stale', true, 'day', v_day, 'makeup_left', v_makeup, 'reward', 0,
                              'days', public._att_recent(v_uid));
  end if;
  if r.att_month is distinct from v_month then v_day := 0; v_makeup := 3; end if;

  -- 이미 출석한 날(마지막 날짜와 같으면 1.5.2 앱이 찍은 것)
  if v_has or r.att_last_date = v_date then
    insert into public.attendance_days (user_id, day) values (v_uid, v_date) on conflict do nothing;
    return jsonb_build_object('ok', true, 'advanced', false, 'already', true, 'day', v_day, 'makeup_left', v_makeup, 'reward', 0,
                              'days', public._att_recent(v_uid));
  end if;

  if v_day < 25 then
    v_day := v_day + 1;
    v_reward := public._att_milestone(v_day);
    v_adv := true;
  end if;

  insert into public.attendance_days (user_id, day, reward) values (v_uid, v_date, v_reward) on conflict do nothing;
  v_res := jsonb_build_object('ok', true, 'advanced', v_adv, 'day', v_day, 'makeup_left', v_makeup, 'reward', v_reward,
                              'full', v_day >= 25, 'days', public._att_recent(v_uid));
  update public.subscriptions
    set att_day = v_day, att_last_date = greatest(r.att_last_date, v_date), att_makeup_left = v_makeup, att_month = v_month,
        peakbox_count = peakbox_count + v_reward, att_req_id = p_id, att_req_result = v_res
    where user_id = v_uid;
  return v_res;
end;
$$;
