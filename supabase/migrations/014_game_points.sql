-- =====================================================================
--  014: 공룡 게임 포인트와 동물 스킨
--  이미 schema.sql 을 실행한 프로젝트에서 한 번 실행하세요. (여러 번 실행해도 안전)
-- =====================================================================

-- 사람마다 포인트(100점에 1포인트), 산 동물, 지금 쓰는 동물(비어 있으면 공룡). 바꾸는 것은 아래 함수로만
create table if not exists public.game_wallets (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  points      integer not null default 0 check (points >= 0),
  skins       text[] not null default '{}',
  skin        text,
  recent      uuid[] not null default '{}',   -- 최근에 받은 판. 인터넷이 끊겨 다시 보내도 포인트가 두 번 쌓이지 않게
  updated_at  timestamptz not null default now()
);
alter table public.game_wallets enable row level security;
revoke all on public.game_wallets from anon, authenticated;
grant select, delete on public.game_wallets to authenticated;
drop policy if exists "game wallets: own read" on public.game_wallets;
create policy "game wallets: own read" on public.game_wallets for select using (user_id = auth.uid());
drop policy if exists "game wallets: own delete" on public.game_wallets;
create policy "game wallets: own delete" on public.game_wallets for delete using (user_id = auth.uid());

-- 동물 값 (js/animals.js 와 같게). 없는 동물이면 null
create or replace function public.game_skin_price(p_skin text)
returns integer language sql immutable set search_path = public as $$
  select case p_skin when 'chick' then 10 when 'rabbit' then 15 when 'cat' then 20 when 'dog' then 25 when 'penguin' then 30
    when 'sheep' then 40 when 'fox' then 50 when 'panda' then 60 when 'lion' then 80 when 'unicorn' then 120 end;
$$;

create or replace function public.game_wallet()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('points', w.points, 'skins', to_jsonb(w.skins), 'skin', w.skin)
    from public.game_wallets w where w.user_id = auth.uid() and public.is_member()), '{"points": 0, "skins": [], "skin": null}'::jsonb);
$$;

-- 한 판이 끝나면: 최고점을 올리고 포인트를 쌓음. 같은 판(p_run)을 다시 보내면 포인트는 그대로
create or replace function public.game_finish(p_run uuid, p_score integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_best integer; v_gain integer := 0; v_points integer; v_recent uuid[];
begin
  v_best := public.game_submit(p_score);     -- 승인된 성도인지, 점수가 올바른지도 여기서 확인
  if p_run is null then raise exception '게임 기록이 올바르지 않아요.'; end if;
  insert into public.game_wallets (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select w.points, w.recent into v_points, v_recent from public.game_wallets w where w.user_id = auth.uid() for update;
  if not (p_run = any (v_recent)) then
    v_gain := p_score / 100;
    update public.game_wallets w set points = w.points + v_gain, recent = (array_prepend(p_run, w.recent))[1:30], updated_at = now()
      where w.user_id = auth.uid() returning w.points into v_points;
  end if;
  return jsonb_build_object('best', v_best, 'gained', v_gain, 'points', v_points);
end $$;

-- 동물 고르기. p_buy 가 true 면 아직 없는 동물을 포인트로 사서 바로 씀. 'dino' 는 처음부터 있는 공룡
create or replace function public.game_skin(p_skin text, p_buy boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_price integer := public.game_skin_price(p_skin); w public.game_wallets;
begin
  if not public.is_member() then raise exception '승인된 성도만 이용할 수 있어요.'; end if;
  if p_skin is distinct from 'dino' and v_price is null then raise exception '없는 동물이에요.'; end if;
  insert into public.game_wallets (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select * into w from public.game_wallets where user_id = auth.uid() for update;
  if p_skin <> 'dino' and not (p_skin = any (w.skins)) then
    if not coalesce(p_buy, false) then raise exception '아직 사지 않은 동물이에요.'; end if;
    if w.points < v_price then raise exception '포인트가 모자라요.'; end if;
    update public.game_wallets set points = points - v_price, skins = array_append(skins, p_skin) where user_id = auth.uid();
  end if;
  update public.game_wallets set skin = nullif(p_skin, 'dino'), updated_at = now() where user_id = auth.uid();
  return public.game_wallet();
end $$;
revoke all on function public.game_wallet() from public, anon;
revoke all on function public.game_finish(uuid, integer) from public, anon;
revoke all on function public.game_skin(text, boolean) from public, anon;
grant execute on function public.game_wallet() to authenticated;
grant execute on function public.game_finish(uuid, integer) to authenticated;
grant execute on function public.game_skin(text, boolean) to authenticated;
