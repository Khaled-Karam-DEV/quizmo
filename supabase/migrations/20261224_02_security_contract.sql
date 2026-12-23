-- Quizmo Stage 2 Security — Phase 2: Contract (run AFTER deploying updated app)
-- Replaces permissive v1 public-write policies with strict auth.uid() ownership RLS,
-- column-level grants on players (no client score/streak tampering), RPC-only answers
-- writes, and revokes all public access to ai_generation_logs.

-- 1. Quizzes
drop policy if exists "quizzes_select_public" on public.quizzes;
drop policy if exists "quizzes_insert_public" on public.quizzes;
drop policy if exists "quizzes_update_public" on public.quizzes;
drop policy if exists "quizzes_delete_public" on public.quizzes;
drop policy if exists "quizzes_select_own_or_demo" on public.quizzes;
drop policy if exists "quizzes_insert_own" on public.quizzes;
drop policy if exists "quizzes_update_own" on public.quizzes;
drop policy if exists "quizzes_delete_own" on public.quizzes;

create policy "quizzes_select_own_or_demo"
  on public.quizzes for select to anon, authenticated
  using (is_demo = true or owner_id = auth.uid());

create policy "quizzes_insert_own"
  on public.quizzes for insert to authenticated
  with check (auth.uid() is not null and is_demo = false and owner_id = auth.uid());

create policy "quizzes_update_own"
  on public.quizzes for update to authenticated
  using (is_demo = false and owner_id = auth.uid())
  with check (is_demo = false and owner_id = auth.uid());

create policy "quizzes_delete_own"
  on public.quizzes for delete to authenticated
  using (is_demo = false and owner_id = auth.uid());

-- 2. Questions (owner-only direct read/write so players cannot download correct_index)
drop policy if exists "questions_select_public" on public.questions;
drop policy if exists "questions_insert_public" on public.questions;
drop policy if exists "questions_update_public" on public.questions;
drop policy if exists "questions_delete_public" on public.questions;
drop policy if exists "questions_select_owner" on public.questions;
drop policy if exists "questions_insert_owner" on public.questions;
drop policy if exists "questions_update_owner" on public.questions;
drop policy if exists "questions_delete_owner" on public.questions;

create policy "questions_select_owner"
  on public.questions for select to authenticated
  using (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.owner_id = auth.uid()
    )
  );

create policy "questions_insert_owner"
  on public.questions for insert to authenticated
  with check (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.is_demo = false and q.owner_id = auth.uid()
    )
  );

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

create policy "questions_delete_owner"
  on public.questions for delete to authenticated
  using (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.is_demo = false and q.owner_id = auth.uid()
    )
  );

-- 3. Rooms (public SELECT for PIN lookup/Realtime; host-only writes)
drop policy if exists "rooms_select_public" on public.rooms;
drop policy if exists "rooms_insert_public" on public.rooms;
drop policy if exists "rooms_update_public" on public.rooms;
drop policy if exists "rooms_insert_host" on public.rooms;
drop policy if exists "rooms_update_host" on public.rooms;
drop policy if exists "rooms_delete_host" on public.rooms;

create policy "rooms_select_public"
  on public.rooms for select to anon, authenticated
  using (true);

create policy "rooms_insert_host"
  on public.rooms for insert to authenticated
  with check (auth.uid() is not null and host_id = auth.uid());

create policy "rooms_update_host"
  on public.rooms for update to authenticated
  using (host_id = auth.uid())
  with check (host_id = auth.uid());

create policy "rooms_delete_host"
  on public.rooms for delete to authenticated
  using (host_id = auth.uid());

-- 4. Players (column-level grants prevent score/streak updates from clients)
drop policy if exists "players_select_public" on public.players;
drop policy if exists "players_insert_public" on public.players;
drop policy if exists "players_update_public" on public.players;
drop policy if exists "players_delete_public" on public.players;
drop policy if exists "players_insert_human_or_host_bot" on public.players;
drop policy if exists "players_update_self_or_host" on public.players;
drop policy if exists "players_delete_self_or_host" on public.players;

revoke update on public.players from anon, authenticated;
grant update (nickname, avatar, team) on public.players to authenticated;

create policy "players_select_public"
  on public.players for select to anon, authenticated
  using (true);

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

create policy "players_delete_self_or_host"
  on public.players for delete to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.rooms r
      where r.id = room_id and r.host_id = auth.uid()
    )
  );

-- 5. Answers (writes strictly via SECURITY DEFINER RPCs)
drop policy if exists "answers_select_public" on public.answers;
drop policy if exists "answers_insert_public" on public.answers;
drop policy if exists "answers_select_scoped" on public.answers;

revoke insert, update, delete on public.answers from anon, authenticated;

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

-- 6. AI Generation Logs (server-only via SUPABASE_SERVICE_ROLE_KEY)
drop policy if exists "ai_generation_logs_select_public" on public.ai_generation_logs;
drop policy if exists "ai_generation_logs_insert_public" on public.ai_generation_logs;

revoke all on public.ai_generation_logs from anon, authenticated;
