-- 출석 날짜 기록 (1.5.3, 2026-12-23) — 달력·연속 기록의 원본
--   attendance_days : 유저·날짜 한 줄. 쓰기는 서버 함수만(앱은 본인 것 조회만).
--   attend_v3       : 날짜를 남기고, 최근 7일을 답에 담음. 25칸을 다 채운 뒤에도 날짜는 남김.
--   makeup_attendance_v5(p_day, p_id) : 이번 달의 빠진 지난 날 하나를 채움(월 3회).
--   트리거          : 1.5.2 앱(advance_attendance_v2)의 출석도 날짜가 남게 함. 옛 함수는 그대로 둠.
--   지난 기록       : 마지막 출석 날짜 + 최근 30일 분석 기록에서 채움.
begin;

create table if not exists public.attendance_days (
  user_id    uuid        not null references auth.users(id) on delete cascade,
  day        date        not null,
  kind       text        not null default 'regular' check (kind in ('regular', 'makeup')),
  reward     integer     not null default 0,   -- 그날 받은 피크상자 수
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.attendance_days enable row level security;
revoke all on public.attendance_days from public, anon, authenticated;
grant select on public.attendance_days to authenticated;
drop policy if exists attendance_days_select_own on public.attendance_days;
create policy attendance_days_select_own on public.attendance_days
  for select to authenticated using (user_id = auth.uid());

-- 마지막 출석 날짜가 바뀌면 그 날짜를 남김. 여기서 오류가 나도 출석 자체는 되게 함
create or replace function public._att_day_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.att_last_date is not null and new.att_last_date is distinct from old.att_last_date then
    begin
      insert into public.attendance_days (user_id, day, reward)
      values (new.user_id, new.att_last_date, greatest(coalesce(new.peakbox_count, 0) - coalesce(old.peakbox_count, 0), 0))
      on conflict (user_id, day) do nothing;
    exception when others then
      raise warning 'attendance_days 기록 실패: %', sqlerrm;
    end;
  end if;
  return null;
end;
$$;
drop trigger if exists att_day_log on public.subscriptions;
create trigger att_day_log after update of att_last_date on public.subscriptions
  for each row execute function public._att_day_log();

-- 최근 7일(이번 주를 그리는 데 충분)
create or replace function public._att_recent(p_uid uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', day, 'kind', kind, 'reward', reward) order by day), '[]'::jsonb)
    from public.attendance_days
   where user_id = p_uid and day > (now() at time zone 'Asia/Seoul')::date - 7;
$$;
revoke execute on function public._att_recent(uuid) from public, anon, authenticated;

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

  v_date  := case when p_day = v_today - 1 then p_day else v_today end;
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

create or replace function public.makeup_attendance_v5(p_day date, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_month integer := extract(year from v_today)::integer * 100 + extract(month from v_today)::integer;
  r       record;
  v_day    integer;
  v_makeup integer;
  v_reward integer := 0;
  v_res    jsonb;
begin
  if v_uid is null or p_id is null then
    return jsonb_build_object('ok', false, 'reason', 'no_auth');
  end if;

  select att_day, att_last_date, att_makeup_left, att_month, att_mk_req_id, att_mk_req_result
    into r
    from public.subscriptions
    where user_id = v_uid
    for update;

  if not found then return jsonb_build_object('ok', false, 'reason', 'no_row'); end if;
  if r.att_mk_req_id = p_id then return r.att_mk_req_result; end if;

  v_day    := r.att_day;
  v_makeup := r.att_makeup_left;
  if r.att_month is distinct from v_month then v_day := 0; v_makeup := 3; end if;

  -- 이번 달의 지난 날만
  if p_day is null or p_day >= v_today or p_day < date_trunc('month', v_today)::date then
    return jsonb_build_object('ok', false, 'reason', 'bad_day', 'day', v_day, 'makeup_left', v_makeup);
  end if;
  if r.att_last_date = p_day or exists (select 1 from public.attendance_days where user_id = v_uid and day = p_day) then
    return jsonb_build_object('ok', false, 'reason', 'taken', 'day', v_day, 'makeup_left', v_makeup);
  end if;
  if v_makeup <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'no_left', 'day', v_day, 'makeup_left', 0);
  end if;

  v_makeup := v_makeup - 1;
  if v_day < 25 then   -- 25칸을 다 채운 뒤에도 빠진 날은 채울 수 있음(상자는 없음)
    v_day := v_day + 1;
    v_reward := public._att_milestone(v_day);
  end if;

  insert into public.attendance_days (user_id, day, kind, reward) values (v_uid, p_day, 'makeup', v_reward);
  v_res := jsonb_build_object('ok', true, 'day', v_day, 'makeup_left', v_makeup, 'reward', v_reward, 'full', v_day >= 25, 'date', p_day);
  update public.subscriptions
    set att_day = v_day, att_makeup_left = v_makeup, att_month = v_month, att_makeup_last_date = v_today,
        peakbox_count = peakbox_count + v_reward, att_mk_req_id = p_id, att_mk_req_result = v_res
    where user_id = v_uid;
  return v_res;
end;
$$;

revoke execute on function public.attend_v3(uuid, date) from public, anon;
revoke execute on function public.makeup_attendance_v5(date, uuid) from public, anon;
grant execute on function public.attend_v3(uuid, date) to authenticated;
grant execute on function public.makeup_attendance_v5(date, uuid) to authenticated;

-- 지난 기록 1) 분석 기록(최근 30일) — 상자를 받은 날은 상자 수도
insert into public.attendance_days (user_id, day, reward)
select u.id, (e.created_at at time zone 'Asia/Seoul')::date,
       max(case when e.properties->>'advanced' = 'true' and e.properties->>'day' ~ '^[0-9]{1,2}$'
                then public._att_milestone((e.properties->>'day')::integer) else 0 end)
  from public.analytics_events e
  join auth.users u on u.id::text = e.user_id::text
 where e.event_name = 'daily_mission_attended'
 group by 1, 2
on conflict (user_id, day) do nothing;

-- 지난 기록 2) 마지막 출석 날짜
insert into public.attendance_days (user_id, day)
select s.user_id, s.att_last_date
  from public.subscriptions s
  join auth.users u on u.id = s.user_id
 where s.att_last_date is not null
on conflict (user_id, day) do nothing;

commit;
