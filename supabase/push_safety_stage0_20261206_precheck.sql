-- ───────────────────────────────────────────────────────────
-- push_safety_stage0_20261206_precheck.sql : 0단계 SQL 실행 전 대조 (읽기 전용, 2026-12-06)
--   push_safety_stage0_20261206.sql 은 repo 파일의 함수 본문을 복사해 create or replace 한다.
--   라이브 본문이 repo 와 다르면(누가 라이브에서만 고친 경우) 그 수정을 되돌리게 되므로 먼저 대조한다.
--   expected.md5 = repo 원본 파일의 마지막 정의 본문(invalid_at 추가 전) md5.
--   줄바꿈(CRLF/LF)·줄 끝 공백·앞뒤 공백은 양쪽 모두 정리한 뒤 비교(2026-12-06 수정: 정리 없이 비교해 18개 전부 '다름'으로 나왔음).
--
--   결과 status 읽는 법:
--     같음(실행 가능)          → 그대로 실행
--     이미 반영                → 이미 invalid_at 이 들어 있음(재실행이면 정상)
--     다름(실행 전 확인 필요)  → 실행하지 말고 이 행을 구현 세션에 알려 주기(줄바꿈·공백 차이일 수도 있음)
--     목록 밖(이 SQL이 안 고침) → push_tokens 를 읽는 라이브 함수인데 이번 SQL 대상이 아님 → 알려 주기
--                                 (push_token_unregister = 본인 토큰 삭제라 대상 아님, 정상)
--     라이브에 없음            → 알려 주기
--   실행 = 전체 붙여넣고 실행.
-- ───────────────────────────────────────────────────────────

with expected(name, md5) as (values
    ('get_push_due_users', '7b176c501aede45bc5ceec58bda3a89f'),
    ('get_push_users_at_local', 'ac73dd62fa50d4c8e1c161beaf046011'),
    ('get_push_en_tokens', '5be5d2d6e9ec47da1977658cfe8d480f'),
    ('get_push_token_tz', '8f358b0524967d76edaf497ac1525e13'),
    ('get_push_token_langs', '785955b15ebd586789aa67ff633f4ef8'),
    ('get_nudge_targets', '8d989c64acc99ad9d2cc4ec18d9de922'),
    ('get_broadcast_targets', '779fa8ff033bbeb7f07755f9cd54f660'),
    ('get_peak_full_targets', '317388ee116279af1313ef4a907095eb'),
    ('get_quiz_abandoned_targets', 'aa59b5d64acb856a92a37337cf0a1299'),
    ('get_quiz_pattern_targets', '057440c5072a2efda3a5882ac43c833f'),
    ('get_quiz_link_targets', '6abe6394f88c8e93a032cdee8e563b03'),
    ('get_scale_abandoned_targets', '6b69bd5213907e16063d92eda3ccfdfe'),
    ('get_scale_pattern_targets', '1a5f1f5d5b68b1168576ff95da3274e1'),
    ('get_scale_link_targets', '5613a1763750279b68a08e68ad6a9291'),
    ('get_trial_expiry_targets', '50de69a6768a337c2c530154d3f88934'),
    ('get_winback_targets', '18de808ae228edd2a91a51fa9f0e4683'),
    ('get_quiz_active_targets', '3f3a005423bc2b235e2caf76d868e43d'),
    ('push_token_register', 'd8416a1390f1179d0745caec930ca963')
),
live as (
  select p.proname::text as name,
         pg_get_function_identity_arguments(p.oid) as args,
         md5(btrim(regexp_replace(replace(p.prosrc, chr(13), ''), '[ ' || chr(9) || ']+' || chr(10), chr(10), 'g'), ' ' || chr(9) || chr(10))) as md5,
         p.prosrc
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and (p.prosrc ilike '%push_tokens%' or p.proname in (select name from expected))
)
select coalesce(l.name, e.name) as name,
       l.args,
       case when l.name is null                 then '라이브에 없음'
            when e.name is null                 then '목록 밖(이 SQL이 안 고침)'
            when l.prosrc ilike '%invalid_at%'  then '이미 반영'
            when l.md5 = e.md5                  then '같음(실행 가능)'
            else '다름(실행 전 확인 필요)' end  as status
from live l
full join expected e on e.name = l.name
order by status, name;
