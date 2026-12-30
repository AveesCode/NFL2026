import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { isLocked, scorePrediction } from "./scoring";
import type {
  ChallengeTeam,
  Game,
  GameWithPrediction,
  LeaderboardRow,
  Player,
  Prediction,
} from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "challenge.db");

let dbInstance: Database.Database | null = null;

function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

function seedGames(db: Database.Database) {
  const count = db.prepare("SELECT COUNT(*) AS c FROM games").get() as { c: number };
  if (count.c > 0) return;

  // Placeholder 2026 playoff slate — replace when real bracket is known.
  // Mix of locked (past kickoff) and open (future) for local demos.
  const now = Date.now();
  const hour = 60 * 60 * 1000;
  const day = 24 * hour;

  const rows: Array<{
    round_label: string;
    away_team: string;
    home_team: string;
    kickoff_at: string;
    away_score: number | null;
    home_score: number | null;
  }> = [
    {
      round_label: "Wild Card",
      away_team: "AFC #7 Seed",
      home_team: "AFC #2 Seed",
      kickoff_at: new Date(now - 2 * day).toISOString(),
      away_score: 17,
      home_score: 24,
    },
    {
      round_label: "Wild Card",
      away_team: "NFC #6 Seed",
      home_team: "NFC #3 Seed",
      kickoff_at: new Date(now - day).toISOString(),
      away_score: 28,
      home_score: 21,
    },
    {
      round_label: "Wild Card",
      away_team: "AFC #6 Seed",
      home_team: "AFC #3 Seed",
      kickoff_at: new Date(now + 2 * day).toISOString(),
      away_score: null,
      home_score: null,
    },
    {
      round_label: "Wild Card",
      away_team: "NFC #7 Seed",
      home_team: "NFC #2 Seed",
      kickoff_at: new Date(now + 2 * day + 4 * hour).toISOString(),
      away_score: null,
      home_score: null,
    },
    {
      round_label: "Divisional",
      away_team: "AFC Winner WC",
      home_team: "AFC #1 Seed",
      kickoff_at: new Date(now + 9 * day).toISOString(),
      away_score: null,
      home_score: null,
    },
    {
      round_label: "Divisional",
      away_team: "NFC Winner WC",
      home_team: "NFC #1 Seed",
      kickoff_at: new Date(now + 9 * day + 4 * hour).toISOString(),
      away_score: null,
      home_score: null,
    },
    {
      round_label: "Conference",
      away_team: "AFC Divisional Winner",
      home_team: "AFC Remaining",
      kickoff_at: new Date(now + 16 * day).toISOString(),
      away_score: null,
      home_score: null,
    },
    {
      round_label: "Conference",
      away_team: "NFC Divisional Winner",
      home_team: "NFC Remaining",
      kickoff_at: new Date(now + 16 * day + 4 * hour).toISOString(),
      away_score: null,
      home_score: null,
    },
    {
      round_label: "Super Bowl",
      away_team: "AFC Champion",
      home_team: "NFC Champion",
      kickoff_at: new Date(now + 30 * day).toISOString(),
      away_score: null,
      home_score: null,
    },
  ];

  const insert = db.prepare(
    `INSERT INTO games (round_label, away_team, home_team, kickoff_at, away_score, home_score)
     VALUES (@round_label, @away_team, @home_team, @kickoff_at, @away_score, @home_score)`,
  );

  const tx = db.transaction(() => {
    for (const row of rows) insert.run(row);
  });
  tx();
}

function migrate(db: Database.Database) {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      display_name TEXT NOT NULL,
      team_id INTEGER NOT NULL REFERENCES teams(id),
      session_token TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS games (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      round_label TEXT NOT NULL,
      away_team TEXT NOT NULL,
      home_team TEXT NOT NULL,
      kickoff_at TEXT NOT NULL,
      away_score INTEGER,
      home_score INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS predictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      player_id INTEGER NOT NULL REFERENCES players(id),
      game_id INTEGER NOT NULL REFERENCES games(id),
      away_score INTEGER NOT NULL,
      home_score INTEGER NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(player_id, game_id)
    );
  `);

  seedGames(db);
}

export function getDb(): Database.Database {
  if (dbInstance) return dbInstance;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  dbInstance = new Database(DB_PATH);
  dbInstance.pragma("journal_mode = WAL");
  migrate(dbInstance);
  return dbInstance;
}

export function findPlayerByToken(token: string): (Player & { team_name: string }) | null {
  const db = getDb();
  return (
    (db
      .prepare(
        `SELECT p.*, t.name AS team_name
         FROM players p JOIN teams t ON t.id = p.team_id
         WHERE p.session_token = ?`,
      )
      .get(token) as (Player & { team_name: string }) | undefined) ?? null
  );
}

export function joinChallenge(displayName: string, teamName: string): Player & { team_name: string } {
  const db = getDb();
  const name = displayName.trim();
  const team = teamName.trim();
  if (!name || !team) throw new Error("Name and team are required.");
  if (name.length > 60) throw new Error("Name is too long.");
  if (team.length > 60) throw new Error("Team name is too long.");

  const baseSlug = slugify(team) || "team";
  let slug = baseSlug;
  let existing = db.prepare("SELECT * FROM teams WHERE slug = ? OR name = ? COLLATE NOCASE").get(
    slug,
    team,
  ) as ChallengeTeam | undefined;

  if (!existing) {
    try {
      const info = db
        .prepare("INSERT INTO teams (name, slug) VALUES (?, ?)")
        .run(team, slug);
      existing = db.prepare("SELECT * FROM teams WHERE id = ?").get(info.lastInsertRowid) as ChallengeTeam;
    } catch {
      // Race / name collision — resolve by case-insensitive name
      existing = db
        .prepare("SELECT * FROM teams WHERE name = ? COLLATE NOCASE")
        .get(team) as ChallengeTeam | undefined;
      if (!existing) {
        slug = `${baseSlug}-${randomUUID().slice(0, 6)}`;
        const info = db.prepare("INSERT INTO teams (name, slug) VALUES (?, ?)").run(team, slug);
        existing = db.prepare("SELECT * FROM teams WHERE id = ?").get(info.lastInsertRowid) as ChallengeTeam;
      }
    }
  }

  const token = randomUUID();
  db.prepare(
    "INSERT INTO players (display_name, team_id, session_token) VALUES (?, ?, ?)",
  ).run(name, existing.id, token);

  return findPlayerByToken(token)!;
}

export function listGamesWithPredictions(playerId: number | null): GameWithPrediction[] {
  const db = getDb();
  const games = db
    .prepare("SELECT * FROM games ORDER BY kickoff_at ASC, id ASC")
    .all() as Game[];

  const predStmt = db.prepare(
    "SELECT * FROM predictions WHERE player_id = ? AND game_id = ?",
  );

  return games.map((game) => {
    const prediction = playerId
      ? ((predStmt.get(playerId, game.id) as Prediction | undefined) ?? null)
      : null;
    const locked = isLocked(game.kickoff_at);
    const points_earned = prediction
      ? scorePrediction(
          prediction.away_score,
          prediction.home_score,
          game.away_score,
          game.home_score,
        )
      : null;
    return { ...game, locked, prediction, points_earned };
  });
}

export function upsertPrediction(
  playerId: number,
  gameId: number,
  awayScore: number,
  homeScore: number,
): Prediction {
  const db = getDb();
  const game = db.prepare("SELECT * FROM games WHERE id = ?").get(gameId) as Game | undefined;
  if (!game) throw new Error("Game not found.");
  if (isLocked(game.kickoff_at)) throw new Error("This game is locked — kickoff has passed.");
  if (!Number.isInteger(awayScore) || !Number.isInteger(homeScore)) {
    throw new Error("Scores must be whole numbers.");
  }
  if (awayScore < 0 || homeScore < 0 || awayScore > 99 || homeScore > 99) {
    throw new Error("Scores must be between 0 and 99.");
  }

  db.prepare(
    `INSERT INTO predictions (player_id, game_id, away_score, home_score, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(player_id, game_id) DO UPDATE SET
       away_score = excluded.away_score,
       home_score = excluded.home_score,
       updated_at = datetime('now')`,
  ).run(playerId, gameId, awayScore, homeScore);

  return db
    .prepare("SELECT * FROM predictions WHERE player_id = ? AND game_id = ?")
    .get(playerId, gameId) as Prediction;
}

export function setGameResult(
  gameId: number,
  awayScore: number,
  homeScore: number,
): Game {
  const db = getDb();
  if (!Number.isInteger(awayScore) || !Number.isInteger(homeScore)) {
    throw new Error("Scores must be whole numbers.");
  }
  if (awayScore < 0 || homeScore < 0 || awayScore > 99 || homeScore > 99) {
    throw new Error("Scores must be between 0 and 99.");
  }

  const info = db
    .prepare("UPDATE games SET away_score = ?, home_score = ? WHERE id = ?")
    .run(awayScore, homeScore, gameId);
  if (info.changes === 0) throw new Error("Game not found.");

  return db.prepare("SELECT * FROM games WHERE id = ?").get(gameId) as Game;
}

export function clearGameResult(gameId: number): Game {
  const db = getDb();
  const info = db
    .prepare("UPDATE games SET away_score = NULL, home_score = NULL WHERE id = ?")
    .run(gameId);
  if (info.changes === 0) throw new Error("Game not found.");
  return db.prepare("SELECT * FROM games WHERE id = ?").get(gameId) as Game;
}

export function listGames(): Game[] {
  return getDb()
    .prepare("SELECT * FROM games ORDER BY kickoff_at ASC, id ASC")
    .all() as Game[];
}

export function getLeaderboard(): LeaderboardRow[] {
  const db = getDb();
  const players = db
    .prepare(
      `SELECT p.id AS player_id, p.display_name, t.name AS team_name
       FROM players p JOIN teams t ON t.id = p.team_id
       ORDER BY p.display_name COLLATE NOCASE`,
    )
    .all() as Array<{ player_id: number; display_name: string; team_name: string }>;

  const preds = db
    .prepare(
      `SELECT pr.player_id, pr.away_score AS pred_away, pr.home_score AS pred_home,
              g.away_score AS actual_away, g.home_score AS actual_home
       FROM predictions pr
       JOIN games g ON g.id = pr.game_id`,
    )
    .all() as Array<{
    player_id: number;
    pred_away: number;
    pred_home: number;
    actual_away: number | null;
    actual_home: number | null;
  }>;

  const byPlayer = new Map<number, { points: number; correct_count: number; prediction_count: number }>();
  for (const p of players) {
    byPlayer.set(p.player_id, { points: 0, correct_count: 0, prediction_count: 0 });
  }
  for (const row of preds) {
    const agg = byPlayer.get(row.player_id);
    if (!agg) continue;
    agg.prediction_count += 1;
    const pts = scorePrediction(
      row.pred_away,
      row.pred_home,
      row.actual_away,
      row.actual_home,
    );
    if (pts !== null) {
      agg.points += pts;
      if (pts > 0) agg.correct_count += 1;
    }
  }

  return players
    .map((p) => {
      const agg = byPlayer.get(p.player_id)!;
      return { ...p, ...agg };
    })
    .sort((a, b) => b.points - a.points || b.correct_count - a.correct_count || a.display_name.localeCompare(b.display_name));
}
