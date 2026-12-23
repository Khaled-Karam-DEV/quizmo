# Quizmo

A real-time multiplayer live quiz app built for rooms and remote calls. A host puts questions on the big screen, players join from their phones with a 6-digit PIN and a name (no login wall), and every round stays synced in real time.

**[Live Demo → playquizmo.vercel.app](https://playquizmo.vercel.app)**

---

## Screenshots

| Home & Playable Sample | Live Scoreboard | Mobile Player (`375px`) |
| --- | --- | --- |
| ![Quizmo Home Page](docs/screenshots/home-desktop.png) | ![Quizmo Live Scoreboard](docs/screenshots/scoreboard-desktop.png) | ![Quizmo Mobile Player](docs/screenshots/player-mobile.png) |

---

## Features

### Gameplay & AI
- **Live Multiplayer Rooms** — 6-digit PIN + QR code + one-click shareable join link (`/join?pin=XXXXXX`), synced via Supabase Realtime Broadcast & Presence.
- **Playable Sample & Instant Demo** — 15-question local sample round right on the home page, plus a 1-click **Try a demo game** mode with 4 simulated bot players (`Maya`, `Tariq`, `Nadia`, `Devon`).
- **AI Topic Generation (Gemini)** — Host fresh questions from featured topic cards (**General Knowledge**, **Movie Night**, **World Food Tour**, **Space & Science**) or the instant **Any topic** generator with `Easy` / `Medium` / `Hard` difficulty.
- **True / False + 4-Choice Questions** — Mix fast 2-button True/False rounds with 4-choice questions and **2× Double Points** finales.
- **Smart Rematch (`Play again`)** — Replaying a topic game automatically generates a fresh set of questions with a new PIN.

### Social & Live Room Controls
- **Editorial Initials Avatars** — 6-color flat palette (`Butter`, `Apricot`, `Coral`, `Red`, `Berry`, `Ink`) assigned by join order, cycling after 6 players, fixed across rank changes, with Unicode and Arabic initial support (`خ ك`).
- **Team Mode** — Auto-balances players into teams (`Red`, `Blue`, `Gold`, `Ink`) with a team picker on join and live **Team scores** standings.
- **Live Broadcast Reactions** — Players send quick reactions (`Hype`, `Fast`, `GG`, `Nice`) to a non-blocking overlay on the host screen with zero database writes.
- **Web Audio Sound Effects** — Zero-dependency synthesized cues (join chime, final-5-second countdown ticks, lock-in, reveal, podium fanfare) with a **Sound on / off** toggle.
- **Host Controls** — **Lock room**, **Pause / Resume timer**, **Auto-advance** with countdown, **Kick players**, and automatic disconnect cleanup (3.5s Presence grace period).

### Quiz Builder & Post-Game
- **Full Custom Quiz Builder (`/builder`)** — AI topic drafting, manual editor, format toggle (`4 choices` / `True / False`), `1×` / `2×` points toggle, HTML5 drag-and-drop reordering, and full **Edit** / **Delete** support for custom quizzes (sample quizzes are protected by Postgres RLS).
- **Post-Game Highlights & Recap** — **Fastest finger** and **Toughest question** highlights on the podium, plus a personal **Accuracy / Avg time / Best streak** recap card on each player's phone.

---

## Architecture & Engineering Notes

- **Anonymous Ownership & Strict RLS (No Login Wall)** — Clients automatically obtain a persistent Supabase anonymous session (`auth.uid()`) without a login wall:
  - `quizzes` / `questions`: Only demo quizzes (`is_demo = true`) and a user's own quizzes (`owner_id = auth.uid()`) appear in **Your quizzes**; only the owner can edit or delete their custom quizzes or read `public.questions` directly.
  - `rooms` / `players`: Only the room host (`rooms.host_id = auth.uid()`) can mutate room state or kick players. Column-level Postgres grants revoke client updates to `score` and `streak`, allowing players to update only `(nickname, avatar, team)` on their own row.
  - `answers`: Direct writes are revoked from `anon`/`authenticated`; submissions go through the `submit_answer` and host-only `submit_bot_answer` `SECURITY DEFINER` RPCs.
- **Hidden Answers & Server-Side Scoring** — `get_room_bundle_by_pin` strips `correct_index` (`null`) until each question is revealed. Elapsed time (`elapsed_ms`) is computed inside Postgres from `rooms.question_started_at`. Scoring runs atomically inside `reveal_question_and_score` (using `FOR UPDATE` row locking to prevent double scoring), and `question_start` broadcasts omit `correctIndex`.
- **Server-Anchored Countdowns** — Questions store `question_started_at` in Postgres; host and players compute remaining time independently so devices stay aligned even after refreshes or network jitter.
- **Server-Side AI + Private Rate-Limit Logs** — `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are read exclusively on the server (never exposed to the client). `public.ai_generation_logs` revokes all `anon`/`authenticated` privileges so rate-limit logs cannot be read or forged publicly. Requests are protected by:
  - Per-IP sliding window limit (**5 per 10 minutes**)
  - Global daily cap (**40 per 24 hours**)
  - `maxOutputTokens: 1600` per request
  - SHA-256 hashed IPs (never raw IPs) logged in `public.ai_generation_logs`
- **Responsive Design System** — Built with the **Archivo** variable font (width axis for bold expanded headings/PINs, tabular numerals for timers/scores), warm editorial gradient, flat `6px`–`8px` bordered controls, and `375px` mobile-first layouts.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack, Cache Components) + React 19 + TypeScript
- **Styling:** Tailwind CSS v4 + Archivo Variable Font
- **Backend & Realtime:** Supabase (PostgreSQL, Row Level Security, Realtime Broadcast & Presence)
- **AI:** Google Gemini (`gemini-3.5-flash-lite`) structured JSON output
- **Hosting:** Vercel + Supabase Free Tier

---

## Local Setup

1. **Clone and install dependencies**
   ```bash
   git clone https://github.com/Khaled-Karam-DEV/quizmo.git
   cd quizmo
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env.local
   ```
   Fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(server-only; required for private `ai_generation_logs` rate limiting)*
   - `GEMINI_API_KEY` *(server-only; optional overrides: `GEMINI_IP_LIMIT`, `GEMINI_DAILY_LIMIT`)*

3. **Initialize Supabase**
   - Enable **Authentication → Providers → Anonymous Sign-Ins → Allow anonymous sign-ins** in the Supabase Dashboard.
   - For a fresh project, run [`supabase/schema.sql`](supabase/schema.sql) and then [`supabase/seed.sql`](supabase/seed.sql) in the Supabase SQL Editor.
   - For an existing v1 database, use the zero-downtime migrations:
     1. [`supabase/migrations/20261224_01_security_expand.sql`](supabase/migrations/20261224_01_security_expand.sql)
     2. Deploy the updated app
     3. [`supabase/migrations/20261224_02_security_contract.sql`](supabase/migrations/20261224_02_security_contract.sql)
     *(Rollback available in `supabase/migrations/20261224_security_rollback.sql`.)*

4. **Start the dev server**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

---

## Testing & Verification

```bash
npm test          # Unit tests (avatars, initials, scoring, teams, rate limits, bots, topics, security invariants)
npx tsc --noEmit  # TypeScript check
npm run lint      # ESLint
npm run build     # Production build

# Live RLS attack simulation (requires Anonymous Sign-Ins + Stage 2 migrations applied)
node --env-file=.env.local scripts/test-rls-security.mjs
```

---

## License

[MIT](LICENSE) — built by **Khaled Karam**.
