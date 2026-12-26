-- =====================================================================
--  015: 콘티·악보 — 성도 모두 보기, 찬양팀도 만들기·수정 (삭제는 관리자만)
--  이미 schema.sql 을 실행한 프로젝트에서 한 번 실행하세요. (여러 번 실행해도 안전)
-- =====================================================================

-- 보기: 로그인한(승인된) 성도 모두
drop policy if exists "scores: team read" on public.scores;
drop policy if exists "scores: members read" on public.scores;
create policy "scores: members read" on public.scores for select using (public.is_member());
drop policy if exists "setlists: team read" on public.setlists;
drop policy if exists "setlists: members read" on public.setlists;
create policy "setlists: members read" on public.setlists for select using (public.is_member());
drop policy if exists "scores files: team read" on storage.objects;
drop policy if exists "scores files: members read" on storage.objects;
create policy "scores files: members read" on storage.objects for select using (bucket_id = 'scores' and public.is_member());

-- 만들기·수정: 찬양팀 + 관리자 (in_team 은 관리자도 포함). 삭제는 기존 "admin" 정책 그대로 관리자만
drop policy if exists "scores: team insert" on public.scores;
create policy "scores: team insert" on public.scores for insert with check (public.in_team('worship'));
drop policy if exists "scores: team update" on public.scores;
create policy "scores: team update" on public.scores for update using (public.in_team('worship')) with check (public.in_team('worship'));
drop policy if exists "setlists: team insert" on public.setlists;
create policy "setlists: team insert" on public.setlists for insert with check (public.in_team('worship'));
drop policy if exists "setlists: team update" on public.setlists;
create policy "setlists: team update" on public.setlists for update using (public.in_team('worship')) with check (public.in_team('worship'));
drop policy if exists "scores files: team insert" on storage.objects;
create policy "scores files: team insert" on storage.objects for insert with check (bucket_id = 'scores' and public.in_team('worship'));
