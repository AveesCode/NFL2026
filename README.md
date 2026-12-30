# NFL 2026 Prediction Challenge

Web app for teams and members to predict NFL playoff game scores. Picks lock at kickoff. Exact winner **and** exact score earns **5 points**.

## Stack

- Next.js (App Router) + TypeScript + Tailwind
- Postgres via Neon serverless driver (`@neondatabase/serverless`) — works on Vercel
- Cookie session after name + team join (no OAuth)
- Admin PIN (`ADMIN_PIN`) to enter final scores

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | **Yes** | Postgres connection string (Neon / Vercel Postgres). Tables + seed create on first request. |
| `ADMIN_PIN` | No | PIN for `/admin`. Default: `nfl2026` (change for any shared URL). |

Copy `.env.example` → `.env.local` for local development. On Vercel, set the same vars in Project → Settings → Environment Variables.

Session cookies use an httpOnly `nfl_challenge_session` token stored in Postgres (`players.session_token`). No separate cookie-signing secret is required for the MVP.

## Quick start (local)

1. Create a free [Neon](https://neon.tech) project (or any Postgres) and copy the connection string.
2. Configure env and run:

```bash
npm install
cp .env.example .env.local
# set DATABASE_URL=... and optionally ADMIN_PIN=...
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Demo flow

1. **Join** with your name and a team name
2. **Games** — enter away/home scores; locked games cannot be edited
3. **Admin** — enter the PIN and set final scores
4. **Leaderboard** — ranked by points (5 per exact hit)

Seeded schedule uses placeholder 2026 playoff slots (relative kickoff times on first DB init). Replace when the real bracket is known.

## Deploy on Vercel

See the checklist: ask your Project for `docs/vercel-deploy.md`, or follow:

1. Merge/deploy this branch from GitHub → [vercel.com/new](https://vercel.com/new) → import `AveesCode/NFL2026`
2. Add a **Neon** / **Postgres** store (Vercel Storage → Create Database → Neon) and link it so `DATABASE_URL` is set, **or** paste a Neon `DATABASE_URL` manually
3. Set `ADMIN_PIN` to a private value
4. Deploy — URL will be like `https://nfl2026-<team>.vercel.app` (or your custom domain)

## Scripts

| Command        | Purpose                  |
| -------------- | ------------------------ |
| `npm run dev`  | Local development server |
| `npm run build`| Production build         |
| `npm run start`| Run production build     |
| `npm run lint` | ESLint                   |

## Scoring (MVP)

Correct predicted winner **and** both scores match the final → **5 points**. Otherwise **0** for that game. Partial credit is out of scope for the MVP.
