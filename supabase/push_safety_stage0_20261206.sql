-- ───────────────────────────────────────────────────────────
-- push_safety_stage0_20261206.sql : 푸시 개편 0단계 — 토큰 무효 표시 + 발송 스위치 (2026-12-06)
--   요청서: hub/submissions/2026-12-06_push-design_request_push-safety-stop-peakfix.md §2 (0-1, 0-2)
--
--   1) push_tokens.invalid_at 추가 — 발송 함수가 FCM 404/UNREGISTERED/토큰 형식 오류 때 행을 지우지 않고 여기에 시각을 남긴다.
--   2) push_switch 표 — 발송 함수 6개가 시작할 때 자기 type 을 읽고, false 거나 못 읽으면 보내지 않는다.
--   3) push_tokens 를 읽는 SQL 함수 17개에 invalid_at is null 추가, push_token_register 재등록 시 invalid_at = null.
--      함수 본문은 각 원본 파일의 마지막 정의를 그대로 복사하고 invalid_at 줄만 더했다(반환형·인자 변경 없음 → 기존 권한 유지).
--
--   스키마는 추가만 한다(열 삭제·이름 변경 없음).
--   실행 = Supabase SQL Editor 에 이 파일 전체를 붙여넣고 한 번에 실행. 다시 실행해도 안전(if not exists / do nothing / or replace).
--   순서 = 이 SQL 먼저 → Edge Function 6개 배포. (함수를 먼저 배포하면 push_switch 를 못 읽어 전부 switch_off 로 멈춘다 — 안전 쪽이지만 발송이 멈춤)
--   주의 = 아래 스위치 초기값대로 winback·trial_expiry·weekly 는 false 다. 새 Edge Function 을 배포하는 순간 이 세 유형은 발송이 멈춘다
--          (사용자 결정 2026-12-03·12-06 중단 대상. cron 해제는 1단계).
--   비상 정지 = update public.push_switch set enabled = false;
-- ───────────────────────────────────────────────────────────

-- ① 토큰 무효 표시 열
alter table public.push_tokens
  add column if not exists invalid_at timestamptz;

-- ② 발송 스위치. anon 키는 공개돼 있으므로 RLS 를 켜고 정책은 두지 않는다(service_role 만 읽고 씀 — RLS 우회).
create table if not exists public.push_switch (
  type    text primary key,
  enabled boolean not null default false
);

insert into public.push_switch (type, enabled) values
  ('nudge', true), ('peak_full', true), ('broadcast', true),
  ('winback', false), ('trial_expiry', false), ('weekly', false)
on conflict (type) do nothing;

alter table public.push_switch enable row level security;
revoke all on public.push_switch from anon, authenticated;

-- ③ push_tokens 를 읽는 함수 — invalid_at is null 추가
-- ── get_push_due_users — 원본: supabase/push_due_users.sql
create or replace function public.get_push_due_users(p_now timestamptz default now())
returns table (user_id uuid, time_slot text, tz text)
language sql
security definer
set search_path = public
as $$
  with user_tz as (
    select distinct on (pt.user_id)
      pt.user_id,
      coalesce(z.name, 'Asia/Seoul') as tz
    from push_tokens pt
    left join pg_timezone_names z on z.name = pt.tz
    where pt.user_id is not null
      and pt.invalid_at is null
    order by pt.user_id, pt.updated_at desc
  ),
  due_tz as (
    select
      t.tz,
      to_char(date_bin('15 minutes', p_now at time zone t.tz, timestamp '2000-01-01'), 'HH24MI') as slot
    from (select distinct tz from user_tz) t
  ),
  cand as (
    select u.user_id, u.tz, d.slot
    from user_tz u
    join due_tz d on d.tz = u.tz
    where d.slot in ('1600', '2045')
  ),
  bucketed as (
    select
      c.user_id,
      count(*) filter (where extract(hour from ae.created_at at time zone c.tz) between 14 and 17) as cnt_16,
      count(*) filter (where extract(hour from ae.created_at at time zone c.tz) between 19 and 23) as cnt_2045
    from cand c
    join analytics_events ae on ae.user_id = c.user_id
    group by c.user_id
  )
  select c.user_id, c.slot, c.tz
  from cand c
  join bucketed b on b.user_id = c.user_id
  where c.slot = case when b.cnt_16 >= b.cnt_2045 * 1.5 then '1600' else '2045' end;
$$;

-- ── get_push_users_at_local — 원본: supabase/push_due_users.sql
create or replace function public.get_push_users_at_local(
  p_hhmi   text,
  p_isodow int default null,
  p_now    timestamptz default now()
)
returns table (user_id uuid, tz text)
language sql
security definer
set search_path = public
as $$
  with user_tz as (
    select distinct on (pt.user_id)
      pt.user_id,
      coalesce(z.name, 'Asia/Seoul') as tz
    from push_tokens pt
    left join pg_timezone_names z on z.name = pt.tz
    where pt.user_id is not null
      and pt.invalid_at is null
    order by pt.user_id, pt.updated_at desc
  ),
  due_tz as (
    select t.tz
    from (select distinct tz from user_tz) t
    where to_char(date_bin('15 minutes', p_now at time zone t.tz, timestamp '2000-01-01'), 'HH24MI') = p_hhmi
      and (p_isodow is null or extract(isodow from p_now at time zone t.tz) = p_isodow)
  )
  select u.user_id, u.tz
  from user_tz u
  join due_tz d on d.tz = u.tz;
$$;

-- ── get_push_en_tokens — 원본: supabase/push_due_users.sql
create or replace function public.get_push_en_tokens()
returns text[]
language sql security definer set search_path = public
as $$
  select coalesce(array_agg(token), '{}') from public.push_tokens where lang = 'en' and invalid_at is null;
$$;

-- ── get_push_token_tz — 원본: supabase/push_due_users.sql
create or replace function public.get_push_token_tz()
returns jsonb
language sql security definer set search_path = public
as $$
  select coalesce(jsonb_object_agg(pt.token, pt.tz), '{}'::jsonb)
  from public.push_tokens pt
  join pg_timezone_names z on z.name = pt.tz
  where pt.tz <> 'Asia/Seoul' and pt.invalid_at is null;
$$;

-- ── get_push_token_langs — 원본: supabase/push_i18n.sql
create or replace function public.get_push_token_langs()
returns jsonb
language sql security definer set search_path = public
as $$
  select coalesce(jsonb_object_agg(token, lang), '{}'::jsonb)
  from public.push_tokens
  where lang <> 'ko' and invalid_at is null;
$$;

-- ── get_nudge_targets — 원본: supabase/push_nudge_server.sql
create or replace function public.get_nudge_targets()
 returns table(
   user_id         uuid,
   token           text,
   platform        text,
   nickname        text,
   last_training   text,
   rec_training    text,
   rec_levels      text,
   rec_difficulty  text,
   persona         text,
   engagement_type text,
   pref_type       text,
   least_area      text
 )
 language sql
 SECURITY DEFINER
 set search_path = public
AS $function$
  with idle as (
    -- KST 달력일 기준 유휴일수(경과 시간이 아니라 날짜 차이 → 자정 넘으면 +1일)
    -- user_last_active 캐시 사용(윈백과 동일) — analytics_events 전체를 group by 로 훑으면
    -- 캐시가 빈 첫 호출이 REST 시간 제한(8초)에 걸려 실패했음(2026-11-02 실측: 첫 호출 8.4초 → 이후 0.5초).
    select ula.user_id,
           (now() at time zone 'Asia/Seoul')::date
             - (ula.last_active_at at time zone 'Asia/Seoul')::date as idle_days
    from user_last_active ula
  ),
  -- 4개 훈련의 활동 이벤트만 모아서 유저별 가장 최근 것 = last_training
  training_events as (
    -- 최근 30일만: 이 함수의 대상은 접속 0~2일차라 마지막 훈련은 항상 최근 기록이고,
    -- 전체 이력을 훑으면 첫 호출이 REST 시간 제한(8초)에 걸려 실패했음(일반 넛지가 10-27부터 거의 안 나감)
    select user_id, created_at, 'quiz'        as training from analytics_events
      where event_name = 'quiz_completed' and created_at >= now() - interval '30 days'
    union all
    select user_id, created_at, 'scale'       from analytics_events
      where event_name = 'scale_test_submitted' and created_at >= now() - interval '30 days'
    union all
    select user_id, created_at, 'combo'       from analytics_events
      where event_name = 'reharmony_level_completed' and created_at >= now() - interval '30 days'
    union all
    select user_id, created_at, 'progression' from analytics_events
      where event_name in ('chordplay_play_started', 'progression_detail_played', 'strum_play_started')
        and created_at >= now() - interval '30 days'
  ),
  last_tr as (
    select distinct on (user_id) user_id, training
    from training_events
    order by user_id, created_at desc
  )
  select
    pt.user_id,
    pt.token,
    pt.platform,
    sub.nickname,
    lt.training as last_training,
    rec.training   as rec_training,
    rec.levels     as rec_levels,
    rec.difficulty as rec_difficulty,
    upp.persona,
    upp.engagement_type,
    upp.pref_type,
    (
      select v.area
      from (values
        ('comping', upp.total_comping + upp.cur_comping),
        ('soloing', upp.total_soloing + upp.cur_soloing),
        ('harmony', upp.total_harmony + upp.cur_harmony)
      ) as v(area, score)
      where v.area is distinct from upp.pref_type
      order by v.score, random()
      limit 1
    ) as least_area
  from push_tokens pt

  join idle on idle.user_id = pt.user_id
  join subscriptions sub on sub.user_id = pt.user_id
  join user_persona_profile upp on upp.user_id = pt.user_id
  left join last_tr lt on lt.user_id = pt.user_id

  -- 페르소나 추천 1개: priority 가중 랜덤(낮은 priority 가 더 자주 뽑힘)
  join lateral (
    select p.training, p.levels, p.difficulty
    from push_nudge_persona p
    where p.persona = upp.persona
      and p.active
    order by random() * p.priority
    limit 1
  ) rec on true

  where idle.idle_days <= 2        -- 당일·어제·그제 접속자 / 3일↑은 윈백 담당
    and pt.token is not null
    and pt.invalid_at is null
    and pt.nudge_enabled = true;   -- 설정 > 푸시알림 > 연습 알림 OFF 시 제외
$function$;

-- ── get_broadcast_targets — 원본: supabase/push_broadcast_lang_20261127.sql
create or replace function public.get_broadcast_targets(
  p_min_version_exclude text default null,
  p_broadcast_id bigint default null,
  p_limit int default 500,
  p_exclude_version_from text default null,
  p_platform text default null,
  p_include_pro boolean default false
)
returns table (
  user_id  uuid,
  token    text,
  platform text
)
language sql
security definer
set search_path = public
as $$
  select pt.user_id, pt.token, pt.platform
  from public.push_tokens pt
  left join public.subscriptions sub on sub.user_id = pt.user_id
  where (p_min_version_exclude is null
     or sub.app_version is distinct from p_min_version_exclude)
    and (p_include_pro or (
          coalesce(sub.plan, 'free') <> 'pro'
          and not coalesce(sub.promo_plan = 'pro' and sub.promo_expires_at > now(), false)
        ))
    and (p_platform is null or pt.platform = p_platform)
    and pt.invalid_at is null
    and (p_exclude_version_from is null
         or case when sub.app_version ~ '^\d+\.\d+'
              then (substring(sub.app_version from '^(\d+)')::int,
                    substring(sub.app_version from '^\d+\.(\d+)')::int)
                   < (split_part(p_exclude_version_from, '.', 1)::int,
                      split_part(p_exclude_version_from, '.', 2)::int)
              else true end)
    and coalesce(pt.lang = (select b.lang from public.push_broadcast b where b.id = p_broadcast_id), true)
    and not exists (
      select 1 from public.push_send_log l
      where l.user_id = pt.user_id
        and l.category = 'broadcast_' || p_broadcast_id::text
    )
  limit p_limit;
$$;

-- ── get_peak_full_targets — 원본: supabase/push_peak_full.sql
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
    select case
             when sub.peak_balance >= 30 then sub.peak_updated_at
             else sub.peak_updated_at + make_interval(mins => (30 - sub.peak_balance) * 30)
           end as candidate_full_at
  ) c
  where sub.plan = 'free'
    and pt.token is not null
    and pt.invalid_at is null
    and pt.peakfull_enabled = true     -- 설정 > 푸시알림 > 픽 충전 완료 OFF 시 제외
    and c.candidate_full_at <= now()
    and (sub.peak_full_notified_at is null or sub.peak_full_notified_at < c.candidate_full_at);
$$;

-- ── get_quiz_abandoned_targets — 원본: supabase/push_quiz_abandoned.sql
create or replace function public.get_quiz_abandoned_targets()
returns table (
  user_id  uuid,
  token    text,
  platform text,
  level_id text
)
language sql
security definer
set search_path = public
as $$
  with latest_started as (
    select distinct on (user_id)
      user_id,
      properties->>'level_id' as level_id,
      created_at
    from analytics_events
    where event_name = 'quiz_level_started'
      and user_id is not null
    order by user_id, created_at desc
  )
  select
    pt.user_id, pt.token, pt.platform,
    ls.level_id
  from latest_started ls
  join push_tokens pt on pt.user_id = ls.user_id
  where pt.token is not null
    and pt.invalid_at is null
    and pt.nudge_enabled = true
    -- 최근 7일 이내에 시작한 중단만
    and ls.created_at >= now() - interval '7 days'
    -- 이 중단에 대해 이미 보냈으면 제외(중단 1건당 1회)
    and not exists (
      select 1 from push_send_log l
      where l.user_id = ls.user_id
        and l.push_type = 'quiz_abandoned'
        and l.sent_at > ls.created_at
    )
    -- 그 이후 같은 레벨을 완료한 적 있으면 제외(이미 끝냈거나 재도전 완료)
    and not exists (
      select 1 from analytics_events e
      where e.event_name = 'quiz_completed'
        and e.user_id = ls.user_id
        and (e.properties->>'level_id') = ls.level_id
        and e.created_at > ls.created_at
    );
$$;

-- ── get_quiz_pattern_targets — 원본: supabase/push_quiz_pattern.sql
create or replace function public.get_quiz_pattern_targets()
returns table (
  user_id        uuid,
  token          text,
  platform       text,
  category       text,
  level_id       text,
  next_level_id  text,
  challenge_id   text
)
language sql
security definer
set search_path = public
as $$
  with per_level as (
    -- 유저×레벨별 시도횟수·정답률(합산 방식 — 세션별 평균 아님)
    select
      user_id,
      properties->>'level_id'                                      as level_id,
      count(*)                                                     as attempts,
      sum((properties->>'correct_count')::int)                     as total_correct,
      sum((properties->>'total')::int)                             as total_questions,
      max(created_at)                                              as last_played_at
    from analytics_events
    where event_name = 'quiz_completed'
      and user_id is not null
      and (properties->>'level_id') ~ '^[0-9]+$'   -- 일반 레벨만(챌린지 c1~c3 제외)
    group by user_id, properties->>'level_id'
  ),
  scored as (
    select
      user_id, level_id, attempts, last_played_at,
      round(total_correct::numeric / nullif(total_questions, 0) * 100, 1) as accuracy_pct
    from per_level
    where attempts >= 3   -- 최소 시도 게이트
  ),

  -- ── 트랙A: 마지막으로 수행한 레벨 기준 성적형/성장형 ──────────
  latest as (
    select distinct on (user_id) user_id, level_id, accuracy_pct
    from scored
    order by user_id, last_played_at desc
  ),
  track_level as (
    select
      l.user_id,
      case
        when l.accuracy_pct >= (
          case l.level_id
            when '1' then 90 when '2' then 85 when '3' then 80 when '4' then 80
            else 75  -- 레벨5 이상 전부 바닥값 75(어떤 레벨도 75 밑으로 안 내려감)
          end
        ) then 'quiz_level_up'
        when l.accuracy_pct < 50 then 'quiz_reinforce'
      end                    as category,
      l.level_id,
      nx.level_id            as next_level_id,
      null::text             as challenge_id
    from latest l
    left join lateral (
      -- 다음으로 플레이 가능한 숫자 레벨(미구현 레벨 건너뜀)
      select n.level_id
      from quiz_level_names n
      where n.level_id ~ '^[0-9]+$'
        and n.playable
        and n.level_id::int > l.level_id::int
      order by n.level_id::int
      limit 1
    ) nx on true
  ),
  track_level_final as (
    select user_id, category, level_id, next_level_id, challenge_id
    from track_level
    where category is not null
      -- 다음 레벨이 없으면(최고 레벨 도달) 성적형은 보낼 곳이 없음 → 제외
      and (category <> 'quiz_level_up' or next_level_id is not null)
  ),

  -- ── 트랙B: 챌린지 (마지막 레벨과 무관, 독립 판정) ─────────────
  track_challenge as (
    select distinct on (s.user_id)
      s.user_id,
      'quiz_challenge'::text as category,
      s.level_id,
      null::text             as next_level_id,
      case s.level_id when '5' then 'c1' when '8' then 'c2' end as challenge_id
    from scored s
    where s.level_id in ('5', '8')
      and s.accuracy_pct >= 90
    order by s.user_id, s.level_id::int desc   -- 5·8 둘 다 자격이면 상위(c2) 우선
  ),

  -- ── 두 트랙 합쳐 유저당 랜덤 1개 ──────────────────────────────
  candidates as (
    select * from track_level_final
    union all
    select * from track_challenge
  ),
  picked as (
    select distinct on (user_id) *
    from candidates
    order by user_id, random()
  )
  select
    pt.user_id, pt.token, pt.platform,
    p.category, p.level_id, p.next_level_id, p.challenge_id
  from picked p
  join push_tokens pt on pt.user_id = p.user_id
  where pt.token is not null
    and pt.invalid_at is null
    and pt.nudge_enabled = true;
$$;

-- ── get_quiz_link_targets — 원본: supabase/push_quiz_link.sql
create or replace function public.get_quiz_link_targets()
returns table (
  user_id  uuid,
  token    text,
  platform text,
  level_id text
)
language sql
security definer
set search_path = public
as $$
  with latest_completed as (
    select distinct on (user_id)
      user_id,
      properties->>'level_id' as level_id,
      round(
        (properties->>'correct_count')::numeric
        / nullif((properties->>'total')::numeric, 0) * 100
      , 1) as accuracy_pct,
      created_at
    from analytics_events
    where event_name = 'quiz_completed'
      and user_id is not null
      and (properties->>'level_id') ~ '^[0-9]+$'
    order by user_id, created_at desc
  )
  select
    pt.user_id, pt.token, pt.platform,
    lc.level_id
  from latest_completed lc
  join push_tokens pt on pt.user_id = lc.user_id
  where pt.token is not null
    and pt.invalid_at is null
    and pt.nudge_enabled = true
    and lc.accuracy_pct >= 90;
$$;

-- ── get_scale_abandoned_targets — 원본: supabase/push_scale_abandoned.sql
create or replace function public.get_scale_abandoned_targets()
returns table(user_id uuid, token text, platform text, nickname text, scale_key text)
language sql
security definer
set search_path = public
as $$
  with last_started as (
    select distinct on (ae.user_id)
      ae.user_id, ae.created_at, ae.properties->>'scale_key' as scale_key
    from analytics_events ae
    where ae.event_name = 'scale_test_started'
      and ae.properties->>'scale_key' is not null
    order by ae.user_id, ae.created_at desc
  )
  select pt.user_id, pt.token, pt.platform, sub.nickname, ls.scale_key
  from last_started ls
  join push_tokens pt on pt.user_id = ls.user_id
  left join subscriptions sub on sub.user_id = ls.user_id
  where pt.token is not null
    and pt.invalid_at is null
    and pt.nudge_enabled = true
    -- 최근 7일 이내에 시작한 중단만
    and ls.created_at >= now() - interval '7 days'
    -- 이 중단에 대해 이미 보냈으면 제외(중단 1건당 1회)
    and not exists (
      select 1 from push_send_log l
      where l.user_id = ls.user_id
        and l.push_type = 'scale_abandoned'
        and l.sent_at > ls.created_at
    )
    and not exists (
      select 1 from analytics_events r
      where r.user_id = ls.user_id
        and r.event_name = 'scale_test_result'
        and r.properties->>'scale_key' = ls.scale_key
        and r.created_at > ls.created_at
    );
$$;

-- ── get_scale_pattern_targets — 원본: supabase/push_scale_pattern.sql
create or replace function public.get_scale_pattern_targets()
returns table(
  user_id       uuid,
  token         text,
  platform      text,
  nickname      text,
  category      text,
  scale_key     text,
  next_scale_key text
)
language sql
security definer
set search_path = public
as $$
  with last_key as (
    select distinct on (ae.user_id)
      ae.user_id, ae.properties->>'scale_key' as scale_key
    from analytics_events ae
    where ae.event_name = 'scale_test_result'
      and ae.properties->>'scale_key' is not null
    order by ae.user_id, ae.created_at desc
  ),
  stats as (
    select
      ae.user_id,
      ae.properties->>'scale_key' as scale_key,
      avg((ae.properties->>'score_pct')::numeric) as avg_pct,
      count(*) as attempts
    from analytics_events ae
    where ae.event_name = 'scale_test_result'
      and ae.properties->>'scale_key' is not null
    group by ae.user_id, ae.properties->>'scale_key'
  ),
  judged as (
    select
      lk.user_id,
      lk.scale_key,
      case
        when s.avg_pct >= 85 then 'scale_level_up'
        when s.avg_pct <  50 then 'scale_reinforce'
        else null
      end as category
    from last_key lk
    join stats s on s.user_id = lk.user_id and s.scale_key = lk.scale_key
    where s.attempts >= 3
  )
  select
    pt.user_id, pt.token, pt.platform, sub.nickname, j.category, j.scale_key,
    nxt.scale_key as next_scale_key
  from judged j
  join push_tokens pt on pt.user_id = j.user_id
  left join subscriptions sub on sub.user_id = j.user_id
  left join scale_level_names cur on cur.scale_key = j.scale_key
  left join scale_level_names nxt on nxt.level_id = cur.level_id + 1
  where j.category is not null
    -- 다음 스케일이 없으면(마지막 레벨) 레벨업은 보낼 곳이 없음 → 제외 (퀴즈 성적형과 동일).
    -- 안 걸러내면 문구의 {다음레벨명} 이 채워지지 않은 채로 나감(2026-11-02 확인).
    and (j.category <> 'scale_level_up' or nxt.scale_key is not null)
    and pt.token is not null and pt.invalid_at is null
    and pt.nudge_enabled = true;
$$;

-- ── get_scale_link_targets — 원본: supabase/push_scale_link.sql
create or replace function public.get_scale_link_targets()
returns table(user_id uuid, token text, platform text, nickname text, scale_key text)
language sql
security definer
set search_path = public
as $$
  with last_result as (
    select distinct on (ae.user_id)
      ae.user_id,
      (ae.properties->>'score_pct')::int as score_pct,
      ae.properties->>'scale_key' as scale_key
    from analytics_events ae
    where ae.event_name = 'scale_test_result'
      and ae.properties->>'scale_key' is not null
    order by ae.user_id, ae.created_at desc
  )
  select pt.user_id, pt.token, pt.platform, sub.nickname, lr.scale_key
  from last_result lr
  join push_tokens pt on pt.user_id = lr.user_id
  left join subscriptions sub on sub.user_id = lr.user_id
  where lr.score_pct >= 90
    and pt.token is not null
    and pt.invalid_at is null
    and pt.nudge_enabled = true;
$$;

-- ── get_trial_expiry_targets — 원본: supabase/push_trial_expiry.sql
create or replace function public.get_trial_expiry_targets()
returns table (
  user_id  uuid,
  token    text,
  platform text
)
language sql
security definer
set search_path = public
as $$
  select pt.user_id, pt.token, pt.platform
  from public.promo_redemptions pr
  join public.push_tokens pt on pt.user_id = pr.user_id
  left join public.subscriptions sub on sub.user_id = pr.user_id
  where pr.code = '10K_TRIAL_7D'
    and pr.expiry_push_sent_at is null
    and pr.redeemed_at <= now() - interval '6 days'
    and pr.redeemed_at >  now() - interval '8 days'
    and pt.token is not null
    and pt.invalid_at is null
    and pt.trial_expiry_enabled = true
    -- 결제 구독 중이면 제외(get_my_plan의 유료 판정과 동일 조건)
    and not (
      sub.status = 'active'
      and (sub.current_period_end is null or sub.current_period_end > now())
    );
$$;

-- ── get_winback_targets — 원본: supabase/push_winback_server.sql
create or replace function public.get_winback_targets()
returns table (
  user_id  uuid,
  token    text,
  platform text,
  stage    int,
  title    text,
  body     text
)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with last_active as (
    -- 유저별 마지막 활동 시각 (로그인 유저만, 토큰 보유자).
    -- user_last_active 캐시 사용(analytics_events 직접조회 X) — 30일 지난 원본
    -- 이벤트가 pg_cron으로 지워져도 이 값은 트리거로 영구 보존됨(user_last_active.sql).
    -- 캐시에 없으면(=신규 유저 등) 토큰 등록시각(pt.updated_at)을 바닥값으로.
    select pt.user_id, pt.token, pt.platform, pt.winback_enabled,
           greatest(coalesce(ula.last_active_at, pt.updated_at), pt.updated_at) as last_at
    from public.push_tokens pt
    left join public.user_last_active ula on ula.user_id = pt.user_id
    where pt.user_id is not null
      and pt.invalid_at is null
  ),
  staged as (
    -- 유휴일수 → 도달 단계(최고 임계 통과). KST 달력일 차이 기준.
    select la.*,
           (now() at time zone 'Asia/Seoul')::date
             - (la.last_at at time zone 'Asia/Seoul')::date as idle_days
    from last_active la
  ),
  target as (
    select s.user_id, s.token, s.platform, s.winback_enabled,
           case
             when s.idle_days >= 180 then 4
             when s.idle_days >= 30  then 3
             when s.idle_days >= 7   then 2
             when s.idle_days >= 3   then 1
             else 0
           end as stage
    from staged s
  )
  select
    t.user_id, t.token, t.platform, t.stage,
    w.title,
    -- 본문 풀에서 랜덤 1개
    (select elem #>> '{}' from jsonb_array_elements(w.body_pool) elem order by random() limit 1) as body
  from target t
  join public.push_winback w on w.stage = t.stage and w.active = true
  join public.user_persona_profile upp on upp.user_id = t.user_id
  where t.stage > 0
    and t.winback_enabled = true     -- 설정 > 푸시알림 > 리마인드 OFF 시 제외
    -- 한때 잘 쓰던 유저(heavy_user·habitual 이었던 적 있는 유저)만. 원래 잘 안 쓰던 유저는 윈백 안 받음.
    -- ever_active 는 push_user_segment.sql 로 추가, 배치(compute-persona-profile.js)가 한 번 true 가 되면 유지.
    and (upp.ever_active or upp.engagement_type in ('heavy_user', 'habitual'))
    -- 이번 유휴기간(마지막활동 이후) 동안 해당 단계 미발송
    and not exists (
      select 1 from public.push_winback_log l
      where l.user_id = t.user_id
        and l.stage = t.stage
        and l.sent_at > (select last_at from last_active la2 where la2.user_id = t.user_id limit 1)
    );
end;
$$;

-- ── get_quiz_active_targets — 원본: supabase/push_quiz_active.sql
create or replace function public.get_quiz_active_targets()
returns table (
  user_id        uuid,
  token          text,
  platform       text,
  nickname       text,
  top_training   text,
  ratio          numeric,
  least_training text
)
language sql
security definer
set search_path = public
as $$
  with counts as (
    select user_id, 'quiz' as training, count(*) as cnt
    from analytics_events
    where event_name = 'quiz_completed' and created_at >= now() - interval '7 days'
    group by user_id
    union all
    select user_id, 'scale', count(*)
    from analytics_events
    where event_name = 'scale_test_submitted' and created_at >= now() - interval '7 days'
    group by user_id
    union all
    select user_id, 'combo', count(*)
    from analytics_events
    where event_name = 'reharmony_level_completed' and created_at >= now() - interval '7 days'
    group by user_id
    union all
    select user_id, 'progression', count(*)
    from analytics_events
    where event_name in ('chordplay_play_started', 'progression_detail_played', 'strum_play_started')
      and created_at >= now() - interval '7 days'
    group by user_id
  ),
  stats as (
    select
      training,
      percentile_cont(0.25) within group (order by cnt) as q1,
      percentile_cont(0.75) within group (order by cnt) as q3
    from counts
    group by training
  ),
  classified as (
    select
      c.user_id, c.training, c.cnt,
      (c.cnt > s.q3 + 1.5 * (s.q3 - s.q1)) as is_outlier
    from counts c
    join stats s using (training)
  ),
  normal_agg as (
    select training, sum(cnt) as sum_c, count(*) as n
    from classified where not is_outlier
    group by training
  ),
  overall_agg as (
    select training, sum(cnt) as sum_c, count(*) as n
    from classified
    group by training
  ),
  ratios as (
    select
      c.user_id, c.training, c.cnt,
      case when c.is_outlier
        then c.cnt::numeric / nullif((o.sum_c - c.cnt)::numeric / nullif(o.n - 1, 0), 0)
        else c.cnt::numeric / nullif((n.sum_c - c.cnt)::numeric / nullif(n.n - 1, 0), 0)
      end as ratio
    from classified c
    join overall_agg o using (training)
    join normal_agg  n using (training)
  ),
  top_pick as (
    select distinct on (user_id) user_id, training as top_training, ratio
    from ratios
    where ratio >= 1.5
    order by user_id, ratio desc
  ),
  -- 추천용: 유저별 5개 훈련 중 기록이 가장 적은 훈련(미기록=0, 동률시 랜덤 — 이름순 고정 시 알파벳
  -- 순으로 combo가 항상 우선 뽑히는 편향 있었음, 2026-07-31 발견 후 수정)
  all_trainings as (
    select unnest(array['combo', 'progression', 'quiz', 'scale']) as training
  ),
  user_all as (
    select tp.user_id, t.training, coalesce(c.cnt, 0) as cnt
    from top_pick tp
    cross join all_trainings t
    left join counts c on c.user_id = tp.user_id and c.training = t.training
  ),
  least_pick as (
    select distinct on (user_id) user_id, training as least_training
    from user_all
    order by user_id, cnt asc, random()
  )
  select
    tp.user_id,
    pt.token,
    pt.platform,
    sub.nickname,
    tp.top_training,
    round(tp.ratio, 1) as ratio,
    lp.least_training
  from top_pick tp
  join least_pick lp using (user_id)
  join push_tokens pt on pt.user_id = tp.user_id
  left join subscriptions sub on sub.user_id = tp.user_id
  where pt.token is not null
    and pt.invalid_at is null
    and pt.nudge_enabled = true;
$$;

-- ── push_token_register — 원본: supabase/push_consent_20261201.sql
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
    invalid_at       = null,             -- 같은 토큰 재등록 = 다시 유효(0단계 2026-12-06)
    platform         = excluded.platform,
    lang             = excluded.lang,
    tz               = excluded.tz,
    nudge_enabled    = case when t.user_id = excluded.user_id then t.nudge_enabled    else excluded.nudge_enabled    end,
    winback_enabled  = case when t.user_id = excluded.user_id then t.winback_enabled  else excluded.winback_enabled  end,
    peakfull_enabled = case when t.user_id = excluded.user_id then t.peakfull_enabled else excluded.peakfull_enabled end,
    updated_at       = now();
end;
$$;

-- 끝. 확인은 push_safety_stage0_20261206_check.sql
