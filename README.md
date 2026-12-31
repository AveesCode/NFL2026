# NFL 2026 Prediction Challenge

Web app for teams and members to predict NFL playoff game scores. Picks lock at kickoff. Exact winner **and** exact score earns **5 points**.

## Stack

- Next.js (App Router) + TypeScript + Tailwind
- Postgres via Neon serverless driver (`@neondatabase/serverless`) — works on Vercel
- Participant auth: email identity + 6-digit login PIN (bcrypt-hashed); OTP/PIN shown on screen; Resend email optional
- Admin PIN (`ADMIN_PIN`) for schedule/scores and participant tools

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | **Yes** | Postgres connection string (Neon / Vercel Postgres). Tables create on first request (no demo game seed). |
| `ADMIN_PIN` | No | PIN for `/admin` (schedule sync, scores, edit/delete participants). Default: `nfl2026` (change for any shared URL). |
| `CRON_SECRET` | For cron | Bearer token for `GET`/`POST` `/api/cron/sync-schedule`. Set in Vercel so daily cron can run. |
| `AUTH_DELIVERY` | No | `auto` (default) = try Resend then fall back to on-screen codes; `screen` = never send email. |
| `RESEND_API_KEY` | Optional | Resend API key. If missing/fails, OTP and PIN still appear in the UI. |
| `EMAIL_FROM` | Optional | Resend from-address on a **verified custom domain** (free domains like gmail.com cannot be used as FROM). |
| `AUTH_PEPPER` | Optional | Extra server-side pepper mixed into PIN/OTP hashes. Generate once; store only in Vercel. |

Copy `.env.example` → `.env.local` for local development. On Vercel, set the same vars in Project → Settings → Environment Variables.

Session cookies use an httpOnly `nfl_challenge_session` token stored in Postgres (`players.session_token`). Cookie-era players (no email/PIN) keep working until they leave; **new** registrations require email + OTP + PIN (OTP can be on-screen only).

## Quick start (local)

1. Create a free [Neon](https://neon.tech) project (or any Postgres) and copy the connection string.
2. Configure env and run (**Resend not required**):

```bash
npm install
cp .env.example .env.local
# set DATABASE_URL; leave RESEND_API_KEY empty (or AUTH_DELIVERY=screen)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Demo flow (no email)

1. **Join** — register with any email → OTP shown on screen → enter it → save 6-digit PIN on screen → Games
2. **Log in** later with email + PIN; **Reset PIN** also shows OTP on screen when email is unavailable
3. **Admin** — sync schedule & scores; manage participants (change team / delete); override finals
4. **Leaderboard** — ranked by points (5 per exact hit)

There is **no demo seed**. The games list stays empty until nflverse publishes 2026-season playoff rows (Jan–Feb **2027**). Use **Admin → Sync schedule & scores** (or the daily cron) to upsert matchups/kickoffs, auto-fill finished scores when DB scores are empty, and **remove any leftover placeholder** rows (`external_game_id` null).

## Resend setup (optional email delivery)

Register/reset **always succeed** without email. Resend only adds inbox delivery when it works.

1. Sign up at [resend.com](https://resend.com) and create an API key.
2. **You cannot verify free domains** (gmail.com, yahoo.com, etc.) as a FROM address. Use Resend’s `onboarding@resend.dev` for limited testing, or add/verify **your own custom domain**.
3. Set `EMAIL_FROM` to that verified address (e.g. `NFL Challenge <noreply@yourdomain.com>`).
4. Vercel env: `RESEND_API_KEY`, `EMAIL_FROM`. To force screen-only: `AUTH_DELIVERY=screen` (or omit Resend keys).
5. If Resend returns domain errors, the UI still shows OTP/PIN with “Email not sent — copy this code”.

## Deploy on Vercel

See the checklist: ask your Project for `docs/vercel-deploy.md`, or follow:

1. Merge/deploy this branch from GitHub → [vercel.com/new](https://vercel.com/new) → import `AveesCode/NFL2026`
2. Add a **Neon** / **Postgres** store (Vercel Storage → Create Database → Neon) and link it so `DATABASE_URL` is set, **or** paste a Neon `DATABASE_URL` manually
3. Set `ADMIN_PIN` to a private value
4. Set `CRON_SECRET` to a long random string (enables daily schedule sync at 15:00 UTC)
5. Optional: `RESEND_API_KEY` + `EMAIL_FROM` (verified custom domain) for inbox delivery; or `AUTH_DELIVERY=screen`
6. Optional: set `AUTH_PEPPER`
7. Deploy — URL will be like `https://nfl-2026-supersolar.vercel.app` (or your custom domain)

### Schedule & score sync in production

- **Admin UI:** open `/admin`, enter `ADMIN_PIN`, click **Sync schedule & scores**.
- **Cron:** Vercel Cron hits `GET /api/cron/sync-schedule` daily (`0 15 * * *` UTC) with `Authorization: Bearer $CRON_SECRET`.
- **Manual curl:**

```bash
curl -X POST "https://nfl-2026-supersolar.vercel.app/api/cron/sync-schedule" \
  -H "Authorization: Bearer $CRON_SECRET"
```

Until nflverse has 2026 playoff rows, sync clears placeholder games and leaves an empty schedule. **Finished** games (both scores present in the feed) auto-fill when DB scores are empty. In-progress / not-yet-played games leave scores null. Admin overrides are preserved; clear a result then sync to re-pull from the feed.

### Clearing a wrong prod schedule

After this change is deployed: open `/admin` → **Sync schedule & scores**. That deletes every game without an `external_game_id` (and its predictions). No SQL required. Optional one-time SQL if you cannot deploy yet:

```sql
DELETE FROM predictions WHERE game_id IN (SELECT id FROM games WHERE external_game_id IS NULL);
DELETE FROM games WHERE external_game_id IS NULL;
```

## Data attribution

Playoff schedule rows come from [nflverse](https://github.com/nflverse/nflverse-data) / [Lee Sharpe nfldata](https://github.com/leesharpe/nfldata), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Scripts

| Command        | Purpose                  |
| -------------- | ------------------------ |
| `npm run dev`  | Local development server |
| `npm run build`| Production build         |
| `npm run start`| Run production build     |
| `npm run lint` | ESLint                   |

## Scoring (MVP)

Correct predicted winner **and** both scores match the final → **5 points**. Otherwise **0** for that game. Partial credit is out of scope for the MVP. Picks lock at kickoff (`kickoff_at` in Postgres).
