-- 챌린지 완주 횟수 (1.5.3, 2026-12-23) — 완주 1번 = 한 줄. 앱: shared.js jnyChalSync
--   앱은 ok:true 를 받으면 보낸 기록을 기기에서 지운다 → 하나라도 못 담았으면 반드시 ok:false.
--     다시 오면 이미 담은 것은 번호로 걸러지므로, 남은 자리만큼은 담아 두어 재시도가 언젠가 끝나게 한다.
--   형식이 틀린 항목은 다시 보내도 담을 수 없으므로 건너뛰고 성공으로 친다(오류를 내면 같은 묶음이 계속 막힘).
--   완주했다는 사실은 앱이 보낸 값을 믿는다. 이 횟수로 피크·보상을 주려면 서버 검증을 먼저 넣을 것.
begin;

create table if not exists public.journey_challenge_clears (
  user_id    uuid        not null references auth.users(id) on delete cascade,
  clear_id   uuid        not null,
  course     text        not null check (course in ('comping', 'soloing')),
  cleared_at timestamptz not null default now(),   -- 서버가 받은 시각(오프라인 완주는 나중에 올라온 때)
  primary key (user_id, clear_id)
);
alter table public.journey_challenge_clears enable row level security;
revoke all on public.journey_challenge_clears from public, anon, authenticated;
grant select on public.journey_challenge_clears to authenticated;
drop policy if exists journey_challenge_clears_select_own on public.journey_challenge_clears;
create policy journey_challenge_clears_select_own on public.journey_challenge_clears
  for select to authenticated using (user_id = auth.uid());

-- p_items: [{ "id": uuid, "course": "comping"|"soloing", "at": 기기 시각(안 씀) }] 최대 100(앱 JNY_CHAL_SEND_MAX 와 같은 값). 빈 목록 = 횟수만 조회
create or replace function public.sync_journey_challenge(p_items jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_it      jsonb;
  v_id      uuid;
  v_left    integer;
  v_refused boolean := false;
  v_comping integer;
  v_soloing integer;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'no_auth'); end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return jsonb_build_object('ok', false, 'reason', 'bad_items');
  end if;
  if jsonb_array_length(p_items) > 100 then
    return jsonb_build_object('ok', false, 'reason', 'too_many');
  end if;

  if jsonb_array_length(p_items) > 0 then
    select 100 - count(*) into v_left
      from public.journey_challenge_clears
      where user_id = v_uid and cleared_at > now() - interval '24 hours';

    for v_it in select value from jsonb_array_elements(p_items) loop
      if coalesce(v_it->>'course', '') not in ('comping', 'soloing')
         or coalesce(v_it->>'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        continue;
      end if;
      v_id := (v_it->>'id')::uuid;
      if v_left > 0 then
        insert into public.journey_challenge_clears (user_id, clear_id, course)
          values (v_uid, v_id, v_it->>'course')
          on conflict (user_id, clear_id) do nothing;
        if found then v_left := v_left - 1; end if;
      elsif not exists (select 1 from public.journey_challenge_clears where user_id = v_uid and clear_id = v_id) then
        v_refused := true;
      end if;
    end loop;
  end if;

  if v_refused then return jsonb_build_object('ok', false, 'reason', 'daily_limit'); end if;

  select count(*) filter (where course = 'comping'), count(*) filter (where course = 'soloing')
    into v_comping, v_soloing
    from public.journey_challenge_clears where user_id = v_uid;
  return jsonb_build_object('ok', true, 'counts', jsonb_build_object('comping', v_comping, 'soloing', v_soloing));
end;
$$;

revoke execute on function public.sync_journey_challenge(jsonb) from public, anon;
grant execute on function public.sync_journey_challenge(jsonb) to authenticated;

commit;
