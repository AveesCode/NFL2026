# NFL 2026 Prediction Challenge

Web app for teams and members to predict NFL playoff game scores. Picks lock at kickoff. Exact winner **and** exact score earns **5 points**.

## Stack

- Next.js (App Router) + TypeScript + Tailwind
- Postgres via Neon serverless driver (`@neondatabase/serverless`) — works on Vercel
- Participant auth: email OTP (Resend) + 6-digit login PIN (bcrypt-hashed); httpOnly session cookie after login
- Admin PIN (`ADMIN_PIN`) for schedule/scores and participant tools

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | **Yes** | Postgres connection string (Neon / Vercel Postgres). Tables create on first request (no demo game seed). |
| `ADMIN_PIN` | No | PIN for `/admin` (schedule sync, scores, edit/delete participants). Default: `nfl2026` (change for any shared URL). |
| `CRON_SECRET` | For cron | Bearer token for `GET`/`POST` `/api/cron/sync-schedule`. Set in Vercel so daily cron can run. |
| `RESEND_API_KEY` | **For auth** | Resend API key for verification codes and PIN delivery emails. |
| `EMAIL_FROM` | **For auth** | From-address (e.g. `NFL Challenge <onboarding@resend.dev>` while testing, or a verified domain). |
| `AUTH_PEPPER` | Optional | Extra server-side pepper mixed into PIN/OTP hashes. Generate once; store only in Vercel. |

Copy `.env.example` → `.env.local` for local development. On Vercel, set the same vars in Project → Settings → Environment Variables.

Session cookies use an httpOnly `nfl_challenge_session` token stored in Postgres (`players.session_token`). Cookie-era players (no email/PIN) keep working until they leave; **new** registrations require verified email + PIN.

## Quick start (local)

1. Create a free [Neon](https://neon.tech) project (or any Postgres) and copy the connection string.
2. Create a free [Resend](https://resend.com) account and API key (see Resend setup below).
3. Configure env and run:

```bash
npm install
cp .env.example .env.local
# set DATABASE_URL, RESEND_API_KEY, EMAIL_FROM, optionally ADMIN_PIN / AUTH_PEPPER
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Demo flow

1. **Join** — register with email → OTP → save 6-digit PIN (also emailed); or **Log in** with email + PIN
2. **Games** — enter away/home scores; locked games cannot be edited
3. **Admin** — sync schedule & scores; manage participants (change team / delete); override finals
4. **Leaderboard** — ranked by points (5 per exact hit)

There is **no demo seed**. The games list stays empty until nflverse publishes 2026-season playoff rows (Jan–Feb **2027**). Use **Admin → Sync schedule & scores** (or the daily cron) to upsert matchups/kickoffs, auto-fill finished scores when DB scores are empty, and **remove any leftover placeholder** rows (`external_game_id` null).

## Resend setup (participant email)

1. Sign up at [resend.com](https://resend.com) and create an API key.
2. For early testing, set `EMAIL_FROM` to something like `NFL Challenge <onboarding@resend.dev>` (Resend’s shared sender; may only deliver to your own signup email).
3. For production, add and verify your domain in Resend, then set `EMAIL_FROM` to an address on that domain (e.g. `NFL Challenge <noreply@yourdomain.com>`).
4. In Vercel → Project → Settings → Environment Variables, add:
   - `RESEND_API_KEY` = your API key
   - `EMAIL_FROM` = the from-address above
   - Optional: `AUTH_PEPPER` = a long random string
5. Redeploy so serverless functions pick up the new env vars.

## Deploy on Vercel

See the checklist: ask your Project for `docs/vercel-deploy.md`, or follow:

1. Merge/deploy this branch from GitHub → [vercel.com/new](https://vercel.com/new) → import `AveesCode/NFL2026`
2. Add a **Neon** / **Postgres** store (Vercel Storage → Create Database → Neon) and link it so `DATABASE_URL` is set, **or** paste a Neon `DATABASE_URL` manually
3. Set `ADMIN_PIN` to a private value
4. Set `CRON_SECRET` to a long random string (enables daily schedule sync at 15:00 UTC)
5. Set `RESEND_API_KEY` and `EMAIL_FROM` (required for register / reset PIN)
6. Optional: set `AUTH_PEPPER`
7. Deploy — URL will be like `https://nfl2026-<team>.vercel.app` (or your custom domain)

### Schedule & score sync in production

- **Admin UI:** open `/admin`, enter `ADMIN_PIN`, click **Sync schedule & scores**.
- **Cron:** Vercel Cron hits `GET /api/cron/sync-schedule` daily (`0 15 * * *` UTC) with `Authorization: Bearer $CRON_SECRET`.
- **Manual curl:**

```bash
curl -X POST "https://nfl-2026-omega.vercel.app/api/cron/sync-schedule" \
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
