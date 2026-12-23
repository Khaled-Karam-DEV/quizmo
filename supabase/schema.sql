-- Quizmo — Live Stage Quiz
-- Supabase Postgres Schema (v1 MVP)
-- Run this in Supabase Dashboard -> SQL Editor on a fresh Free Tier project.

create extension if not exists pgcrypto;

-- 1. Quizzes
create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 140),
  description text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Questions (2 or 4 choices, 0-indexed correct answer, 1x/2x points multiplier)
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  order_index integer not null check (order_index >= 0),
  prompt text not null check (char_length(trim(prompt)) between 1 and 280),
  choices jsonb not null check (
    jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) in (2, 4)
  ),
  correct_index smallint not null check (
    correct_index >= 0 and correct_index < jsonb_array_length(choices)
  ),
  timer_sec integer not null default 20 check (timer_sec between 5 and 120),
  points_multiplier smallint not null default 1 check (points_multiplier in (1, 2)),
  unique (quiz_id, order_index)
);

-- 3. Live Rooms
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  pin char(6) not null unique check (pin ~ '^[0-9]{6}$'),
  status text not null default 'lobby' check (
    status in ('lobby', 'question', 'reveal', 'leaderboard', 'podium', 'ended')
  ),
  current_question_index integer not null default 0 check (current_question_index >= 0),
  question_started_at timestamptz,
  is_demo boolean not null default false,
  is_locked boolean not null default false,
  team_mode boolean not null default false,
  created_at timestamptz not null default now()
);

-- 4. Players (humans + demo bots)
create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  nickname text not null check (char_length(trim(nickname)) between 1 and 28),
  score integer not null default 0 check (score >= 0),
  streak integer not null default 0 check (streak >= 0),
  is_bot boolean not null default false,
  avatar text not null default 'ring',
  team text,
  joined_at timestamptz not null default now()
);

-- 5. Locked Answers (one submission per player per question in a room)
create table if not exists public.answers (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  choice_index smallint not null check (choice_index between 0 and 3),
  elapsed_ms integer not null check (elapsed_ms >= 0),
  points_awarded integer not null default 0 check (points_awarded >= 0),
  created_at timestamptz not null default now(),
  unique (room_id, question_id, player_id)
);

-- Indexes
create index if not exists idx_questions_quiz_order
  on public.questions (quiz_id, order_index);

create index if not exists idx_rooms_pin
  on public.rooms (pin);

create index if not exists idx_players_room_score
  on public.players (room_id, score desc, joined_at asc);

create index if not exists idx_answers_room_question
  on public.answers (room_id, question_id);

-- Row Level Security
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.rooms enable row level security;
alter table public.players enable row level security;
alter table public.answers enable row level security;

-- NOTE (v1 public-play RLS):
-- Quizmo v1 intentionally has no login wall so Upwork clients and live attendees
-- can host, join by 6-digit PIN, and run the 1-Click Demo immediately.
-- For v2 with optional host authentication, restrict write/update policies on
-- quizzes, questions, and rooms to `auth.uid() = owner_id`.

-- Quizzes policies
drop policy if exists "quizzes_select_public" on public.quizzes;
create policy "quizzes_select_public"
  on public.quizzes for select to anon, authenticated
  using (true);

drop policy if exists "quizzes_insert_public" on public.quizzes;
create policy "quizzes_insert_public"
  on public.quizzes for insert to anon, authenticated
  with check (is_demo = false);

drop policy if exists "quizzes_update_public" on public.quizzes;
create policy "quizzes_update_public"
  on public.quizzes for update to anon, authenticated
  using (is_demo = false)
  with check (is_demo = false);

drop policy if exists "quizzes_delete_public" on public.quizzes;
create policy "quizzes_delete_public"
  on public.quizzes for delete to anon, authenticated
  using (is_demo = false);

-- Questions policies
drop policy if exists "questions_select_public" on public.questions;
create policy "questions_select_public"
  on public.questions for select to anon, authenticated
  using (true);

drop policy if exists "questions_insert_public" on public.questions;
create policy "questions_insert_public"
  on public.questions for insert to anon, authenticated
  with check (true);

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

-- Rooms policies
drop policy if exists "rooms_select_public" on public.rooms;
create policy "rooms_select_public"
  on public.rooms for select to anon, authenticated
  using (true);

drop policy if exists "rooms_insert_public" on public.rooms;
create policy "rooms_insert_public"
  on public.rooms for insert to anon, authenticated
  with check (true);

drop policy if exists "rooms_update_public" on public.rooms;
create policy "rooms_update_public"
  on public.rooms for update to anon, authenticated
  using (true)
  with check (true);

-- Players policies
drop policy if exists "players_select_public" on public.players;
create policy "players_select_public"
  on public.players for select to anon, authenticated
  using (true);

drop policy if exists "players_insert_public" on public.players;
create policy "players_insert_public"
  on public.players for insert to anon, authenticated
  with check (true);

drop policy if exists "players_update_public" on public.players;
create policy "players_update_public"
  on public.players for update to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "players_delete_public" on public.players;
create policy "players_delete_public"
  on public.players for delete to anon, authenticated
  using (true);

-- Answers policies
drop policy if exists "answers_select_public" on public.answers;
create policy "answers_select_public"
  on public.answers for select to anon, authenticated
  using (true);

drop policy if exists "answers_insert_public" on public.answers;
create policy "answers_insert_public"
  on public.answers for insert to anon, authenticated
  with check (true);

-- Ensure DELETE events include room_id for room-filtered Realtime listeners
alter table public.players replica identity full;

-- Realtime publication (idempotent)
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'rooms'
  ) then
    alter publication supabase_realtime add table public.rooms;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'players'
  ) then
    alter publication supabase_realtime add table public.players;
  end if;
end $$;


-- 6. AI Generation Usage Logs (rate limiting for /api/generate-quiz)
create table if not exists public.ai_generation_logs (
  id uuid primary key default gen_random_uuid(),
  client_hash text not null,
  topic text not null check (char_length(trim(topic)) between 1 and 120),
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_generation_logs_created_at
  on public.ai_generation_logs (created_at desc);

create index if not exists idx_ai_generation_logs_client_created
  on public.ai_generation_logs (client_hash, created_at desc);

alter table public.ai_generation_logs enable row level security;

drop policy if exists "ai_generation_logs_select_public" on public.ai_generation_logs;
create policy "ai_generation_logs_select_public"
  on public.ai_generation_logs for select to anon, authenticated
  using (true);

drop policy if exists "ai_generation_logs_insert_public" on public.ai_generation_logs;
create policy "ai_generation_logs_insert_public"
  on public.ai_generation_logs for insert to anon, authenticated
  with check (true);
