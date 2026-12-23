-- Quizmo Stage 2 Security — Phase 1: Expand (zero-downtime)
-- Safe to run while the previous app version is still live.
-- Adds nullable ownership columns + SECURITY DEFINER RPCs without dropping legacy policies.

-- 1. Ownership columns (nullable so existing demo/legacy rows remain valid)
alter table public.quizzes
  add column if not exists owner_id uuid references auth.users(id) on delete set null default auth.uid();

alter table public.rooms
  add column if not exists host_id uuid references auth.users(id) on delete set null default auth.uid();

alter table public.players
  add column if not exists user_id uuid references auth.users(id) on delete set null default auth.uid();

create index if not exists idx_quizzes_owner_id
  on public.quizzes (owner_id);

create index if not exists idx_rooms_host_id
  on public.rooms (host_id);

create index if not exists idx_players_user_id
  on public.players (user_id);

-- 2. RPC: list_quizzes_with_counts()
-- Returns only demo quizzes and quizzes owned by the caller.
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

-- 3. RPC: get_room_bundle_by_pin(p_pin)
-- Returns room, public quiz metadata, ordered questions (stripping correct_index
-- until a question is revealed), and players without exposing owner/host/user IDs.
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

-- 4. RPC: submit_answer(p_room_id, p_question_id, p_player_id, p_choice_index)
-- Validates ownership and active question; computes elapsed_ms strictly server-side.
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

-- 5. RPC: submit_bot_answer(p_room_id, p_question_id, p_bot_player_id, p_accuracy)
-- Host-only bot answer submission; chooses right/wrong inside Postgres so
-- correct_index is never sent to the browser before reveal.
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

-- 6. RPC: reveal_question_and_score(p_room_id, p_question_id)
-- Host-only, FOR UPDATE room lock, server-side scoring matching calculateSpeedPoints().
-- Idempotent if already in 'reveal' status (will not double-add points).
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

  -- Initialize choice count array (1-indexed in Postgres)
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

-- Grants for RPCs
grant execute on function public.list_quizzes_with_counts() to anon, authenticated;
grant execute on function public.get_room_bundle_by_pin(text) to anon, authenticated;
grant execute on function public.submit_answer(uuid, uuid, uuid, smallint) to anon, authenticated;
grant execute on function public.submit_bot_answer(uuid, uuid, uuid, numeric) to anon, authenticated;
grant execute on function public.reveal_question_and_score(uuid, uuid) to anon, authenticated;
