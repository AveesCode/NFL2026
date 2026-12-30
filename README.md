# NFL 2026 Prediction Challenge

Web app for teams and members to predict NFL playoff game scores. Picks lock at kickoff. Exact winner **and** exact score earns **5 points**.

## Stack

- Next.js (App Router) + TypeScript + Tailwind
- SQLite (`better-sqlite3`) in `data/challenge.db`
- Cookie session after name + team join (no OAuth)
- Admin PIN (`ADMIN_PIN`, default `nfl2026`) to enter final scores

## Quick start

```bash
npm install
cp .env.example .env.local   # optional
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Demo flow

1. **Join** with your name and a team name
2. **Games** — enter away/home scores; locked games cannot be edited
3. **Admin** — enter the PIN and set final scores
4. **Leaderboard** — ranked by points (5 per exact hit)

Seeded schedule uses placeholder 2026 playoff slots (relative kickoff times). Replace when the real bracket is known.

## Scripts

| Command         | Purpose                  |
| --------------- | ------------------------ |
| `npm run dev`   | Local development server |
| `npm run build` | Production build         |
| `npm run start` | Run production build     |
| `npm run lint`  | ESLint                   |

Reset local data by deleting `data/challenge.db` (reseeds on next request).

## Scoring (MVP)

Correct predicted winner **and** both scores match the final → **5 points**. Otherwise **0** for that game. Partial credit is intentionally out of scope for the MVP.
