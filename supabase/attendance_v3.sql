-- 출석 v3 (1.5.3, 2026-12-23) — attend_v3(p_id, p_day) / makeup_attendance_v4(p_by_ad, p_id)
--   같은 요청 번호가 다시 오면 처음 결과를 그대로 준다(답이 끊겨 다시 보내도 도장·상자가 한 번).
--   attend_v3 의 날짜는 어제만 '어제'로 인정하고 나머지는 오늘. 월 25칸·5일마다 상자는 v2 와 같다.
--   기존 v2·v3 함수는 옛 앱이 쓰므로 그대로 둔다. 새 컬럼은 앱이 직접 쓰지 않는다.
begin;

alter table public.subscriptions
  add column if not exists att_req_id        uuid,
  add column if not exists att_req_result    jsonb,
  add column if not exists att_mk_req_id     uuid,
  add column if not exists att_mk_req_result jsonb;

create or replace function public.attend_v3(p_id uuid, p_day date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_date  date;
  v_month integer;
  r       record;
  v_day    integer;
  v_makeup integer;
  v_reward integer := 0;
  v_adv    boolean := false;
  v_res    jsonb;
begin
  if auth.uid() is null or p_id is null then
    return jsonb_build_object('ok', false, 'reason', 'no_auth');
  end if;

  select att_day, att_last_date, att_makeup_left, att_month, att_req_id, att_req_result
    into r
    from public.subscriptions
    where user_id = auth.uid()
    for update;

  if not found then return jsonb_build_object('ok', false, 'reason', 'no_row'); end if;
  if r.att_req_id = p_id then return r.att_req_result; end if;   -- 다시 온 요청

  v_date  := case when p_day = v_today - 1 then p_day else v_today end;
  v_month := extract(year from v_date)::integer * 100 + extract(month from v_date)::integer;
  v_day    := r.att_day;
  v_makeup := r.att_makeup_left;

  if r.att_month > v_month then   -- 지난달 출석이 늦게 도착했는데 이미 새 달이 시작됨
    return jsonb_build_object('ok', true, 'advanced', false, 'stale', true, 'day', v_day, 'makeup_left', v_makeup, 'reward', 0);
  end if;
  if r.att_month is distinct from v_month then v_day := 0; v_makeup := 3; end if;

  if r.att_last_date >= v_date then
    return jsonb_build_object('ok', true, 'advanced', false, 'already', true, 'day', v_day, 'makeup_left', v_makeup, 'reward', 0);
  end if;

  if v_day < 25 then
    v_day := v_day + 1;
    v_reward := public._att_milestone(v_day);
    v_adv := true;
  end if;

  v_res := jsonb_build_object('ok', true, 'advanced', v_adv, 'day', v_day, 'makeup_left', v_makeup, 'reward', v_reward, 'full', v_day >= 25);
  update public.subscriptions
    set att_day = v_day, att_last_date = v_date, att_makeup_left = v_makeup, att_month = v_month,
        peakbox_count = peakbox_count + v_reward, att_req_id = p_id, att_req_result = v_res
    where user_id = auth.uid();
  return v_res;
end;
$$;

create or replace function public.makeup_attendance_v4(p_by_ad boolean, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date    := (now() at time zone 'Asia/Seoul')::date;
  v_month integer := extract(year from v_today)::integer * 100 + extract(month from v_today)::integer;
  r       record;
  v_day    integer;
  v_makeup integer;
  v_reward integer := 0;
  v_res    jsonb;
begin
  if auth.uid() is null or p_id is null then
    return jsonb_build_object('ok', false, 'reason', 'no_auth');
  end if;

  select att_day, att_makeup_left, att_month, att_mk_req_id, att_mk_req_result
    into r
    from public.subscriptions
    where user_id = auth.uid()
    for update;

  if not found then return jsonb_build_object('ok', false, 'reason', 'no_row'); end if;
  if r.att_mk_req_id = p_id then return r.att_mk_req_result; end if;

  v_day    := r.att_day;
  v_makeup := r.att_makeup_left;
  if r.att_month is distinct from v_month then v_day := 0; v_makeup := 3; end if;

  if v_day >= 25 then
    return jsonb_build_object('ok', false, 'reason', 'full', 'day', 25, 'makeup_left', v_makeup);
  end if;

  if v_makeup > 0 then
    v_makeup := v_makeup - 1;
  elsif not coalesce(p_by_ad, false) then
    return jsonb_build_object('ok', false, 'reason', 'no_left', 'day', v_day, 'makeup_left', 0);
  end if;

  v_day := v_day + 1;
  v_reward := public._att_milestone(v_day);
  v_res := jsonb_build_object('ok', true, 'day', v_day, 'makeup_left', v_makeup, 'reward', v_reward, 'full', v_day >= 25);
  update public.subscriptions
    set att_day = v_day, att_makeup_left = v_makeup, att_month = v_month, att_makeup_last_date = v_today,
        peakbox_count = peakbox_count + v_reward, att_mk_req_id = p_id, att_mk_req_result = v_res
    where user_id = auth.uid();
  return v_res;
end;
$$;

revoke execute on function public.attend_v3(uuid, date) from public, anon;
revoke execute on function public.makeup_attendance_v4(boolean, uuid) from public, anon;
grant execute on function public.attend_v3(uuid, date) to authenticated;
grant execute on function public.makeup_attendance_v4(boolean, uuid) to authenticated;

commit;
