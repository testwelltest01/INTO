-- =====================================================================
--  012: 기도나무 + 성경책장 (이미 운영 중인 DB에 1회 실행)
--   prayer_checks  : 누가 어느 기도제목을 위해 기도했는지 (한 사람이 기도제목마다 한 번)
--   prayer_answers : 응답된 기도제목 (누가 언제 표시했는지)
--   bible_reads    : 사람마다 성경 각 권에서 읽은 장
-- =====================================================================
create table if not exists public.prayer_checks (
  prayer_id   bigint not null references public.prayers (id) on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (prayer_id, user_id)
);
create index if not exists prayer_checks_user_idx on public.prayer_checks (user_id);
alter table public.prayer_checks enable row level security;
revoke all on public.prayer_checks from anon, authenticated;
grant select, delete on public.prayer_checks to authenticated;
grant insert (prayer_id, user_id) on public.prayer_checks to authenticated;
drop policy if exists "prayer checks: members read" on public.prayer_checks;
create policy "prayer checks: members read" on public.prayer_checks for select using (public.is_member());
drop policy if exists "prayer checks: own insert" on public.prayer_checks;
create policy "prayer checks: own insert" on public.prayer_checks for insert with check (user_id = auth.uid() and public.is_member());
drop policy if exists "prayer checks: own delete" on public.prayer_checks;
create policy "prayer checks: own delete" on public.prayer_checks for delete using (user_id = auth.uid() and public.is_member());

create table if not exists public.prayer_answers (
  prayer_id   bigint primary key references public.prayers (id) on delete cascade,
  user_id     uuid default auth.uid() references public.profiles (id) on delete set null,  -- 표시한 사람
  created_at  timestamptz not null default now()
);
create index if not exists prayer_answers_user_idx on public.prayer_answers (user_id);
alter table public.prayer_answers enable row level security;
revoke all on public.prayer_answers from anon, authenticated;
grant select, delete on public.prayer_answers to authenticated;
grant insert (prayer_id, user_id) on public.prayer_answers to authenticated;
drop policy if exists "prayer answers: members read" on public.prayer_answers;
create policy "prayer answers: members read" on public.prayer_answers for select using (public.is_member());
drop policy if exists "prayer answers: members insert" on public.prayer_answers;
create policy "prayer answers: members insert" on public.prayer_answers for insert with check (user_id = auth.uid() and public.is_member());
-- 응답 표시를 되돌리는 것은 표시한 사람, 기도제목의 주인, 적은 사람, 관리자만
drop policy if exists "prayer answers: undo" on public.prayer_answers;
create policy "prayer answers: undo" on public.prayer_answers for delete using (
  public.is_admin() or (public.is_member() and (user_id = auth.uid()
    or exists (select 1 from public.prayers p where p.id = prayer_id and (p.user_id = auth.uid() or p.created_by = auth.uid())))));

-- 기도·응답 표시 모음. p_weeks 가 없으면 지금까지의 모든 기도제목 (표시가 하나라도 있는 것만 돌려줌)
create or replace function public.prayer_marks(p_weeks date[] default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'names', c.names, 'me', c.me, 'answered_at', a.created_at,
    'answered_name', case when a.prayer_id is not null then public.profile_name(a.user_id) end,
    'can_undo', a.prayer_id is not null and (public.is_admin() or auth.uid() in (a.user_id, p.user_id, p.created_by)) is true)), '[]'::jsonb)
  from public.prayers p
  left join public.prayer_answers a on a.prayer_id = p.id
  cross join lateral (
    select coalesce(jsonb_agg(m.name order by k.created_at), '[]'::jsonb) as names, coalesce(bool_or(k.user_id = auth.uid()), false) as me
    from public.prayer_checks k join public.profiles m on m.id = k.user_id and m.status = 'active' where k.prayer_id = p.id
  ) c
  where public.is_member() and (p_weeks is null or p.week_of = any (p_weeks)) and (a.prayer_id is not null or c.names <> '[]'::jsonb);
$$;

-- ---------------------------------------------------------------------
-- 성경책장
-- ---------------------------------------------------------------------
-- 각 권의 장 수 (1 창세기 … 66 요한계시록)
create or replace function public.bible_len(p_book integer)
returns integer language sql immutable set search_path = public as $$
  select (array[50,40,27,36,34,24,21,4,31,24,22,25,29,36,10,13,10,42,150,31,12,8,66,52,5,48,12,14,3,9,1,4,7,3,3,3,2,14,4,
    28,16,24,21,28,16,16,13,6,6,4,4,5,3,6,4,3,1,13,5,5,3,5,1,1,1,22])[p_book];
$$;

create table if not exists public.bible_reads (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  book        smallint not null check (book between 1 and 66),
  chapters    smallint[] not null,                               -- 읽은 장
  updated_at  timestamptz not null default now(),
  primary key (user_id, book)
);
alter table public.bible_reads enable row level security;
revoke all on public.bible_reads from anon, authenticated;
grant select, delete on public.bible_reads to authenticated;      -- 표시하는 것은 아래 함수로만
drop policy if exists "bible reads: own read" on public.bible_reads;
create policy "bible reads: own read" on public.bible_reads for select using (user_id = auth.uid());
drop policy if exists "bible reads: own delete" on public.bible_reads;
create policy "bible reads: own delete" on public.bible_reads for delete using (user_id = auth.uid());

-- 내가 읽은 장 더하기·빼기 → 그 권에서 읽은 장 전체. 바뀐 장만 보내므로 두 기기에서 함께 표시해도 서로 지우지 않음
create or replace function public.bible_mark(p_book integer, p_add integer[], p_remove integer[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  len integer := public.bible_len(p_book);
  res smallint[];
begin
  if not public.is_member() then raise exception '승인된 성도만 표시할 수 있어요.'; end if;
  if len is null or exists (select 1 from unnest(p_add) c where c is null or c not between 1 and len) then raise exception '없는 장이에요.'; end if;
  insert into public.bible_reads (user_id, book, chapters) values (auth.uid(), p_book, '{}') on conflict (user_id, book) do nothing;
  select chapters into res from public.bible_reads where user_id = auth.uid() and book = p_book for update;
  res := array(select distinct c from unnest(res || coalesce(p_add, '{}')::smallint[]) c where c <> all (coalesce(p_remove, '{}')) order by c);
  if cardinality(res) = 0 then delete from public.bible_reads where user_id = auth.uid() and book = p_book;
  else update public.bible_reads set chapters = res, updated_at = now() where user_id = auth.uid() and book = p_book; end if;
  return to_jsonb(res);
end $$;

-- 책장: together 는 모두가 읽은 장을 합친 수, mine 은 내가 읽은 장, people 은 사람마다 권별로 읽은 장 수
create or replace function public.bible_shelf()
returns jsonb language sql stable security definer set search_path = public as $$
  with r as (
    select b.user_id, b.book, b.chapters, p.name from public.bible_reads b
    join public.profiles p on p.id = b.user_id and p.status = 'active' where public.is_member()
  )
  select jsonb_build_object(
    'together', (select coalesce(jsonb_object_agg(t.book, t.n), '{}'::jsonb) from (select r.book, count(distinct c) as n from r, unnest(r.chapters) c group by r.book) t),
    'mine', (select coalesce(jsonb_object_agg(r.book, to_jsonb(r.chapters)), '{}'::jsonb) from r where r.user_id = auth.uid()),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'mine', t.user_id = auth.uid(), 'total', t.total, 'books', t.books) order by t.total desc, t.name), '[]'::jsonb)
      from (select r.user_id, r.name, sum(cardinality(r.chapters)) as total, jsonb_object_agg(r.book, cardinality(r.chapters)) as books from r group by r.user_id, r.name) t));
$$;

revoke all on function public.prayer_marks(date[]) from public, anon;
revoke all on function public.bible_mark(integer, integer[], integer[]) from public, anon;
revoke all on function public.bible_shelf() from public, anon;
revoke all on function public.bible_len(integer) from public, anon, authenticated;
grant execute on function public.prayer_marks(date[]) to authenticated;
grant execute on function public.bible_mark(integer, integer[], integer[]) to authenticated;
grant execute on function public.bible_shelf() to authenticated;
