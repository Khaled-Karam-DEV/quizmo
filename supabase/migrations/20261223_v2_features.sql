-- Quizmo — v2 Features Migration (Idempotent)
-- Run in Supabase Dashboard -> SQL Editor.

-- 1. Questions: allow 2 (True/False) or 4 (Multiple Choice) choices + double points multiplier
alter table public.questions drop constraint if exists questions_choices_check;
alter table public.questions drop constraint if exists questions_correct_index_check;

alter table public.questions
  add constraint questions_choices_check
  check (
    jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) in (2, 4)
  );

alter table public.questions
  add constraint questions_correct_index_check
  check (
    correct_index >= 0 and correct_index < jsonb_array_length(choices)
  );

alter table public.questions
  add column if not exists points_multiplier smallint not null default 1;

alter table public.questions drop constraint if exists questions_points_multiplier_check;
alter table public.questions
  add constraint questions_points_multiplier_check
  check (points_multiplier in (1, 2));

-- 2. Rooms: lock room toggle + team mode toggle
alter table public.rooms
  add column if not exists is_locked boolean not null default false;

alter table public.rooms
  add column if not exists team_mode boolean not null default false;

-- 3. Players: geometric avatar + optional team
alter table public.players
  add column if not exists avatar text not null default 'ring';

alter table public.players
  add column if not exists team text;

-- 4. RLS policies for editing custom quizzes (is_demo = false)
drop policy if exists "quizzes_update_public" on public.quizzes;
create policy "quizzes_update_public"
  on public.quizzes for update to anon, authenticated
  using (is_demo = false)
  with check (is_demo = false);

drop policy if exists "questions_update_public" on public.questions;
create policy "questions_update_public"
  on public.questions for update to anon, authenticated
  using (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.is_demo = false
    )
  )
  with check (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.is_demo = false
    )
  );

drop policy if exists "questions_delete_public" on public.questions;
create policy "questions_delete_public"
  on public.questions for delete to anon, authenticated
  using (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.is_demo = false
    )
  );
