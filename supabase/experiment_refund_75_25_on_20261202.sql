-- 환급 75:25 켜기 — 실행 순간부터 출시 중인 앱을 포함해 다음 홈·퀴즈 진입 때 +3/+4가 새로 배정된다
update public.experiment_config set active = true, updated_at = now() where experiment = 'refund_2026_12';
select experiment, active, updated_at from public.experiment_config where experiment = 'refund_2026_12';
