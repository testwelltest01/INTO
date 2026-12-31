-- =====================================================================
--  018: 매일 루틴 (성경 읽기 · 기도 · 큐티 체크, 큐티 나눔)
--  이미 schema.sql 을 실행한 프로젝트에서 한 번 실행하세요. (여러 번 실행해도 안전)
--   - 누가 무엇을 체크했는지는 본인만 봄. 다른 성도에게는 함께한 사람 수만 보임
--   - 큐티 글은 쓴 사람만 보고, '성도와 함께 나누기'를 켠 글만 성도에게 보임 (관리자도 나눈 글만)
-- =====================================================================
create table if not exists public.routine_checks (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  day         date not null,
  kind        text not null check (kind in ('bible', 'pray', 'qt')),
  created_at  timestamptz not null default now(),
  primary key (user_id, day, kind)
);
create index if not exists routine_checks_day on public.routine_checks (day, kind);

create table if not exists public.qt_notes (                      -- 하루에 한 글
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  day         date not null,
  passage     text not null default '' check (char_length(passage) <= 100),
  body        text not null check (char_length(body) between 1 and 2000),
  shared_at   timestamptz,                                       -- 성도와 나눈 때. 비어 있으면 나만 보기
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, day)
);
create index if not exists qt_notes_shared on public.qt_notes (shared_at desc) where shared_at is not null;

create table if not exists public.qt_amens (
  note_id     bigint not null references public.qt_notes (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (note_id, user_id)
);

-- 직접 읽고 지우는 것은 자기 것만. 적는 것과 다른 사람의 것을 보는 일은 아래 함수로만
alter table public.routine_checks enable row level security;
alter table public.qt_notes enable row level security;
alter table public.qt_amens enable row level security;
revoke all on public.routine_checks, public.qt_notes, public.qt_amens from anon, authenticated;
grant select, delete on public.routine_checks, public.qt_notes, public.qt_amens to authenticated;
do $$
declare t text;
begin
  foreach t in array array['routine_checks', 'qt_notes', 'qt_amens'] loop
    execute format('drop policy if exists "routine: own read" on public.%I', t);
    execute format('create policy "routine: own read" on public.%I for select using (user_id = auth.uid() and public.is_member())', t);
    execute format('drop policy if exists "routine: own delete" on public.%I', t);
    execute format('create policy "routine: own delete" on public.%I for delete using (user_id = auth.uid() and public.is_member())', t);
  end loop;
end $$;

-- 날짜는 휴대폰의 오늘을 씀. 체크와 새 글은 지난 7일 안에서만 (해외에 있으면 하루 차이가 날 수 있어 하루씩 넉넉히)
create or replace function private.routine_day(p_day date)
returns boolean language sql stable set search_path = public as $$
  select coalesce(p_day between (now() at time zone 'Asia/Seoul')::date - 7 and (now() at time zone 'Asia/Seoul')::date + 1, false);
$$;

-- 최근 7일: mine 은 내가 체크한 것, counts 는 함께한 사람 수(지난 7일보다 오래된 날은 물어도 알려 주지 않음). streak 은 하나라도 체크한 날이 이어진 수(오늘 아직이면 어제까지), days 는 모두 며칠인지
create or replace function public.routine_home(p_day date)
returns jsonb language sql stable security definer set search_path = public as $$
  with mine as (
    select r.day, r.kind from public.routine_checks r where r.user_id = auth.uid() and r.day <= p_day and public.is_member()
  ), d as (select distinct day from mine),
  g as (select day, day + (row_number() over (order by day desc))::integer as run from d)
  select jsonb_build_object(
    'mine', (select coalesce(jsonb_object_agg(x.day, x.kinds), '{}'::jsonb) from (select day, jsonb_agg(kind) as kinds from mine where day > p_day - 7 group by day) x),
    'counts', (select coalesce(jsonb_object_agg(x.day, x.n), '{}'::jsonb) from (
      select c.day, jsonb_object_agg(c.kind, c.n) as n from (
        select r.day, r.kind, count(*) as n from public.routine_checks r join public.profiles p on p.id = r.user_id and p.status = 'active'
        where r.day > p_day - 7 and r.day <= p_day and private.routine_day(r.day) and public.is_member() group by r.day, r.kind) c
      group by c.day) x),
    'streak', case when (select max(day) from d) >= p_day - 1 then (select count(*) from g where run = (select max(run) from g)) else 0 end,
    'days', (select count(*) from d));
$$;

-- 체크하기·지우기 → 새로 바뀌었는지
create or replace function public.routine_check(p_day date, p_kind text, p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_member() then raise exception '승인된 성도만 체크할 수 있어요.'; end if;
  if not private.routine_day(p_day) then raise exception '지난 7일 안의 날만 체크할 수 있어요.'; end if;
  if p_on then insert into public.routine_checks (user_id, day, kind) values (auth.uid(), p_day, p_kind) on conflict do nothing;
  else delete from public.routine_checks where user_id = auth.uid() and day = p_day and kind = p_kind; end if;
  return found;
end $$;

-- 큐티 저장: 그날 글이 있으면 고침. 저장하면 그날 큐티에도 체크됨
create or replace function public.qt_save(p_day date, p_passage text, p_body text, p_shared boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v public.qt_notes; v_ok boolean := private.routine_day(p_day);
begin
  if not public.is_member() then raise exception '승인된 성도만 쓸 수 있어요.'; end if;
  if btrim(coalesce(p_body, ''), E' \t\r\n') = '' then raise exception '묵상을 적어 주세요.'; end if;
  if char_length(p_body) > 2000 or char_length(coalesce(p_passage, '')) > 100 then raise exception '글이 너무 길어요.'; end if;
  if not v_ok and not exists (select 1 from public.qt_notes where user_id = auth.uid() and day = p_day) then raise exception '지난 7일 안의 큐티만 새로 쓸 수 있어요.'; end if;
  insert into public.qt_notes as n (user_id, day, passage, body, shared_at) values (auth.uid(), p_day, btrim(coalesce(p_passage, '')), p_body, case when p_shared then now() end)
  on conflict (user_id, day) do update set passage = excluded.passage, body = excluded.body, shared_at = case when p_shared then coalesce(n.shared_at, now()) end, updated_at = now()
  returning * into v;
  if v_ok then insert into public.routine_checks (user_id, day, kind) values (auth.uid(), p_day, 'qt') on conflict do nothing; end if;
  return to_jsonb(v) - 'user_id';
end $$;

-- 성도가 함께 나눈 큐티 (최근 것부터 20개씩). 내보냈거나 탈퇴한 사람의 글은 빠짐
create or replace function public.qt_feed(p_before timestamptz default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.shared_at desc), '[]'::jsonb) from (
    select n.id, p.name, n.user_id = auth.uid() as mine, n.day, n.passage, n.body, n.shared_at,
      (select count(*) from public.qt_amens a join public.profiles q on q.id = a.user_id and q.status = 'active' where a.note_id = n.id) as amens,
      exists (select 1 from public.qt_amens a where a.note_id = n.id and a.user_id = auth.uid()) as amen
    from public.qt_notes n join public.profiles p on p.id = n.user_id and p.status = 'active'
    where public.is_member() and n.shared_at is not null and (p_before is null or n.shared_at < p_before)
    order by n.shared_at desc limit 20) t;
$$;

create or replace function public.qt_amen(p_id bigint, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_member() then raise exception '승인된 성도만 누를 수 있어요.'; end if;
  if not exists (select 1 from public.qt_notes n join public.profiles p on p.id = n.user_id and p.status = 'active' where n.id = p_id and n.shared_at is not null) then raise exception '지금은 볼 수 없는 글이에요.'; end if;
  if p_on then insert into public.qt_amens (note_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
  else delete from public.qt_amens where note_id = p_id and user_id = auth.uid(); end if;
end $$;

-- 관리자: 나눈 글 내리기. 글은 지우지 않고 쓴 사람만 보게 됨
create or replace function public.qt_unshare(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요.'; end if;
  update public.qt_notes set shared_at = null where id = p_id;
end $$;

revoke all on function private.routine_day(date) from public, anon, authenticated;
revoke all on function public.routine_home(date) from public, anon;
revoke all on function public.routine_check(date, text, boolean) from public, anon;
revoke all on function public.qt_save(date, text, text, boolean) from public, anon;
revoke all on function public.qt_feed(timestamptz) from public, anon;
revoke all on function public.qt_amen(bigint, boolean) from public, anon;
revoke all on function public.qt_unshare(bigint) from public, anon;
grant execute on function public.routine_home(date) to authenticated;
grant execute on function public.routine_check(date, text, boolean) to authenticated;
grant execute on function public.qt_save(date, text, text, boolean) to authenticated;
grant execute on function public.qt_feed(timestamptz) to authenticated;
grant execute on function public.qt_amen(bigint, boolean) to authenticated;
grant execute on function public.qt_unshare(bigint) to authenticated;

-- 내보낸 사람이 남긴 글(017)에 나눈 큐티도 함께 보임
create or replace function public.member_removed_posts(p_user uuid)
returns table (kind text, body text, created_at timestamptz) language sql stable security definer set search_path = public as $$
  select * from (
    select '나눔'::text, a.body, a.created_at from public.answers a where a.user_id = p_user
    union all select '질문', q.title || E'\n' || q.body, q.created_at from public.qna q where q.user_id = p_user
    union all select '기도제목', r.body, r.created_at from public.prayers r where r.user_id = p_user or r.created_by = p_user
    union all select '일정', e.title || coalesce(E'\n' || e.memo, ''), e.created_at from public.events e where e.created_by = p_user
    union all select '큐티', n.passage || E'\n' || n.body, n.created_at from public.qt_notes n where n.user_id = p_user and n.shared_at is not null
  ) t (kind, body, created_at)
  where public.is_admin() and private.is_removed(p_user) order by t.created_at desc;
$$;
