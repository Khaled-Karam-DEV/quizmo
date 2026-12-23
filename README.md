# Quizmo

A real-time multiplayer live quiz app built for rooms and remote calls. A host puts questions on the big screen, players join from their phones with a 6-digit PIN and a name (no login wall), and every round stays synced in real time.

**[Live Demo → quizmo-seven.vercel.app](https://quizmo-seven.vercel.app)**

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

- **Server-Anchored Countdowns** — Questions store `question_started_at` in Postgres; host and players compute remaining time independently so devices stay aligned even after refreshes or network jitter.
- **Server-Side AI + Rate Limiting** — `GEMINI_API_KEY` is read exclusively in [`src/app/api/generate-quiz/route.ts`](src/app/api/generate-quiz/route.ts) (never exposed to the client). Requests are protected by:
  - Per-IP sliding window limit (**5 per 10 minutes**)
  - Global daily cap (**40 per 24 hours**)
  - `maxOutputTokens: 1600` per request
  - SHA-256 hashed IPs (never raw IPs) logged in `public.ai_generation_logs`
- **No-Spoiler Broadcasts** — `question_start` intentionally omits `correctIndex`; results and scores are revealed only when the host locks the round.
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
   - `GEMINI_API_KEY` *(server-only; optional overrides: `GEMINI_IP_LIMIT`, `GEMINI_DAILY_LIMIT`)*

3. **Initialize Supabase**
   Run [`supabase/schema.sql`](supabase/schema.sql) and then [`supabase/seed.sql`](supabase/seed.sql) in the Supabase SQL Editor.

4. **Start the dev server**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

---

## Testing & Verification

```bash
npm test          # 25 unit tests (avatars, initials, scoring, teams, rate limits, bots, topics)
npx tsc --noEmit  # TypeScript check
npm run lint      # ESLint
npm run build     # Production build
```

---

## License

[MIT](LICENSE) — built by **Khaled Karam**.
