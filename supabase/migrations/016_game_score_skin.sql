-- =====================================================================
--  016: 공룡 게임 순위에 그 점수를 낼 때 쓴 동물을 함께 남김
--  이미 schema.sql 을 실행한 프로젝트에서 한 번 실행하세요. (여러 번 실행해도 안전)
--  지금 있는 점수는 그대로 두고, 어떤 동물이었는지 모르는 것으로 비워 둠
-- =====================================================================
alter table public.game_scores add column if not exists skin text;   -- 공룡은 'dino', 비어 있으면 모름

-- 점수 올리기 → 내 최고점. 지금 최고점보다 높을 때만 바뀜
create or replace function public.game_submit(p_score integer)
returns integer language plpgsql security definer set search_path = public as $$
begin
  if not public.is_member() then raise exception '승인된 성도만 순위에 올릴 수 있어요.'; end if;
  if p_score is null or p_score not between 1 and 99999 then raise exception '점수가 올바르지 않아요.'; end if;
  insert into public.game_scores as g (user_id, best) values (auth.uid(), p_score)
  on conflict (user_id) do update set best = excluded.best, achieved_at = now(), skin = null where g.best < excluded.best;
  return (select best from public.game_scores where user_id = auth.uid());
end $$;

-- 순위표: 50등까지 + 나. 같은 점수는 같은 등수 (승인된 성도만 볼 수 있음)
create or replace function public.game_ranks()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('rank', r.rank, 'name', r.name, 'best', r.best, 'skin', r.skin, 'mine', r.user_id = auth.uid(),
    'user_id', case when public.is_admin() then r.user_id end) order by r.rank, r.achieved_at), '[]'::jsonb)
  from (
    select s.*, p.name, rank() over (order by s.best desc) as rank
    from public.game_scores s join public.profiles p on p.id = s.user_id and p.status = 'active'
  ) r
  where public.is_member() and (r.rank <= 50 or r.user_id = auth.uid());
$$;

-- 한 판이 끝나면: 최고점과 그때 쓴 동물을 남기고 포인트를 쌓음. 예전 앱은 p_skin 없이 부름
drop function if exists public.game_finish(uuid, integer);
create or replace function public.game_finish(p_run uuid, p_score integer, p_skin text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_old integer; v_best integer; v_gain integer := 0; v_points integer; v_recent uuid[]; v_skins text[];
begin
  select s.best into v_old from public.game_scores s where s.user_id = auth.uid();
  v_best := public.game_submit(p_score);     -- 승인된 성도인지, 점수가 올바른지도 여기서 확인
  if p_run is null then raise exception '게임 기록이 올바르지 않아요.'; end if;
  insert into public.game_wallets (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select w.points, w.recent, w.skins into v_points, v_recent, v_skins from public.game_wallets w where w.user_id = auth.uid() for update;
  -- 최고점을 새로 낸 판이면 그때 쓴 동물도 남김 (공룡이거나 자기가 산 동물일 때만)
  if p_score > coalesce(v_old, 0) and (p_skin = 'dino' or p_skin = any (v_skins)) then
    update public.game_scores set skin = p_skin where user_id = auth.uid() and best = p_score;
  end if;
  if not (p_run = any (v_recent)) then
    v_gain := p_score / 100;
    update public.game_wallets w set points = w.points + v_gain, recent = (array_prepend(p_run, w.recent))[1:30], updated_at = now()
      where w.user_id = auth.uid() returning w.points into v_points;
  end if;
  return jsonb_build_object('best', v_best, 'gained', v_gain, 'points', v_points);
end $$;
revoke all on function public.game_finish(uuid, integer, text) from public, anon;
grant execute on function public.game_finish(uuid, integer, text) to authenticated;
