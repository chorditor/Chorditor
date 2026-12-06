-- ───────────────────────────────────────────────────────────
-- push_cron.sql : [2026-12-06 폐기] 옛 일일 호출('push-winback-daily', 20:30 KST) 정리용.
--   윈백 폐기 + 디스패치는 15분 주기(push-dispatch-15min, push_cron_quiz_dispatch.sql)로 이전됨.
--   이 파일은 더 이상 cron 을 만들지 않는다. 옛 이름이 남아 있으면 지우기만 한다.
-- ───────────────────────────────────────────────────────────

select cron.unschedule('push-winback-daily')
where exists (select 1 from cron.job where jobname = 'push-winback-daily');
