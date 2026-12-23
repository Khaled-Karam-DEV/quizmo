-- Quizmo — AI Generation Rate Limit Log (Idempotent)
-- Run in Supabase Dashboard -> SQL Editor.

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
