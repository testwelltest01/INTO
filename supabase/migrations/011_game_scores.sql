-- =====================================================================
--  011: 공룡 점프 게임 순위 (이미 운영 중인 DB에 1회 실행)
--   game_scores: 한 사람에 한 줄, 개인 최고점만. 점수는 game_submit 으로만 올라가고 낮은 점수는 무시됨
-- =====================================================================
create table if not exists public.game_scores (
  user_id      uuid primary key references public.profiles (id) on delete cascade,
  best         integer not null check (best between 1 and 99999),
  achieved_at  timestamptz not null default now()               -- 그 점수를 낸 때
);
alter table public.game_scores enable row level security;
revoke all on public.game_scores from anon, authenticated;
grant select, delete on public.game_scores to authenticated;    -- 넣고 고치는 것은 아래 함수로만
drop policy if exists "game scores: own or admin read" on public.game_scores;
create policy "game scores: own or admin read" on public.game_scores for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "game scores: own or admin delete" on public.game_scores;
create policy "game scores: own or admin delete" on public.game_scores for delete using (user_id = auth.uid() or public.is_admin());

-- 점수 올리기 → 내 최고점. 지금 최고점보다 높을 때만 바뀜
create or replace function public.game_submit(p_score integer)
returns integer language plpgsql security definer set search_path = public as $$
begin
  if not public.is_member() then raise exception '승인된 성도만 순위에 올릴 수 있어요.'; end if;
  if p_score is null or p_score not between 1 and 99999 then raise exception '점수가 올바르지 않아요.'; end if;
  insert into public.game_scores as g (user_id, best) values (auth.uid(), p_score)
  on conflict (user_id) do update set best = excluded.best, achieved_at = now() where g.best < excluded.best;
  return (select best from public.game_scores where user_id = auth.uid());
end $$;

-- 순위표: 50등까지 + 나. 같은 점수는 같은 등수 (승인된 성도만 볼 수 있음)
create or replace function public.game_ranks()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('rank', r.rank, 'name', r.name, 'best', r.best, 'mine', r.user_id = auth.uid(),
    'user_id', case when public.is_admin() then r.user_id end) order by r.rank, r.achieved_at), '[]'::jsonb)
  from (
    select s.*, p.name, rank() over (order by s.best desc) as rank
    from public.game_scores s join public.profiles p on p.id = s.user_id and p.status = 'active'
  ) r
  where public.is_member() and (r.rank <= 50 or r.user_id = auth.uid());
$$;
revoke all on function public.game_submit(integer) from public, anon;
revoke all on function public.game_ranks() from public, anon;
grant execute on function public.game_submit(integer) to authenticated;
grant execute on function public.game_ranks() to authenticated;
