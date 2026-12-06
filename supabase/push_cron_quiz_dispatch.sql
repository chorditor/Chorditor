-- ───────────────────────────────────────────────────────────
-- push_cron_quiz_dispatch.sql : pg_cron 으로 push-dispatch(스케일 중단인지·성적·연동 + 일반 넛지) 호출.
--   [2026-12-06] 라이브 cron 은 push-dispatch-15min('*/15 * * * *') 하나.
--   15분마다 호출하면 함수가 get_push_due_users() 로 "지금 기기 현지 시각이 16:00 또는 20:45 이고
--   그게 자기 조인 유저"만 골라 보낸다(하루 1인 1건). 옛 push-quiz-1600 / push-quiz-2045 는 폐기.
--   퀴즈 중단·성적·연동 푸시는 2026-12-06 폐기(함수 코드에서 제거, DB 함수·문구는 보존).
-- ───────────────────────────────────────────────────────────

-- 기존 job 있으면 정리(재실행 안전) — 옛 이름 전부 폐기
select cron.unschedule(jobname)
from cron.job
where jobname in (
  'push-quiz-teen-1800',
  'push-quiz-adult-1600',
  'push-quiz-shared-2045',
  'push-quiz-adult-experiment-1000',
  'push-quiz-1600',
  'push-quiz-2045',
  'push-dispatch-15min'
);

-- 15분마다 호출 (시각 선별은 함수가 함)
select cron.schedule(
  'push-dispatch-15min',
  '*/15 * * * *',
  $$
  select net.http_post(
    url     := 'https://jbvkygeksohlysyvaoab.supabase.co/functions/v1/push-dispatch',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Impidmt5Z2Vrc29obHlzeXZhb2FiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYzOTk5NjgsImV4cCI6MjA5MTk3NTk2OH0.6RSgChy0Yq0H2TJpZPSoMKQ2V-OYfR0XzE1aJBBZkXI'
    ),
    body    := '{}'::jsonb
  );
  $$
);

-- 확인: select jobid, jobname, schedule, active from cron.job where jobname = 'push-dispatch-15min';
