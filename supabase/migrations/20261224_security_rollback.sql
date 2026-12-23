-- Quizmo Stage 2 Security — Rollback Script
-- Restores v1 RLS policies and table grants without dropping owner_id/host_id/user_id columns
-- so no ownership data is lost.

grant select, insert, update, delete on public.quizzes to anon, authenticated;
grant select, insert, update, delete on public.questions to anon, authenticated;
grant select, insert, update, delete on public.rooms to anon, authenticated;
grant select, insert, update, delete on public.players to anon, authenticated;
grant select, insert, update, delete on public.answers to anon, authenticated;
grant select, insert on public.ai_generation_logs to anon, authenticated;

-- Quizzes
drop policy if exists "quizzes_select_own_or_demo" on public.quizzes;
drop policy if exists "quizzes_insert_own" on public.quizzes;
drop policy if exists "quizzes_update_own" on public.quizzes;
drop policy if exists "quizzes_delete_own" on public.quizzes;

create policy "quizzes_select_public" on public.quizzes for select to anon, authenticated using (true);
create policy "quizzes_insert_public" on public.quizzes for insert to anon, authenticated with check (is_demo = false);
create policy "quizzes_update_public" on public.quizzes for update to anon, authenticated using (is_demo = false) with check (is_demo = false);
create policy "quizzes_delete_public" on public.quizzes for delete to anon, authenticated using (is_demo = false);

-- Questions
drop policy if exists "questions_select_owner" on public.questions;
drop policy if exists "questions_insert_owner" on public.questions;
drop policy if exists "questions_update_owner" on public.questions;
drop policy if exists "questions_delete_owner" on public.questions;

create policy "questions_select_public" on public.questions for select to anon, authenticated using (true);
create policy "questions_insert_public" on public.questions for insert to anon, authenticated with check (true);
create policy "questions_update_public" on public.questions for update to anon, authenticated
  using (exists (select 1 from public.quizzes q where q.id = quiz_id and q.is_demo = false))
  with check (exists (select 1 from public.quizzes q where q.id = quiz_id and q.is_demo = false));
create policy "questions_delete_public" on public.questions for delete to anon, authenticated
  using (exists (select 1 from public.quizzes q where q.id = quiz_id and q.is_demo = false));

-- Rooms
drop policy if exists "rooms_insert_host" on public.rooms;
drop policy if exists "rooms_update_host" on public.rooms;
drop policy if exists "rooms_delete_host" on public.rooms;

create policy "rooms_insert_public" on public.rooms for insert to anon, authenticated with check (true);
create policy "rooms_update_public" on public.rooms for update to anon, authenticated using (true) with check (true);

-- Players
drop policy if exists "players_insert_human_or_host_bot" on public.players;
drop policy if exists "players_update_self_or_host" on public.players;
drop policy if exists "players_delete_self_or_host" on public.players;

create policy "players_insert_public" on public.players for insert to anon, authenticated with check (true);
create policy "players_update_public" on public.players for update to anon, authenticated using (true) with check (true);
create policy "players_delete_public" on public.players for delete to anon, authenticated using (true);

-- Answers
drop policy if exists "answers_select_scoped" on public.answers;

create policy "answers_select_public" on public.answers for select to anon, authenticated using (true);
create policy "answers_insert_public" on public.answers for insert to anon, authenticated with check (true);

-- AI Generation Logs
create policy "ai_generation_logs_select_public" on public.ai_generation_logs for select to anon, authenticated using (true);
create policy "ai_generation_logs_insert_public" on public.ai_generation_logs for insert to anon, authenticated with check (true);
