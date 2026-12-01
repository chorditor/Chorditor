-- 환급 75:25 끄기(되돌리기) — 지금까지의 값(2×2 실험 배정 → 기본값)으로 돌아간다. 배정 기록은 남는다
update public.experiment_config set active = false, updated_at = now() where experiment = 'refund_2026_12';
select experiment, active, updated_at from public.experiment_config where experiment = 'refund_2026_12';
