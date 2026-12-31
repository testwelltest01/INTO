-- =====================================================================
--  019: 설교 퀴즈 (나눔지마다 하나)
--  이미 schema.sql 을 실행한 프로젝트에서 한 번 실행하세요. (여러 번 실행해도 안전)
--   - 정답과 해설은 답을 낸 성도에게만 보임. 나눔지 표는 방문자도 읽을 수 있어서 퀴즈는 따로 둠
--   - 한 사람이 한 번만 낼 수 있고, 맞힌 문제마다 게임 포인트 1점
--   - 누가 풀었고 몇 점인지는 본인만 봄. 다른 성도와 관리자에게는 사람 수와 문제별 맞힌 수만 보임
-- =====================================================================
create table if not exists public.quizzes (
  question_id  bigint primary key references public.weekly_questions (id) on delete cascade,
  items        jsonb not null,                                   -- [{type: 'choice'|'ox', q, options: [], answer: 몇 번째 보기인지(0부터), note: 해설}]
  updated_at   timestamptz not null default now()
);
create table if not exists public.quiz_results (                 -- 고른 답만 저장. 점수는 그때그때 계산 (정답을 고치면 점수도 바뀜)
  question_id  bigint not null references public.quizzes (question_id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  picks        integer[] not null,
  created_at   timestamptz not null default now(),
  primary key (question_id, user_id)
);
create index if not exists quiz_results_user on public.quiz_results (user_id);

-- 쓰는 것은 모두 아래 함수로만. 자기 결과를 지울 수 있으면 다시 풀어 포인트를 또 받을 수 있어서 지우기도 막아 둠 (탈퇴하면 DB 가 지움)
alter table public.quizzes enable row level security;
alter table public.quiz_results enable row level security;
revoke all on public.quizzes, public.quiz_results from anon, authenticated;
grant select on public.quizzes, public.quiz_results to authenticated;
drop policy if exists "quizzes: admin read" on public.quizzes;
create policy "quizzes: admin read" on public.quizzes for select using (public.is_admin());
drop policy if exists "quiz results: own read" on public.quiz_results;
create policy "quiz results: own read" on public.quiz_results for select using (user_id = auth.uid() and public.is_member());

create or replace function private.quiz_score(p_items jsonb, p_picks integer[])
returns integer language sql immutable set search_path = public as $$
  select count(*)::integer from jsonb_array_elements(p_items) with ordinality e(v, i) where (e.v->>'answer')::integer = p_picks[e.i::integer];
$$;

-- 관리자가 보낸 문제를 살펴보고 필요한 것만 남김
create or replace function private.quiz_clean(p_items jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  x jsonb; o jsonb; v jsonb := '[]'; n integer := 0; q text; h text; a integer;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 10 then raise exception '문제는 1개부터 10개까지 쓸 수 있어요.'; end if;
  for x in select e from jsonb_array_elements(p_items) e loop
    n := n + 1; q := btrim(coalesce(x->>'q', ''), E' \t\r\n'); h := btrim(coalesce(x->>'note', ''), E' \t\r\n');
    if q = '' then raise exception '%번 문제를 적어 주세요.', n; end if;
    if char_length(q) > 300 or char_length(h) > 1000 then raise exception '%번 문제나 해설이 너무 길어요.', n; end if;
    if x->>'type' = 'ox' then o := '["O", "X"]';
    else
      select coalesce(jsonb_agg(btrim(t, E' \t\r\n') order by i), '[]') into o from jsonb_array_elements_text(case when jsonb_typeof(x->'options') = 'array' then x->'options' else '[]' end) with ordinality e(t, i);
      if jsonb_array_length(o) not between 2 and 5 then raise exception '%번 문제의 보기는 2개부터 5개까지 쓸 수 있어요.', n; end if;
      if exists (select 1 from jsonb_array_elements_text(o) t where t is null or t = '' or char_length(t) > 200) then raise exception '%번 문제의 보기를 확인해 주세요.', n; end if;
    end if;
    a := case when x->>'answer' ~ '^[0-4]$' then (x->>'answer')::integer end;
    if a is null or a >= jsonb_array_length(o) then raise exception '%번 문제의 정답을 골라 주세요.', n; end if;
    v := v || jsonb_build_array(jsonb_build_object('type', case when x->>'type' = 'ox' then 'ox' else 'choice' end, 'q', q, 'options', o, 'answer', a, 'note', h));
  end loop;
  return v;
end $$;

-- 나눔지의 퀴즈. 성도가 아니면 문제 수만, 아직 안 풀었으면 정답과 해설을 뺀 문제만 줌. 퀴즈가 없거나 공개 전이면 null (관리자는 미리 볼 수 있음)
create or replace function public.quiz_get(p_question_id bigint)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.is_member() then jsonb_build_object('count', jsonb_array_length(q.items))
    else jsonb_build_object('count', jsonb_array_length(q.items), 'open', s.open, 'done', r.picks is not null,
      'people', (select count(*) from public.quiz_results x join public.profiles p on p.id = x.user_id and p.status = 'active' where x.question_id = q.question_id),
      'picks', to_jsonb(r.picks), 'score', case when r.picks is not null then private.quiz_score(q.items, r.picks) end,
      'items', (select jsonb_agg(case when r.picks is null then e.v - 'answer' - 'note' else e.v end order by e.i) from jsonb_array_elements(q.items) with ordinality e(v, i))) end
  from public.quizzes q join public.weekly_questions w on w.id = q.question_id
    cross join lateral (select public.sheet_released(w.published, w.publish_at, w.week_of) as open) s
    left join public.quiz_results r on r.question_id = q.question_id and r.user_id = auth.uid()
  where q.question_id = p_question_id and (s.open or public.is_admin());
$$;

-- 답 내기: 처음 낸 것만 저장하고 맞힌 수만큼 포인트를 줌. 인터넷이 끊겨 다시 보내도 처음 결과 그대로
create or replace function public.quiz_submit(p_question_id bigint, p_picks integer[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_items jsonb; v_n integer; v_gain integer := 0;
begin
  if not public.is_member() then raise exception '승인된 성도만 풀 수 있어요.'; end if;
  select q.items into v_items from public.quizzes q join public.weekly_questions w on w.id = q.question_id
    where q.question_id = p_question_id and public.sheet_released(w.published, w.publish_at, w.week_of) for share of q;
  if v_items is null then raise exception '지금은 풀 수 없는 퀴즈예요.'; end if;
  v_n := jsonb_array_length(v_items);
  if coalesce(array_length(p_picks, 1), 0) <> v_n or exists (select 1 from generate_series(1, v_n) i where p_picks[i] is null) then raise exception '모든 문제에 답해 주세요.'; end if;
  if exists (select 1 from generate_series(1, v_n) i where p_picks[i] < 0 or p_picks[i] >= jsonb_array_length(v_items->(i - 1)->'options')) then raise exception '답을 다시 골라 주세요.'; end if;
  insert into public.quiz_results (question_id, user_id, picks) values (p_question_id, auth.uid(), p_picks) on conflict do nothing;
  if found then
    v_gain := private.quiz_score(v_items, p_picks);
    if v_gain > 0 then
      insert into public.game_wallets as w (user_id, points) values (auth.uid(), v_gain) on conflict (user_id) do update set points = w.points + excluded.points, updated_at = now();
    end if;
  end if;
  return public.quiz_get(p_question_id) || jsonb_build_object('gained', v_gain);
end $$;

-- 관리자: 퀴즈 저장. 빈 목록이면 퀴즈를 뺌. 이미 푼 사람이 있으면 문제 수와 보기 수는 그대로여야 함
create or replace function public.quiz_save(p_question_id bigint, p_items jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb; v_new jsonb; v_solved boolean;
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요.'; end if;
  select q.items into v_old from public.quizzes q where q.question_id = p_question_id for update;
  v_solved := exists (select 1 from public.quiz_results r where r.question_id = p_question_id);
  if p_items is null or p_items = '[]' then
    if v_solved then raise exception '이미 푼 사람이 있어서 퀴즈를 뺄 수 없어요.'; end if;
    delete from public.quizzes where question_id = p_question_id; return;
  end if;
  v_new := private.quiz_clean(p_items);
  if v_solved and (select jsonb_agg(jsonb_build_array(e.v->'type', jsonb_array_length(e.v->'options')) order by e.i) from jsonb_array_elements(v_old) with ordinality e(v, i))
      is distinct from (select jsonb_agg(jsonb_build_array(e.v->'type', jsonb_array_length(e.v->'options')) order by e.i) from jsonb_array_elements(v_new) with ordinality e(v, i))
    then raise exception '이미 푼 사람이 있어서 문제 수와 보기 수는 바꿀 수 없어요.'; end if;
  insert into public.quizzes (question_id, items) values (p_question_id, v_new) on conflict (question_id) do update set items = excluded.items, updated_at = now();
end $$;

-- 관리자: 푼 사람 수와 문제별 맞힌 사람 수 (누가 몇 점인지는 알려 주지 않음)
create or replace function public.quiz_stats(p_question_id bigint)
returns jsonb language sql stable security definer set search_path = public as $$
  with r as (select x.picks from public.quiz_results x join public.profiles p on p.id = x.user_id and p.status = 'active' where x.question_id = p_question_id and public.is_admin())
  select jsonb_build_object('people', (select count(*) from r), 'solved', public.is_admin() and exists (select 1 from public.quiz_results x where x.question_id = p_question_id),
    'right', (select coalesce(jsonb_agg((select count(*) from r where r.picks[e.i::integer] = (e.v->>'answer')::integer) order by e.i), '[]')
      from public.quizzes q, jsonb_array_elements(q.items) with ordinality e(v, i) where q.question_id = p_question_id and public.is_admin()));
$$;

-- 본인이 탈퇴하는 순간 퀴즈 기록과 게임 포인트를 함께 지움. 성도가 직접 부를 수 있으면 정답을 본 뒤 지우고 다시 풀 수 있어서 트리거로만 둠
create or replace function private.quiz_on_withdraw()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.id = auth.uid() then
    delete from public.quiz_results where user_id = new.id;
    delete from public.game_wallets where user_id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists profiles_quiz_withdraw on public.profiles;
create trigger profiles_quiz_withdraw after update of status on public.profiles
  for each row when (new.status = 'withdrawn' and old.status is distinct from new.status) execute function private.quiz_on_withdraw();

revoke all on function private.quiz_score(jsonb, integer[]) from public, anon, authenticated;
revoke all on function private.quiz_clean(jsonb) from public, anon, authenticated;
revoke all on function public.quiz_get(bigint) from public;
revoke all on function public.quiz_submit(bigint, integer[]) from public, anon;
revoke all on function public.quiz_save(bigint, jsonb) from public, anon;
revoke all on function public.quiz_stats(bigint) from public, anon;
revoke all on function private.quiz_on_withdraw() from public, anon, authenticated;
grant execute on function public.quiz_get(bigint) to anon, authenticated;   -- 방문자에게는 문제 수만
grant execute on function public.quiz_submit(bigint, integer[]) to authenticated;
grant execute on function public.quiz_save(bigint, jsonb) to authenticated;
grant execute on function public.quiz_stats(bigint) to authenticated;
