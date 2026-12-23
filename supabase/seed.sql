-- Quizmo — Sample Quizzes Seed (Idempotent)
-- Safe to run multiple times in Supabase Dashboard -> SQL Editor.

insert into public.quizzes (id, title, description, is_demo)
values
  (
    '11111111-1111-4111-8111-111111111111',
    'Why hire Khaled?',
    'Five quick questions about what happens when you bring Khaled onto your product team.',
    true
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'Warm-up round',
    'Five quick questions on food, geography, animals, film, and space.',
    true
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    'Movie Night',
    'Five classic cinema questions for a mixed crowd.',
    true
  ),
  (
    '44444444-4444-4444-8444-444444444444',
    'World Food Tour',
    'Five tasty questions about dishes and ingredients around the world.',
    true
  )
on conflict (id) do update
set
  title = excluded.title,
  description = excluded.description,
  is_demo = excluded.is_demo;

-- 1. Flagship demo quiz: Why hire Khaled?
insert into public.questions (quiz_id, order_index, prompt, choices, correct_index, timer_sec)
values
  (
    '11111111-1111-4111-8111-111111111111',
    0,
    'You hand Khaled a messy app with a tight deadline. What is the very first thing he does?',
    '["Rewrites it in Assembly for fun", "Maps the real scope, cuts the fluff, and ships a working version fast", "Schedules six discovery meetings about button shadows", "Blames the previous developer and vanishes"]'::jsonb,
    1,
    18
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    1,
    'A client opens Quizmo on their phone during a live meeting. Why does it actually feel good to use?',
    '["Khaled tests on mobile viewports and real devices instead of just praying", "He hid half the buttons until you rotate your phone", "Phones automatically fix bad CSS on Tuesdays", "He shipped a 40-page PDF user manual with it"]'::jsonb,
    0,
    18
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    2,
    'What happens when a production bug shows up five minutes before a demo?',
    '["Everyone pretends it is a new experimental feature", "Khaled reproduces it, isolates the root cause, and pushes a clean fix", "The server is politely asked to try harder", "The demo is moved to next quarter"]'::jsonb,
    1,
    18
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    3,
    'Why did Khaled build a playable live multiplayer quiz just to show his portfolio?',
    '["Static screenshots cannot prove live sync, clean UX, and shipped code", "He lost a bet with a database", "His keyboard only types trivia questions", "He ran out of stock photos of laptops"]'::jsonb,
    0,
    18
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    4,
    'After testing this game, what is the smartest next step for your project?',
    '["Bookmark it and forget why you saved it", "Send Khaled a message with what you want to build", "Spend three more months comparing logo shades", "Ask a magic eight-ball to write your backend"]'::jsonb,
    1,
    15
  )
on conflict (quiz_id, order_index) do update
set
  prompt = excluded.prompt,
  choices = excluded.choices,
  correct_index = excluded.correct_index,
  timer_sec = excluded.timer_sec;

-- 2. Warm-up round
insert into public.questions (quiz_id, order_index, prompt, choices, correct_index, timer_sec)
values
  (
    '22222222-2222-4222-8222-222222222222',
    0,
    'Which spice gives traditional Spanish paella its yellow color?',
    '["Cumin", "Saffron", "Paprika", "Cardamom"]'::jsonb,
    1,
    15
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    1,
    'Which river flows through Cairo?',
    '["The Amazon", "The Danube", "The Nile", "The Tigris"]'::jsonb,
    2,
    15
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    2,
    'How many hearts does an octopus have?',
    '["One", "Two", "Three", "Four"]'::jsonb,
    2,
    15
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    3,
    'Which Studio Ghibli film features a bathhouse for spirits?',
    '["My Neighbor Totoro", "Spirited Away", "Princess Mononoke", "Ponyo"]'::jsonb,
    1,
    18
  ),
  (
    '22222222-2222-4222-8222-222222222222',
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

-- 3. Movie Night
insert into public.questions (quiz_id, order_index, prompt, choices, correct_index, timer_sec)
values
  (
    '33333333-3333-4333-8333-333333333333',
    0,
    'In Jurassic Park (1993), what is preserved in amber to recover dinosaur DNA?',
    '["A spider", "A mosquito", "A beetle", "A dragonfly"]'::jsonb,
    1,
    15
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    1,
    'Which city is the setting for Pixar''s Ratatouille?',
    '["Rome", "Lyon", "Paris", "Brussels"]'::jsonb,
    2,
    15
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    2,
    'Who directed Inception and Interstellar?',
    '["Denis Villeneuve", "Christopher Nolan", "Ridley Scott", "David Fincher"]'::jsonb,
    1,
    15
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    3,
    'What is the name of the fictional African nation in Black Panther?',
    '["Genosha", "Sokovia", "Wakanda", "Latveria"]'::jsonb,
    2,
    15
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    4,
    'Which 2019 South Korean film became the first non-English language movie to win Best Picture at the Oscars?',
    '["Oldboy", "Minari", "Parasite", "Burning"]'::jsonb,
    2,
    18
  )
on conflict (quiz_id, order_index) do update
set
  prompt = excluded.prompt,
  choices = excluded.choices,
  correct_index = excluded.correct_index,
  timer_sec = excluded.timer_sec;

-- 4. World Food Tour
insert into public.questions (quiz_id, order_index, prompt, choices, correct_index, timer_sec)
values
  (
    '44444444-4444-4444-8444-444444444444',
    0,
    'Which country is traditional miso soup originally from?',
    '["Thailand", "Japan", "Vietnam", "Malaysia"]'::jsonb,
    1,
    15
  ),
  (
    '44444444-4444-4444-8444-444444444444',
    1,
    'What is the main ingredient in traditional guacamole?',
    '["Green peas", "Avocado", "Tomatillo", "Zucchini"]'::jsonb,
    1,
    15
  ),
  (
    '44444444-4444-4444-8444-444444444444',
    2,
    'Which Egyptian street food mixes rice, lentils, pasta, chickpeas, and spiced tomato sauce?',
    '["Koshary", "Ful medames", "Hawawshi", "Molokhia"]'::jsonb,
    0,
    18
  ),
  (
    '44444444-4444-4444-8444-444444444444',
    3,
    'Which cheese is traditionally used in classic Italian tiramisu?',
    '["Ricotta", "Mozzarella", "Mascarpone", "Parmesan"]'::jsonb,
    2,
    15
  ),
  (
    '44444444-4444-4444-8444-444444444444',
    4,
    'Which nut is used to make classic marzipan?',
    '["Hazelnut", "Pistachio", "Almond", "Cashew"]'::jsonb,
    2,
    15
  )
on conflict (quiz_id, order_index) do update
set
  prompt = excluded.prompt,
  choices = excluded.choices,
  correct_index = excluded.correct_index,
  timer_sec = excluded.timer_sec;
