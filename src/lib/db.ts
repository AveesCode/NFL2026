import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import { fetchNflversePlayoffSchedule, PLAYOFF_SEASON } from "./nflverse";
import { isLocked, scorePrediction } from "./scoring";
import type {
  AdminPlayerRow,
  AuthChallenge,
  ChallengeTeam,
  Game,
  GameWithPrediction,
  LeaderboardRow,
  Player,
  Prediction,
  RegistrationCode,
  ScheduleSyncResult,
} from "./types";
import { generateRegistrationCode, normalizeRegistrationCode } from "./registration-code";

type Sql = NeonQueryFunction<false, false>;

let sqlInstance: Sql | null = null;
let schemaReady: Promise<void> | null = null;

function isLocalPostgresUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.hostname === "localhost" || u.hostname === "127.0.0.1";
  } catch {
    return /@localhost\b|@127\.0\.0\.1\b/.test(url);
  }
}

function getSql(): Sql {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Add a Postgres connection string (Neon / Vercel Postgres) to .env.local or Vercel env vars.",
    );
  }
  if (!sqlInstance) {
    if (isLocalPostgresUrl(url)) {
      // Dynamic import path kept out of the Neon production graph.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { createPgTaggedSql } = require("./db-local-pg") as typeof import("./db-local-pg");
      sqlInstance = createPgTaggedSql(url);
    } else {
      sqlInstance = neon(url);
    }
  }
  return sqlInstance;
}

/** Test helper: drop cached client/schema so a fresh DATABASE_URL is picked up. */
export function resetDbClientForTests() {
  sqlInstance = null;
  schemaReady = null;
}

function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

function asIso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapGame(row: Record<string, unknown>): Game {
  return {
    id: Number(row.id),
    round_label: String(row.round_label),
    away_team: String(row.away_team),
    home_team: String(row.home_team),
    kickoff_at: asIso(row.kickoff_at as string | Date),
    away_score: row.away_score === null || row.away_score === undefined ? null : Number(row.away_score),
    home_score: row.home_score === null || row.home_score === undefined ? null : Number(row.home_score),
    external_game_id:
      row.external_game_id === null || row.external_game_id === undefined
        ? null
        : String(row.external_game_id),
    created_at: asIso(row.created_at as string | Date),
  };
}

function mapPrediction(row: Record<string, unknown>): Prediction {
  return {
    id: Number(row.id),
    player_id: Number(row.player_id),
    game_id: Number(row.game_id),
    away_score: Number(row.away_score),
    home_score: Number(row.home_score),
    updated_at: asIso(row.updated_at as string | Date),
  };
}

/** Delete demo/manual rows that were never linked to nflverse (and their predictions). */
async function removePlaceholderGames(sql: Sql): Promise<number> {
  const ids = await sql`
    SELECT id FROM games WHERE external_game_id IS NULL
  `;
  if (ids.length === 0) return 0;
  await sql`
    DELETE FROM predictions
    WHERE game_id IN (SELECT id FROM games WHERE external_game_id IS NULL)
  `;
  await sql`DELETE FROM games WHERE external_game_id IS NULL`;
  return ids.length;
}

async function migrate(sql: Sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS teams (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS players (
      id SERIAL PRIMARY KEY,
      display_name TEXT NOT NULL,
      team_id INTEGER NOT NULL REFERENCES teams(id),
      session_token TEXT NOT NULL UNIQUE,
      email TEXT UNIQUE,
      pin_hash TEXT,
      contact_verified_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  // Soft cutover: existing cookie-era rows keep null email/pin; new registers require them.
  await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS email TEXT`;
  await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS pin_hash TEXT`;
  await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS contact_verified_at TIMESTAMPTZ`;
  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS players_email_uidx
    ON players (email)
    WHERE email IS NOT NULL
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS auth_challenges (
      id SERIAL PRIMARY KEY,
      channel TEXT NOT NULL,
      destination TEXT NOT NULL,
      purpose TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      consumed_at TIMESTAMPTZ,
      attempt_count INTEGER NOT NULL DEFAULT 0,
      meta_json TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS auth_challenges_dest_purpose_idx
    ON auth_challenges (destination, purpose, created_at DESC)
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS auth_rate_events (
      id SERIAL PRIMARY KEY,
      bucket_key TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS auth_rate_events_bucket_idx
    ON auth_rate_events (bucket_key, created_at DESC)
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS games (
      id SERIAL PRIMARY KEY,
      round_label TEXT NOT NULL,
      away_team TEXT NOT NULL,
      home_team TEXT NOT NULL,
      kickoff_at TIMESTAMPTZ NOT NULL,
      away_score INTEGER,
      home_score INTEGER,
      external_game_id TEXT UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  // Existing DBs created before schedule sync: add column if missing.
  await sql`ALTER TABLE games ADD COLUMN IF NOT EXISTS external_game_id TEXT`;
  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS games_external_game_id_uidx
    ON games (external_game_id)
    WHERE external_game_id IS NOT NULL
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS predictions (
      id SERIAL PRIMARY KEY,
      player_id INTEGER NOT NULL REFERENCES players(id),
      game_id INTEGER NOT NULL REFERENCES games(id),
      away_score INTEGER NOT NULL,
      home_score INTEGER NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (player_id, game_id)
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS registration_codes (
      id SERIAL PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      label TEXT,
      max_uses INTEGER NOT NULL DEFAULT 1,
      use_count INTEGER NOT NULL DEFAULT 0,
      expires_at TIMESTAMPTZ,
      revoked_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_used_at TIMESTAMPTZ
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS registration_codes_active_idx
    ON registration_codes (revoked_at, expires_at, use_count, max_uses)
  `;
  // No demo seed — schedule comes only from nflverse sync.
}

function mapRegistrationCode(row: Record<string, unknown>): RegistrationCode {
  const maxUses = Number(row.max_uses);
  const useCount = Number(row.use_count);
  const expiresAt =
    row.expires_at == null ? null : asIso(row.expires_at as string | Date);
  const revokedAt =
    row.revoked_at == null ? null : asIso(row.revoked_at as string | Date);
  const expired = expiresAt != null && new Date(expiresAt).getTime() <= Date.now();
  const active = revokedAt == null && !expired && useCount < maxUses;
  return {
    id: Number(row.id),
    code: String(row.code),
    label: row.label == null ? null : String(row.label),
    max_uses: maxUses,
    use_count: useCount,
    expires_at: expiresAt,
    revoked_at: revokedAt,
    created_at: asIso(row.created_at as string | Date),
    last_used_at:
      row.last_used_at == null ? null : asIso(row.last_used_at as string | Date),
    active,
  };
}

export async function ensureDb(): Promise<Sql> {
  const sql = getSql();
  if (!schemaReady) {
    schemaReady = migrate(sql).catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  await schemaReady;
  return sql;
}

function mapPlayerRow(row: Record<string, unknown>): Player & { team_name: string } {
  return {
    id: Number(row.id),
    display_name: String(row.display_name),
    team_id: Number(row.team_id),
    session_token: String(row.session_token),
    email: row.email == null ? null : String(row.email),
    pin_hash: row.pin_hash == null ? null : String(row.pin_hash),
    contact_verified_at:
      row.contact_verified_at == null
        ? null
        : asIso(row.contact_verified_at as string | Date),
    created_at: asIso(row.created_at as string | Date),
    team_name: String(row.team_name),
  };
}

export async function findPlayerByToken(
  token: string,
): Promise<(Player & { team_name: string }) | null> {
  const sql = await ensureDb();
  const rows = await sql`
    SELECT p.id, p.display_name, p.team_id, p.session_token, p.email, p.pin_hash,
           p.contact_verified_at, p.created_at, COALESCE(t.name, '') AS team_name
    FROM players p
    LEFT JOIN teams t ON t.id = p.team_id
    WHERE p.session_token = ${token}
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return null;
  return mapPlayerRow(row as Record<string, unknown>);
}

function normalizeEmailKey(value: string): string {
  return String(value ?? "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim()
    .toLowerCase();
}

export async function findPlayerByEmail(
  email: string,
): Promise<(Player & { team_name: string }) | null> {
  const sql = await ensureDb();
  const normalized = normalizeEmailKey(email);
  // Case-insensitive match; LEFT JOIN so a missing team row cannot hide the player.
  const rows = await sql`
    SELECT p.id, p.display_name, p.team_id, p.session_token, p.email, p.pin_hash,
           p.contact_verified_at, p.created_at, COALESCE(t.name, '') AS team_name
    FROM players p
    LEFT JOIN teams t ON t.id = p.team_id
    WHERE p.email IS NOT NULL AND LOWER(p.email) = ${normalized}
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return null;
  return mapPlayerRow(row as Record<string, unknown>);
}

async function findOrCreateTeam(sql: Sql, teamName: string): Promise<ChallengeTeam> {
  const team = teamName.trim();
  if (!team) throw new Error("Team name is required.");
  if (team.length > 60) throw new Error("Team name is too long.");

  const baseSlug = slugify(team) || "team";
  let slug = baseSlug;

  let existingRows = await sql`
    SELECT id, name, slug, created_at FROM teams
    WHERE slug = ${slug} OR LOWER(name) = LOWER(${team})
    LIMIT 1
  `;
  let existing = existingRows[0] as ChallengeTeam | undefined;

  if (!existing) {
    try {
      const inserted = await sql`
        INSERT INTO teams (name, slug)
        VALUES (${team}, ${slug})
        RETURNING id, name, slug, created_at
      `;
      existing = inserted[0] as ChallengeTeam;
    } catch {
      existingRows = await sql`
        SELECT id, name, slug, created_at FROM teams
        WHERE LOWER(name) = LOWER(${team})
        LIMIT 1
      `;
      existing = existingRows[0] as ChallengeTeam | undefined;
      if (!existing) {
        slug = `${baseSlug}-${randomUUID().slice(0, 6)}`;
        const inserted = await sql`
          INSERT INTO teams (name, slug)
          VALUES (${team}, ${slug})
          RETURNING id, name, slug, created_at
        `;
        existing = inserted[0] as ChallengeTeam;
      }
    }
  }

  if (!existing) throw new Error("Could not create or find team.");
  return {
    id: Number(existing.id),
    name: String(existing.name),
    slug: String(existing.slug),
    created_at: asIso(existing.created_at as string | Date),
  };
}

/** @deprecated Cookie-only join — kept for reference; public registration uses registerVerifiedPlayer. */
export async function joinChallenge(
  displayName: string,
  teamName: string,
): Promise<Player & { team_name: string }> {
  const sql = await ensureDb();
  const name = displayName.trim();
  if (!name) throw new Error("Name is required.");
  if (name.length > 60) throw new Error("Name is too long.");

  const team = await findOrCreateTeam(sql, teamName);
  const token = randomUUID();
  await sql`
    INSERT INTO players (display_name, team_id, session_token)
    VALUES (${name}, ${team.id}, ${token})
  `;

  const player = await findPlayerByToken(token);
  if (!player) throw new Error("Join succeeded but session lookup failed.");
  return player;
}

export async function registerVerifiedPlayer(params: {
  email: string;
  displayName: string;
  teamName: string;
  pinHash: string;
}): Promise<Player & { team_name: string }> {
  const sql = await ensureDb();
  const name = params.displayName.trim();
  const email = normalizeEmailKey(params.email);
  if (!name) throw new Error("Name is required.");
  if (name.length > 60) throw new Error("Name is too long.");

  const existing = await findPlayerByEmail(email);
  if (existing?.pin_hash) {
    throw new Error("That email is already registered. Log in with your PIN.");
  }

  const team = await findOrCreateTeam(sql, params.teamName);
  const token = randomUUID();

  // Soft cutover: claim an email row that never received a PIN (should be rare).
  if (existing && !existing.pin_hash) {
    const updated = await sql`
      UPDATE players
      SET display_name = ${name},
          team_id = ${team.id},
          session_token = ${token},
          email = ${email},
          pin_hash = ${params.pinHash},
          contact_verified_at = NOW()
      WHERE id = ${existing.id}
      RETURNING email, pin_hash
    `;
    const row = updated[0] as { email?: string; pin_hash?: string } | undefined;
    if (!row?.email || !row?.pin_hash) {
      throw new Error("Registration update did not persist email and PIN.");
    }
  } else {
    try {
      const inserted = await sql`
        INSERT INTO players (display_name, team_id, session_token, email, pin_hash, contact_verified_at)
        VALUES (${name}, ${team.id}, ${token}, ${email}, ${params.pinHash}, NOW())
        RETURNING email, pin_hash
      `;
      const row = inserted[0] as { email?: string; pin_hash?: string } | undefined;
      if (!row?.email || !row?.pin_hash) {
        throw new Error("Registration insert did not persist email and PIN.");
      }
    } catch (e) {
      if (e instanceof Error && e.message.includes("did not persist")) throw e;
      throw new Error("That email is already registered. Log in with your PIN.");
    }
  }

  const player = await findPlayerByToken(token);
  if (!player) throw new Error("Registration succeeded but session lookup failed.");
  if (!player.email || normalizeEmailKey(player.email) !== email) {
    throw new Error("Registration saved but email lookup key mismatch.");
  }
  return player;
}

export async function rotatePlayerSession(playerId: number): Promise<string> {
  const sql = await ensureDb();
  const token = randomUUID();
  await sql`
    UPDATE players SET session_token = ${token} WHERE id = ${playerId}
  `;
  return token;
}

export async function updatePlayerPinHash(playerId: number, pinHash: string): Promise<void> {
  const sql = await ensureDb();
  await sql`
    UPDATE players
    SET pin_hash = ${pinHash}, contact_verified_at = COALESCE(contact_verified_at, NOW())
    WHERE id = ${playerId}
  `;
}

export async function createAuthChallenge(params: {
  channel: string;
  destination: string;
  purpose: string;
  codeHash: string;
  expiresAt: string;
  meta: Record<string, string> | null;
}): Promise<void> {
  const sql = await ensureDb();
  const metaJson = params.meta ? JSON.stringify(params.meta) : null;
  // Invalidate prior open challenges for same destination+purpose.
  await sql`
    UPDATE auth_challenges
    SET consumed_at = NOW()
    WHERE destination = ${params.destination}
      AND purpose = ${params.purpose}
      AND consumed_at IS NULL
  `;
  await sql`
    INSERT INTO auth_challenges
      (channel, destination, purpose, code_hash, expires_at, meta_json)
    VALUES (
      ${params.channel},
      ${params.destination},
      ${params.purpose},
      ${params.codeHash},
      ${params.expiresAt},
      ${metaJson}
    )
  `;
}

function parseMeta(raw: unknown): Record<string, string> | null {
  if (raw == null) return null;
  try {
    const parsed = JSON.parse(String(raw)) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  } catch {
    return null;
  }
}

export async function findOpenAuthChallenge(
  destination: string,
  purpose: string,
): Promise<AuthChallenge | null> {
  const sql = await ensureDb();
  const rows = await sql`
    SELECT * FROM auth_challenges
    WHERE destination = ${destination}
      AND purpose = ${purpose}
      AND consumed_at IS NULL
    ORDER BY created_at DESC
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return null;
  return {
    id: Number(row.id),
    channel: String(row.channel),
    destination: String(row.destination),
    purpose: String(row.purpose),
    code_hash: String(row.code_hash),
    expires_at: asIso(row.expires_at as string | Date),
    consumed_at:
      row.consumed_at == null ? null : asIso(row.consumed_at as string | Date),
    attempt_count: Number(row.attempt_count),
    meta: parseMeta(row.meta_json),
    created_at: asIso(row.created_at as string | Date),
  };
}

export async function incrementChallengeAttempts(id: number): Promise<void> {
  const sql = await ensureDb();
  await sql`
    UPDATE auth_challenges SET attempt_count = attempt_count + 1 WHERE id = ${id}
  `;
}

export async function consumeAuthChallenge(id: number): Promise<void> {
  const sql = await ensureDb();
  await sql`
    UPDATE auth_challenges SET consumed_at = NOW() WHERE id = ${id}
  `;
}

/**
 * Atomically claim an open challenge. Returns false if another request already consumed it
 * (prevents double-submit races that issue two different PINs).
 */
export async function tryConsumeAuthChallenge(id: number): Promise<boolean> {
  const sql = await ensureDb();
  const rows = await sql`
    UPDATE auth_challenges
    SET consumed_at = NOW()
    WHERE id = ${id} AND consumed_at IS NULL
    RETURNING id
  `;
  return rows.length > 0;
}

export async function recordRateEvent(bucketKey: string): Promise<void> {
  const sql = await ensureDb();
  await sql`
    INSERT INTO auth_rate_events (bucket_key) VALUES (${bucketKey})
  `;
}

export async function countRecentRateEvents(
  bucketKey: string,
  windowMs: number,
): Promise<number> {
  const sql = await ensureDb();
  const since = new Date(Date.now() - windowMs).toISOString();
  const rows = await sql`
    SELECT COUNT(*)::int AS c FROM auth_rate_events
    WHERE bucket_key = ${bucketKey} AND created_at >= ${since}
  `;
  return Number(rows[0]?.c ?? 0);
}

export async function findPlayerById(
  playerId: number,
): Promise<(Player & { team_name: string }) | null> {
  const sql = await ensureDb();
  const rows = await sql`
    SELECT p.id, p.display_name, p.team_id, p.session_token, p.email, p.pin_hash,
           p.contact_verified_at, p.created_at, COALESCE(t.name, '') AS team_name
    FROM players p
    LEFT JOIN teams t ON t.id = p.team_id
    WHERE p.id = ${playerId}
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return null;
  return mapPlayerRow(row as Record<string, unknown>);
}

export async function listPlayersAdmin(): Promise<AdminPlayerRow[]> {
  const sql = await ensureDb();
  const rows = await sql`
    SELECT p.id, p.display_name, p.email, p.team_id, t.name AS team_name,
           p.pin_hash IS NOT NULL AS has_pin, p.created_at
    FROM players p
    JOIN teams t ON t.id = p.team_id
    ORDER BY LOWER(p.display_name), p.id
  `;
  return rows.map((row) => ({
    id: Number(row.id),
    display_name: String(row.display_name),
    email: row.email == null ? null : String(row.email),
    team_id: Number(row.team_id),
    team_name: String(row.team_name),
    has_pin: Boolean(row.has_pin),
    created_at: asIso(row.created_at as string | Date),
  }));
}

export async function adminUpdatePlayerTeam(
  playerId: number,
  teamName: string,
): Promise<void> {
  const sql = await ensureDb();
  const team = await findOrCreateTeam(sql, teamName);
  const updated = await sql`
    UPDATE players SET team_id = ${team.id} WHERE id = ${playerId}
    RETURNING id
  `;
  if (updated.length === 0) throw new Error("Player not found.");
}

export async function adminDeletePlayer(playerId: number): Promise<void> {
  const sql = await ensureDb();
  await sql`DELETE FROM predictions WHERE player_id = ${playerId}`;
  const deleted = await sql`
    DELETE FROM players WHERE id = ${playerId} RETURNING id
  `;
  if (deleted.length === 0) throw new Error("Player not found.");
}

export async function listRegistrationCodes(): Promise<RegistrationCode[]> {
  const sql = await ensureDb();
  const rows = await sql`
    SELECT * FROM registration_codes
    ORDER BY created_at DESC, id DESC
  `;
  return rows.map((row) => mapRegistrationCode(row as Record<string, unknown>));
}

export async function listActiveRegistrationCodes(): Promise<RegistrationCode[]> {
  const all = await listRegistrationCodes();
  return all.filter((c) => c.active);
}

/**
 * Create one or more invite codes. Returns the newly created rows (plaintext codes).
 */
export async function createRegistrationCodes(params: {
  count: number;
  maxUses: number;
  label?: string | null;
  expiresAt?: string | null;
}): Promise<RegistrationCode[]> {
  const sql = await ensureDb();
  const count = Math.floor(params.count);
  const maxUses = Math.floor(params.maxUses);
  if (!Number.isFinite(count) || count < 1 || count > 50) {
    throw new Error("Create between 1 and 50 codes at a time.");
  }
  if (!Number.isFinite(maxUses) || maxUses < 1 || maxUses > 500) {
    throw new Error("Max uses must be between 1 and 500.");
  }
  const label = params.label?.trim() ? params.label.trim().slice(0, 80) : null;
  const expiresAt = params.expiresAt ?? null;
  if (expiresAt) {
    const t = new Date(expiresAt);
    if (Number.isNaN(t.getTime())) throw new Error("Invalid expiration.");
    if (t.getTime() <= Date.now()) throw new Error("Expiration must be in the future.");
  }

  const created: RegistrationCode[] = [];
  for (let i = 0; i < count; i += 1) {
    let inserted: RegistrationCode | null = null;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = generateRegistrationCode();
      try {
        const rows = await sql`
          INSERT INTO registration_codes (code, label, max_uses, expires_at)
          VALUES (${code}, ${label}, ${maxUses}, ${expiresAt})
          RETURNING *
        `;
        inserted = mapRegistrationCode(rows[0] as Record<string, unknown>);
        break;
      } catch {
        // Unique collision — retry with a new code.
      }
    }
    if (!inserted) throw new Error("Could not generate a unique registration code.");
    created.push(inserted);
  }
  return created;
}

export async function revokeRegistrationCode(id: number): Promise<void> {
  const sql = await ensureDb();
  const updated = await sql`
    UPDATE registration_codes
    SET revoked_at = NOW()
    WHERE id = ${id} AND revoked_at IS NULL
    RETURNING id
  `;
  if (updated.length === 0) throw new Error("Code not found or already revoked.");
}

/**
 * Atomically consume one use of an active registration code.
 * Accepts codes with or without dashes / mixed case.
 */
export async function consumeRegistrationCode(rawCode: string): Promise<RegistrationCode> {
  const sql = await ensureDb();
  const normalized = normalizeRegistrationCode(rawCode);
  if (!normalized || normalized.length < 6) {
    throw new Error("Enter a valid registration code from your admin.");
  }

  const rows = await sql`
    UPDATE registration_codes
    SET use_count = use_count + 1, last_used_at = NOW()
    WHERE UPPER(REPLACE(code, '-', '')) = ${normalized}
      AND revoked_at IS NULL
      AND (expires_at IS NULL OR expires_at > NOW())
      AND use_count < max_uses
    RETURNING *
  `;
  if (rows.length === 0) {
    throw new Error("Invalid, expired, or already used registration code.");
  }
  return mapRegistrationCode(rows[0] as Record<string, unknown>);
}

export async function listGamesWithPredictions(
  playerId: number | null,
): Promise<GameWithPrediction[]> {
  const sql = await ensureDb();
  const gameRows = await sql`SELECT * FROM games ORDER BY kickoff_at ASC, id ASC`;
  const games = gameRows.map((row) => mapGame(row as Record<string, unknown>));

  let predictionsByGame = new Map<number, Prediction>();
  if (playerId != null) {
    const predRows = await sql`SELECT * FROM predictions WHERE player_id = ${playerId}`;
    predictionsByGame = new Map(
      predRows.map((row) => {
        const pred = mapPrediction(row as Record<string, unknown>);
        return [pred.game_id, pred] as const;
      }),
    );
  }

  return games.map((game) => {
    const prediction = predictionsByGame.get(game.id) ?? null;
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

export async function upsertPrediction(
  playerId: number,
  gameId: number,
  awayScore: number,
  homeScore: number,
): Promise<Prediction> {
  const sql = await ensureDb();
  const gameRows = await sql`SELECT * FROM games WHERE id = ${gameId} LIMIT 1`;
  if (!gameRows[0]) throw new Error("Game not found.");
  const game = mapGame(gameRows[0] as Record<string, unknown>);
  if (isLocked(game.kickoff_at)) throw new Error("This game is locked — kickoff has passed.");
  if (!Number.isInteger(awayScore) || !Number.isInteger(homeScore)) {
    throw new Error("Scores must be whole numbers.");
  }
  if (awayScore < 0 || homeScore < 0 || awayScore > 99 || homeScore > 99) {
    throw new Error("Scores must be between 0 and 99.");
  }

  await sql`
    INSERT INTO predictions (player_id, game_id, away_score, home_score, updated_at)
    VALUES (${playerId}, ${gameId}, ${awayScore}, ${homeScore}, NOW())
    ON CONFLICT (player_id, game_id) DO UPDATE SET
      away_score = EXCLUDED.away_score,
      home_score = EXCLUDED.home_score,
      updated_at = NOW()
  `;

  const rows = await sql`
    SELECT * FROM predictions WHERE player_id = ${playerId} AND game_id = ${gameId} LIMIT 1
  `;
  return mapPrediction(rows[0] as Record<string, unknown>);
}

export async function setGameResult(
  gameId: number,
  awayScore: number,
  homeScore: number,
): Promise<Game> {
  const sql = await ensureDb();
  if (!Number.isInteger(awayScore) || !Number.isInteger(homeScore)) {
    throw new Error("Scores must be whole numbers.");
  }
  if (awayScore < 0 || homeScore < 0 || awayScore > 99 || homeScore > 99) {
    throw new Error("Scores must be between 0 and 99.");
  }

  const updated = await sql`
    UPDATE games
    SET away_score = ${awayScore}, home_score = ${homeScore}
    WHERE id = ${gameId}
    RETURNING *
  `;
  if (!updated[0]) throw new Error("Game not found.");
  return mapGame(updated[0] as Record<string, unknown>);
}

export async function clearGameResult(gameId: number): Promise<Game> {
  const sql = await ensureDb();
  const updated = await sql`
    UPDATE games
    SET away_score = NULL, home_score = NULL
    WHERE id = ${gameId}
    RETURNING *
  `;
  if (!updated[0]) throw new Error("Game not found.");
  return mapGame(updated[0] as Record<string, unknown>);
}

export async function listGames(): Promise<Game[]> {
  const sql = await ensureDb();
  const rows = await sql`SELECT * FROM games ORDER BY kickoff_at ASC, id ASC`;
  return rows.map((row) => mapGame(row as Record<string, unknown>));
}

export async function updateGameSchedule(
  gameId: number,
  input: {
    round_label: string;
    away_team: string;
    home_team: string;
    kickoff_at: string;
  },
): Promise<Game> {
  const sql = await ensureDb();
  const round_label = input.round_label.trim();
  const away_team = input.away_team.trim();
  const home_team = input.home_team.trim();
  if (!round_label || !away_team || !home_team) {
    throw new Error("Round, away team, and home team are required.");
  }
  if (round_label.length > 40 || away_team.length > 60 || home_team.length > 60) {
    throw new Error("Schedule fields are too long.");
  }
  const kickoff = new Date(input.kickoff_at);
  if (Number.isNaN(kickoff.getTime())) {
    throw new Error("Invalid kickoff time.");
  }

  const updated = await sql`
    UPDATE games
    SET
      round_label = ${round_label},
      away_team = ${away_team},
      home_team = ${home_team},
      kickoff_at = ${kickoff.toISOString()}::timestamptz
    WHERE id = ${gameId}
    RETURNING *
  `;
  if (!updated[0]) throw new Error("Game not found.");
  return mapGame(updated[0] as Record<string, unknown>);
}

/**
 * Upsert 2026-season playoff rows from nflverse (matchups + kickoffs).
 * Auto-fills finals when the feed has both scores and the DB row still has
 * empty score columns (does not overwrite admin-entered scores).
 * Always removes placeholder rows (`external_game_id` null), including any
 * predictions on those rows — demo/wrong-season data should not linger.
 */
export async function syncScheduleFromNflverse(): Promise<ScheduleSyncResult> {
  const sql = await ensureDb();
  const { playoffRows } = await fetchNflversePlayoffSchedule(PLAYOFF_SEASON);

  if (playoffRows.length === 0) {
    const placeholdersRemoved = await removePlaceholderGames(sql);
    return {
      playoffRowsFound: 0,
      upserted: 0,
      scoresFilled: 0,
      scoresSkippedManual: 0,
      placeholdersRemoved,
      message:
        placeholdersRemoved > 0
          ? `No ${PLAYOFF_SEASON}-season playoff rows in nflverse yet — removed ${placeholdersRemoved} placeholder game(s). Schedule is empty until the bracket is published.`
          : `No ${PLAYOFF_SEASON}-season playoff rows in nflverse yet — schedule empty until the bracket is published.`,
    };
  }

  let upserted = 0;
  let scoresFilled = 0;
  let scoresSkippedManual = 0;

  for (const row of playoffRows) {
    const feedHasFinal =
      row.away_score !== null &&
      row.home_score !== null &&
      Number.isInteger(row.away_score) &&
      Number.isInteger(row.home_score);

    const existing = await sql`
      SELECT id, away_score, home_score
      FROM games
      WHERE external_game_id = ${row.external_game_id}
      LIMIT 1
    `;

    if (existing[0]) {
      const dbAway = existing[0].away_score;
      const dbHome = existing[0].home_score;
      const dbEmpty =
        (dbAway === null || dbAway === undefined) &&
        (dbHome === null || dbHome === undefined);

      await sql`
        UPDATE games
        SET
          round_label = ${row.round_label},
          away_team = ${row.away_team},
          home_team = ${row.home_team},
          kickoff_at = ${row.kickoff_at}::timestamptz
        WHERE external_game_id = ${row.external_game_id}
      `;

      if (feedHasFinal && dbEmpty) {
        await sql`
          UPDATE games
          SET away_score = ${row.away_score}, home_score = ${row.home_score}
          WHERE external_game_id = ${row.external_game_id}
            AND away_score IS NULL
            AND home_score IS NULL
        `;
        scoresFilled += 1;
      } else if (feedHasFinal && !dbEmpty) {
        scoresSkippedManual += 1;
      }
    } else {
      await sql`
        INSERT INTO games (
          round_label, away_team, home_team, kickoff_at, external_game_id,
          away_score, home_score
        )
        VALUES (
          ${row.round_label},
          ${row.away_team},
          ${row.home_team},
          ${row.kickoff_at}::timestamptz,
          ${row.external_game_id},
          ${feedHasFinal ? row.away_score : null},
          ${feedHasFinal ? row.home_score : null}
        )
      `;
      if (feedHasFinal) scoresFilled += 1;
    }
    upserted += 1;
  }

  const placeholdersRemoved = await removePlaceholderGames(sql);
  const scoreNote =
    scoresSkippedManual > 0
      ? ` Skipped ${scoresSkippedManual} final(s) already set in admin.`
      : "";

  return {
    playoffRowsFound: playoffRows.length,
    upserted,
    scoresFilled,
    scoresSkippedManual,
    placeholdersRemoved,
    message: `Synced ${upserted} playoff game(s); auto-filled ${scoresFilled} final score(s); removed ${placeholdersRemoved} placeholder game(s).${scoreNote}`,
  };
}

export async function getLeaderboard(): Promise<LeaderboardRow[]> {
  const sql = await ensureDb();
  const players = await sql`
    SELECT p.id AS player_id, p.display_name, t.name AS team_name
    FROM players p
    JOIN teams t ON t.id = p.team_id
    ORDER BY LOWER(p.display_name)
  `;

  const preds = await sql`
    SELECT pr.player_id, pr.away_score AS pred_away, pr.home_score AS pred_home,
           g.away_score AS actual_away, g.home_score AS actual_home
    FROM predictions pr
    JOIN games g ON g.id = pr.game_id
  `;

  const byPlayer = new Map<
    number,
    { points: number; correct_count: number; prediction_count: number }
  >();
  for (const p of players) {
    byPlayer.set(Number(p.player_id), { points: 0, correct_count: 0, prediction_count: 0 });
  }
  for (const row of preds) {
    const agg = byPlayer.get(Number(row.player_id));
    if (!agg) continue;
    agg.prediction_count += 1;
    const pts = scorePrediction(
      Number(row.pred_away),
      Number(row.pred_home),
      row.actual_away === null || row.actual_away === undefined ? null : Number(row.actual_away),
      row.actual_home === null || row.actual_home === undefined ? null : Number(row.actual_home),
    );
    if (pts !== null) {
      agg.points += pts;
      if (pts > 0) agg.correct_count += 1;
    }
  }

  return players
    .map((p) => {
      const playerId = Number(p.player_id);
      const agg = byPlayer.get(playerId)!;
      return {
        player_id: playerId,
        display_name: String(p.display_name),
        team_name: String(p.team_name),
        ...agg,
      };
    })
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.correct_count - a.correct_count ||
        a.display_name.localeCompare(b.display_name),
    );
}
