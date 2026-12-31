# NFL 2026 Prediction Challenge

Web app for teams and members to predict NFL playoff game scores. Picks lock at kickoff. Exact winner **and** exact score earns **5 points**.

## Stack

- Next.js (App Router) + TypeScript + Tailwind
- Postgres via Neon serverless driver (`@neondatabase/serverless`) — works on Vercel
- Participant auth: **registration code** (admin-issued) + email + 6-digit login PIN (bcrypt-hashed). Company-only challenge — no Resend required.
- Admin PIN (`ADMIN_PIN`) for schedule/scores, registration codes, and participant tools

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | **Yes** | Postgres connection string (Neon / Vercel Postgres). Tables create on first request (no demo game seed). |
| `ADMIN_PIN` | No | PIN for `/admin` (schedule sync, scores, registration codes, participants). Default: `nfl2026` (change for any shared URL). |
| `CRON_SECRET` | For cron | Bearer token for `GET`/`POST` `/api/cron/sync-schedule`. Set in Vercel so daily cron can run. |
| `AUTH_PEPPER` | Optional | Extra server-side pepper mixed into PIN/OTP hashes. Generate once; store only in Vercel. |
| `RESEND_*` / `AUTH_DELIVERY` | Optional | **Not required.** Left for optional best-effort PIN email only; onboarding does not depend on Resend. |

Copy `.env.example` → `.env.local` for local development. On Vercel, set the same vars in Project → Settings → Environment Variables.

Session cookies use an httpOnly `nfl_challenge_session` token stored in Postgres (`players.session_token`). **Self-register requires a valid unused registration code** from admin, plus email + name + team → login PIN shown once.

## Quick start (local)

1. Create a free [Neon](https://neon.tech) project (or any Postgres) and copy the connection string.
2. Configure env and run (**no email provider needed**):

```bash
npm install
cp .env.example .env.local
# set DATABASE_URL (+ ADMIN_PIN if you want)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Demo flow (company challenge)

1. **Admin** (`/admin`) — generate a registration code → copy it  
2. **Join → Register** — enter code + email + name + team → save 6-digit PIN on screen → Games  
3. **Log in** later with email + PIN; admin can also **Add participant** or **Reset login PIN**  
4. **Leaderboard** — ranked by points (5 per exact hit)

There is **no demo seed**. The games list stays empty until nflverse publishes 2026-season playoff rows (Jan–Feb **2027**). Use **Admin → Sync schedule & scores** (or the daily cron) to upsert matchups/kickoffs, auto-fill finished scores when DB scores are empty, and **remove any leftover placeholder** rows (`external_game_id` null).

## Deploy on Vercel

See the checklist: ask your Project for `docs/vercel-deploy.md`, or follow:

1. Merge/deploy this branch from GitHub → [vercel.com/new](https://vercel.com/new) → import `AveesCode/NFL2026`
2. Add a **Neon** / **Postgres** store (Vercel Storage → Create Database → Neon) and link it so `DATABASE_URL` is set, **or** paste a Neon `DATABASE_URL` manually
3. Set `ADMIN_PIN` to a private value
4. Set `CRON_SECRET` to a long random string (enables daily schedule sync at 15:00 UTC)
5. Optional: set `AUTH_PEPPER`
6. Deploy — URL will be like `https://nfl-2026-supersolar.vercel.app` (or your custom domain)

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
