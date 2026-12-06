-- ───────────────────────────────────────────────────────────
-- push_safety_stage0_20261206_check.sql : 0단계 SQL 실행 후 확인 (읽기 전용, 2026-12-06)
--   push_tokens 를 읽는 라이브 함수 전부와 invalid_at 반영 여부.
--   기대: has_invalid_at 가 전부 true. 예외 = push_token_unregister(본인 토큰 삭제, 대상 아님).
--   그 밖에 false 가 있으면 구현 세션에 알려 주기.
--   실행 = 전체 붙여넣고 실행.
-- ───────────────────────────────────────────────────────────

select p.proname                                   as name,
       pg_get_function_identity_arguments(p.oid)   as args,
       p.prosrc ilike '%invalid_at%'               as has_invalid_at,
       (select count(*) from public.push_switch)   as switch_rows,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'push_tokens' and column_name = 'invalid_at') as invalid_at_column
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prosrc ilike '%push_tokens%'
order by has_invalid_at, name;
