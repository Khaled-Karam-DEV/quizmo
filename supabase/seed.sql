-- Quizmo — Flagship Demo Quiz Seed (Idempotent)
-- Safe to run multiple times in Supabase Dashboard -> SQL Editor.

insert into public.quizzes (id, title, description, is_demo)
values (
  '11111111-1111-4111-8111-111111111111',
  'Live Stage: Web & Product Trivia',
  'Five fast rounds covering real-time web systems, frontend craft, and product engineering. Used by 1-Click Instant Demo Mode.',
  true
)
on conflict (id) do update
set
  title = excluded.title,
  description = excluded.description,
  is_demo = excluded.is_demo;

insert into public.questions (quiz_id, order_index, prompt, choices, correct_index, timer_sec)
values
  (
    '11111111-1111-4111-8111-111111111111',
    0,
    'Which CSS viewport unit keeps full-screen mobile layouts from clipping behind dynamic browser bars?',
    '["100vh", "100dvh", "100vw", "100vmin"]'::jsonb,
    1,
    15
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    1,
    'Why do countdown timers and live leaderboards use font-variant-numeric: tabular-nums?',
    '["It shrinks font file size by half", "It enables monospace uppercase styling", "It gives every digit equal horizontal width so numbers do not jitter", "It boosts contrast on dark OLED screens"]'::jsonb,
    2,
    18
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    2,
    'In a multiplayer quiz room, what keeps every player countdown synchronized across devices?',
    '["Anchoring remaining time to a shared server start timestamp", "Running a faster setInterval on mobile", "Polling Postgres every 100 milliseconds", "Storing local timers in cookies"]'::jsonb,
    0,
    20
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    3,
    'Which Supabase Realtime feature is best suited for tracking who is currently connected inside a lobby?',
    '["Postgres Cron Jobs", "Edge Storage Buckets", "Realtime Presence", "Vector Embeddings"]'::jsonb,
    2,
    15
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    4,
    'What is the recommended minimum touch target height for thumb-friendly primary buttons on mobile web?',
    '["24px", "32px", "48px", "12px"]'::jsonb,
    2,
    15
  )
on conflict (quiz_id, order_index) do update
set
  prompt = excluded.prompt,
  choices = excluded.choices,
  correct_index = excluded.correct_index,
  timer_sec = excluded.timer_sec;
