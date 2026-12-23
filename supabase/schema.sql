-- Quizmo — Live Stage Quiz
-- Supabase Postgres Schema (Hardened: Anonymous Auth + Strict RLS + Server-Side Scoring)
-- Prerequisite: Enable Authentication -> Providers -> Anonymous Sign-Ins in Supabase Dashboard.
-- Run this in Supabase Dashboard -> SQL Editor on a fresh Free Tier project.

create extension if not exists pgcrypto;

-- 1. Quizzes
create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 140),
  description text,
  is_demo boolean not null default false,
  owner_id uuid references auth.users(id) on delete set null default auth.uid(),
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
  host_id uuid references auth.users(id) on delete set null default auth.uid(),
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
  user_id uuid references auth.users(id) on delete set null default auth.uid(),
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

-- 6. AI Generation Usage Logs (server-only via SUPABASE_SERVICE_ROLE_KEY)
create table if not exists public.ai_generation_logs (
  id uuid primary key default gen_random_uuid(),
  client_hash text not null,
  topic text not null check (char_length(trim(topic)) between 1 and 120),
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_quizzes_owner_id on public.quizzes (owner_id);
create index if not exists idx_questions_quiz_order on public.questions (quiz_id, order_index);
create index if not exists idx_rooms_pin on public.rooms (pin);
create index if not exists idx_rooms_host_id on public.rooms (host_id);
create index if not exists idx_players_room_score on public.players (room_id, score desc, joined_at asc);
create index if not exists idx_players_user_id on public.players (user_id);
create index if not exists idx_answers_room_question on public.answers (room_id, question_id);
create index if not exists idx_ai_generation_logs_created_at on public.ai_generation_logs (created_at desc);
create index if not exists idx_ai_generation_logs_client_created on public.ai_generation_logs (client_hash, created_at desc);

-- Row Level Security
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.rooms enable row level security;
alter table public.players enable row level security;
alter table public.answers enable row level security;
alter table public.ai_generation_logs enable row level security;

-- Quizzes policies
drop policy if exists "quizzes_select_own_or_demo" on public.quizzes;
create policy "quizzes_select_own_or_demo"
  on public.quizzes for select to anon, authenticated
  using (is_demo = true or owner_id = auth.uid());

drop policy if exists "quizzes_insert_own" on public.quizzes;
create policy "quizzes_insert_own"
  on public.quizzes for insert to authenticated
  with check (auth.uid() is not null and is_demo = false and owner_id = auth.uid());

drop policy if exists "quizzes_update_own" on public.quizzes;
create policy "quizzes_update_own"
  on public.quizzes for update to authenticated
  using (is_demo = false and owner_id = auth.uid())
  with check (is_demo = false and owner_id = auth.uid());

drop policy if exists "quizzes_delete_own" on public.quizzes;
create policy "quizzes_delete_own"
  on public.quizzes for delete to authenticated
  using (is_demo = false and owner_id = auth.uid());

-- Questions policies (owner-only direct access; players receive questions via get_room_bundle_by_pin)
drop policy if exists "questions_select_owner" on public.questions;
create policy "questions_select_owner"
  on public.questions for select to authenticated
  using (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.owner_id = auth.uid()
    )
  );

drop policy if exists "questions_insert_owner" on public.questions;
create policy "questions_insert_owner"
  on public.questions for insert to authenticated
  with check (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.is_demo = false and q.owner_id = auth.uid()
    )
  );

drop policy if exists "questions_update_owner" on public.questions;
create policy "questions_update_owner"
  on public.questions for update to authenticated
  using (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.is_demo = false and q.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.is_demo = false and q.owner_id = auth.uid()
    )
  );

drop policy if exists "questions_delete_owner" on public.questions;
create policy "questions_delete_owner"
  on public.questions for delete to authenticated
  using (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.is_demo = false and q.owner_id = auth.uid()
    )
  );

-- Rooms policies
drop policy if exists "rooms_select_public" on public.rooms;
create policy "rooms_select_public"
  on public.rooms for select to anon, authenticated
  using (true);

drop policy if exists "rooms_insert_host" on public.rooms;
create policy "rooms_insert_host"
  on public.rooms for insert to authenticated
  with check (auth.uid() is not null and host_id = auth.uid());

drop policy if exists "rooms_update_host" on public.rooms;
create policy "rooms_update_host"
  on public.rooms for update to authenticated
  using (host_id = auth.uid())
  with check (host_id = auth.uid());

drop policy if exists "rooms_delete_host" on public.rooms;
create policy "rooms_delete_host"
  on public.rooms for delete to authenticated
  using (host_id = auth.uid());

-- Players policies (clients can never update score or streak)
revoke update on public.players from anon, authenticated;
grant update (nickname, avatar, team) on public.players to authenticated;

drop policy if exists "players_select_public" on public.players;
create policy "players_select_public"
  on public.players for select to anon, authenticated
  using (true);

drop policy if exists "players_insert_human_or_host_bot" on public.players;
create policy "players_insert_human_or_host_bot"
  on public.players for insert to authenticated
  with check (
    score = 0
    and streak = 0
    and (
      (
        is_bot = false
        and user_id = auth.uid()
        and exists (
          select 1 from public.rooms r
          where r.id = room_id
            and r.status <> 'ended'
            and r.is_locked = false
        )
      )
      or (
        is_bot = true
        and user_id is null
        and exists (
          select 1 from public.rooms r
          where r.id = room_id
            and r.host_id = auth.uid()
            and r.status <> 'ended'
        )
      )
    )
  );

drop policy if exists "players_update_self_or_host" on public.players;
create policy "players_update_self_or_host"
  on public.players for update to authenticated
  using (
    (is_bot = false and user_id = auth.uid())
    or exists (
      select 1 from public.rooms r
      where r.id = room_id and r.host_id = auth.uid()
    )
  )
  with check (
    (is_bot = false and user_id = auth.uid())
    or exists (
      select 1 from public.rooms r
      where r.id = room_id and r.host_id = auth.uid()
    )
  );

drop policy if exists "players_delete_self_or_host" on public.players;
create policy "players_delete_self_or_host"
  on public.players for delete to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.rooms r
      where r.id = room_id and r.host_id = auth.uid()
    )
  );

-- Answers policies (writes strictly via SECURITY DEFINER RPCs)
revoke insert, update, delete on public.answers from anon, authenticated;

drop policy if exists "answers_select_scoped" on public.answers;
create policy "answers_select_scoped"
  on public.answers for select to authenticated
  using (
    exists (
      select 1 from public.players p
      where p.id = player_id and p.user_id = auth.uid()
    )
    or exists (
      select 1 from public.rooms r
      where r.id = room_id and r.host_id = auth.uid()
    )
    or exists (
      select 1 from public.rooms r
      where r.id = room_id
        and r.status in ('reveal', 'leaderboard', 'podium', 'ended')
    )
  );

-- AI Generation Logs (server-only via SUPABASE_SERVICE_ROLE_KEY)
revoke all on public.ai_generation_logs from anon, authenticated;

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

-- SECURITY DEFINER RPCs

create or replace function public.list_quizzes_with_counts()
returns table (
  id uuid,
  title text,
  description text,
  is_demo boolean,
  created_at timestamptz,
  question_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    q.id,
    q.title,
    q.description,
    q.is_demo,
    q.created_at,
    count(qn.id)::bigint as question_count
  from public.quizzes q
  left join public.questions qn on qn.quiz_id = q.id
  where q.is_demo = true
     or (auth.uid() is not null and q.owner_id = auth.uid())
  group by q.id, q.title, q.description, q.is_demo, q.created_at
  order by q.is_demo desc, q.created_at desc;
$$;

create or replace function public.get_room_bundle_by_pin(p_pin text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_pin text := regexp_replace(coalesce(p_pin, ''), '\D', '', 'g');
  v_room public.rooms%rowtype;
  v_quiz jsonb;
  v_questions jsonb;
  v_players jsonb;
begin
  if char_length(v_pin) <> 6 then
    return null;
  end if;

  select *
  into v_room
  from public.rooms
  where pin = v_pin
  limit 1;

  if not found then
    return null;
  end if;

  select jsonb_build_object(
    'id', q.id,
    'title', q.title,
    'description', q.description,
    'is_demo', q.is_demo,
    'created_at', q.created_at
  )
  into v_quiz
  from public.quizzes q
  where q.id = v_room.quiz_id;

  if v_quiz is null then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', qn.id,
        'quiz_id', qn.quiz_id,
        'order_index', qn.order_index,
        'prompt', qn.prompt,
        'choices', qn.choices,
        'correct_index', case
          when v_room.status in ('podium', 'ended') then to_jsonb(qn.correct_index)
          when v_room.status in ('reveal', 'leaderboard') and qn.order_index <= v_room.current_question_index then to_jsonb(qn.correct_index)
          when v_room.status = 'question' and qn.order_index < v_room.current_question_index then to_jsonb(qn.correct_index)
          else 'null'::jsonb
        end,
        'timer_sec', qn.timer_sec,
        'points_multiplier', qn.points_multiplier
      )
      order by qn.order_index asc
    ),
    '[]'::jsonb
  )
  into v_questions
  from public.questions qn
  where qn.quiz_id = v_room.quiz_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'room_id', p.room_id,
        'nickname', p.nickname,
        'score', p.score,
        'streak', p.streak,
        'is_bot', p.is_bot,
        'avatar', p.avatar,
        'team', p.team,
        'joined_at', p.joined_at
      )
      order by p.joined_at asc
    ),
    '[]'::jsonb
  )
  into v_players
  from public.players p
  where p.room_id = v_room.id;

  return jsonb_build_object(
    'room', jsonb_build_object(
      'id', v_room.id,
      'quiz_id', v_room.quiz_id,
      'pin', v_room.pin,
      'status', v_room.status,
      'current_question_index', v_room.current_question_index,
      'question_started_at', v_room.question_started_at,
      'is_demo', v_room.is_demo,
      'is_locked', v_room.is_locked,
      'team_mode', v_room.team_mode,
      'created_at', v_room.created_at
    ),
    'quiz', v_quiz,
    'questions', v_questions,
    'players', v_players
  );
end;
$$;

create or replace function public.submit_answer(
  p_room_id uuid,
  p_question_id uuid,
  p_player_id uuid,
  p_choice_index smallint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_question public.questions%rowtype;
  v_player public.players%rowtype;
  v_elapsed_ms integer;
begin
  if v_uid is null then
    raise exception 'Authentication required to submit an answer.';
  end if;

  select * into v_player
  from public.players
  where id = p_player_id
    and room_id = p_room_id
    and user_id = v_uid
    and is_bot = false;

  if not found then
    raise exception 'Not authorized to submit an answer for this player.';
  end if;

  select * into v_room
  from public.rooms
  where id = p_room_id;

  if not found or v_room.status <> 'question' or v_room.question_started_at is null then
    raise exception 'This question is not currently accepting answers.';
  end if;

  select * into v_question
  from public.questions
  where id = p_question_id
    and quiz_id = v_room.quiz_id
    and order_index = v_room.current_question_index;

  if not found then
    raise exception 'Question does not match the active round.';
  end if;

  if p_choice_index < 0 or p_choice_index >= jsonb_array_length(v_question.choices) then
    raise exception 'Invalid choice index.';
  end if;

  v_elapsed_ms := least(
    v_question.timer_sec * 1000,
    greatest(0, round(extract(epoch from (now() - v_room.question_started_at)) * 1000)::integer)
  );

  begin
    insert into public.answers (
      room_id,
      question_id,
      player_id,
      choice_index,
      elapsed_ms,
      points_awarded
    ) values (
      p_room_id,
      p_question_id,
      p_player_id,
      p_choice_index,
      v_elapsed_ms,
      0
    );
    return jsonb_build_object('inserted', true);
  exception
    when unique_violation then
      return jsonb_build_object('inserted', false);
  end;
end;
$$;

create or replace function public.submit_bot_answer(
  p_room_id uuid,
  p_question_id uuid,
  p_bot_player_id uuid,
  p_accuracy numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_question public.questions%rowtype;
  v_bot public.players%rowtype;
  v_choice_count integer;
  v_accuracy numeric;
  v_choice_index smallint;
  v_distractors smallint[];
  v_elapsed_ms integer;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_room
  from public.rooms
  where id = p_room_id
    and host_id = v_uid;

  if not found then
    raise exception 'Only the room host can submit bot answers.';
  end if;

  if v_room.status <> 'question' or v_room.question_started_at is null then
    return jsonb_build_object('inserted', false);
  end if;

  select * into v_bot
  from public.players
  where id = p_bot_player_id
    and room_id = p_room_id
    and is_bot = true;

  if not found then
    raise exception 'Target player is not a bot in this room.';
  end if;

  select * into v_question
  from public.questions
  where id = p_question_id
    and quiz_id = v_room.quiz_id
    and order_index = v_room.current_question_index;

  if not found then
    return jsonb_build_object('inserted', false);
  end if;

  v_choice_count := jsonb_array_length(v_question.choices);
  v_accuracy := least(1, greatest(0, coalesce(p_accuracy, 0.65)));

  if random() < v_accuracy then
    v_choice_index := v_question.correct_index;
  else
    select array_agg(i::smallint)
    into v_distractors
    from generate_series(0, v_choice_count - 1) as i
    where i <> v_question.correct_index;

    v_choice_index := v_distractors[1 + floor(random() * array_length(v_distractors, 1))::integer];
  end if;

  v_elapsed_ms := least(
    v_question.timer_sec * 1000,
    greatest(0, round(extract(epoch from (now() - v_room.question_started_at)) * 1000)::integer)
  );

  begin
    insert into public.answers (
      room_id,
      question_id,
      player_id,
      choice_index,
      elapsed_ms,
      points_awarded
    ) values (
      p_room_id,
      p_question_id,
      p_bot_player_id,
      v_choice_index,
      v_elapsed_ms,
      0
    );
    return jsonb_build_object('inserted', true);
  exception
    when unique_violation then
      return jsonb_build_object('inserted', false);
  end;
end;
$$;

create or replace function public.reveal_question_and_score(
  p_room_id uuid,
  p_question_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_question public.questions%rowtype;
  v_should_score boolean;
  v_multiplier integer;
  v_counts integer[];
  v_total_answers integer := 0;
  v_outcomes jsonb := '{}'::jsonb;
  v_updated_players jsonb;
  v_player public.players%rowtype;
  v_answer public.answers%rowtype;
  v_has_answer boolean;
  v_is_correct boolean;
  v_points integer;
  v_next_score integer;
  v_next_streak integer;
  v_total_ms numeric;
  v_clamped_elapsed numeric;
  v_speed_ratio numeric;
  v_base_points integer;
  v_streak_bonus integer;
  v_idx integer;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_room
  from public.rooms
  where id = p_room_id
  for update;

  if not found or v_room.host_id <> v_uid then
    raise exception 'Only the room host can reveal and score a question.';
  end if;

  select * into v_question
  from public.questions
  where id = p_question_id
    and quiz_id = v_room.quiz_id
    and order_index = v_room.current_question_index;

  if not found then
    raise exception 'Question does not match the active round.';
  end if;

  v_should_score := (v_room.status = 'question');
  if not v_should_score and v_room.status <> 'reveal' then
    raise exception 'Cannot reveal from room status %.', v_room.status;
  end if;

  v_multiplier := case when v_question.points_multiplier = 2 then 2 else 1 end;
  v_total_ms := v_question.timer_sec * 1000.0;

  if v_should_score then
    update public.rooms
    set status = 'reveal'
    where id = v_room.id;
  end if;

  v_counts := array_fill(0, array[jsonb_array_length(v_question.choices)]);

  for v_answer in
    select *
    from public.answers
    where room_id = v_room.id
      and question_id = v_question.id
  loop
    v_total_answers := v_total_answers + 1;
    v_idx := v_answer.choice_index + 1;
    if v_idx >= 1 and v_idx <= array_length(v_counts, 1) then
      v_counts[v_idx] := v_counts[v_idx] + 1;
    end if;
  end loop;

  for v_player in
    select *
    from public.players
    where room_id = v_room.id
    order by joined_at asc
  loop
    select * into v_answer
    from public.answers
    where room_id = v_room.id
      and question_id = v_question.id
      and player_id = v_player.id;

    v_has_answer := found;

    if v_should_score then
      if not v_has_answer then
        v_is_correct := false;
        v_points := 0;
        v_next_score := v_player.score;
        v_next_streak := 0;
      else
        v_is_correct := (v_answer.choice_index = v_question.correct_index);
        if v_is_correct and v_total_ms > 0 then
          v_clamped_elapsed := least(greatest(0, v_answer.elapsed_ms), v_total_ms);
          v_speed_ratio := 1.0 - (v_clamped_elapsed / v_total_ms);
          v_base_points := round(500.0 + 500.0 * v_speed_ratio)::integer;
          v_streak_bonus := least(greatest(0, v_player.streak), 5) * 40;
          v_points := (v_base_points + v_streak_bonus) * v_multiplier;
        else
          v_points := 0;
        end if;

        v_next_score := v_player.score + v_points;
        v_next_streak := case when v_is_correct then v_player.streak + 1 else 0 end;

        update public.answers
        set points_awarded = v_points
        where id = v_answer.id;
      end if;

      if v_next_score <> v_player.score or v_next_streak <> v_player.streak then
        update public.players
        set score = v_next_score,
            streak = v_next_streak
        where id = v_player.id;
      end if;
    else
      v_is_correct := v_has_answer and (v_answer.choice_index = v_question.correct_index);
      v_points := case when v_has_answer then v_answer.points_awarded else 0 end;
      v_next_score := v_player.score;
      v_next_streak := v_player.streak;
    end if;

    v_outcomes := v_outcomes || jsonb_build_object(
      v_player.id::text,
      jsonb_build_object(
        'choiceIndex', case when v_has_answer then to_jsonb(v_answer.choice_index) else 'null'::jsonb end,
        'isCorrect', v_is_correct,
        'pointsAwarded', v_points,
        'totalScore', v_next_score,
        'streak', v_next_streak
      )
    );
  end loop;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'room_id', p.room_id,
        'nickname', p.nickname,
        'score', p.score,
        'streak', p.streak,
        'is_bot', p.is_bot,
        'avatar', p.avatar,
        'team', p.team,
        'joined_at', p.joined_at
      )
      order by p.joined_at asc
    ),
    '[]'::jsonb
  )
  into v_updated_players
  from public.players p
  where p.room_id = v_room.id;

  return jsonb_build_object(
    'payload', jsonb_build_object(
      'questionId', v_question.id,
      'correctIndex', v_question.correct_index,
      'counts', to_jsonb(v_counts),
      'totalAnswers', v_total_answers,
      'pointsMultiplier', v_multiplier,
      'playerOutcomes', v_outcomes
    ),
    'updatedPlayers', v_updated_players
  );
end;
$$;

grant execute on function public.list_quizzes_with_counts() to anon, authenticated;
grant execute on function public.get_room_bundle_by_pin(text) to anon, authenticated;
grant execute on function public.submit_answer(uuid, uuid, uuid, smallint) to anon, authenticated;
grant execute on function public.submit_bot_answer(uuid, uuid, uuid, numeric) to anon, authenticated;
grant execute on function public.reveal_question_and_score(uuid, uuid) to anon, authenticated;
