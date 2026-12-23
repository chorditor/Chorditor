-- 지난 출석 채우기 — attendance_days.sql 다음에 실행. 다시 실행해도 안전(on conflict do nothing)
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

