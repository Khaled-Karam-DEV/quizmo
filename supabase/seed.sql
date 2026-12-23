-- Quizmo — Warm-up round sample quiz (Idempotent)
-- Safe to run multiple times in Supabase Dashboard -> SQL Editor.

insert into public.quizzes (id, title, description, is_demo)
values (
  '11111111-1111-4111-8111-111111111111',
  'Warm-up round',
  'Five quick questions on food, geography, animals, film, and space.',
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
    'Which spice gives traditional Spanish paella its yellow color?',
    '["Cumin", "Saffron", "Paprika", "Cardamom"]'::jsonb,
    1,
    15
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    1,
    'Which river flows through Cairo?',
    '["The Amazon", "The Danube", "The Nile", "The Tigris"]'::jsonb,
    2,
    15
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    2,
    'How many hearts does an octopus have?',
    '["One", "Two", "Three", "Four"]'::jsonb,
    2,
    15
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    3,
    'Which Studio Ghibli film features a bathhouse for spirits?',
    '["My Neighbor Totoro", "Spirited Away", "Princess Mononoke", "Ponyo"]'::jsonb,
    1,
    18
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    4,
    'Which planet in our solar system is closest to the Sun?',
    '["Venus", "Mercury", "Mars", "Jupiter"]'::jsonb,
    1,
    15
  )
on conflict (quiz_id, order_index) do update
set
  prompt = excluded.prompt,
  choices = excluded.choices,
  correct_index = excluded.correct_index,
  timer_sec = excluded.timer_sec;
