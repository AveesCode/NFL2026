/** nflverse schedule fetch + mapping (matchups, kickoffs, and finals when present). */

export const NFLVERSE_GAMES_CSV_URL =
  "https://github.com/nflverse/nflverse-data/releases/download/schedules/games.csv";

export const PLAYOFF_SEASON = 2026;

const GAME_TYPE_TO_ROUND: Record<string, string> = {
  WC: "Wild Card",
  DIV: "Divisional",
  CON: "Conference",
  SB: "Super Bowl",
};

export type NflversePlayoffRow = {
  external_game_id: string;
  round_label: string;
  away_team: string;
  home_team: string;
  kickoff_at: string;
  /** Both set only when the feed has definitive finals; otherwise null. */
  away_score: number | null;
  home_score: number | null;
};

export type ParseCsvResult = {
  playoffRows: NflversePlayoffRow[];
  totalRows: number;
  seasonRows: number;
};

/** Interpret gameday + Eastern gametime as a UTC ISO string. */
export function easternKickoffToUtcIso(gameday: string, gametime: string): string {
  const day = gameday.trim();
  const time = (gametime.trim() || "00:00").slice(0, 5);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    throw new Error(`Invalid gameday: ${gameday}`);
  }
  if (!/^\d{1,2}:\d{2}$/.test(time)) {
    throw new Error(`Invalid gametime: ${gametime}`);
  }

  const [year, month, dayNum] = day.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);

  // Iterate: find UTC instant whose America/New_York wall clock matches.
  let utcMs = Date.UTC(year, month - 1, dayNum, hour + 5, minute, 0);
  for (let i = 0; i < 4; i += 1) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(utcMs));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const asLocalUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
    const desiredLocalUtc = Date.UTC(year, month - 1, dayNum, hour, minute);
    utcMs += desiredLocalUtc - asLocalUtc;
  }

  return new Date(utcMs).toISOString();
}

/** Return both scores only when the feed has two definitive integers (finished game). */
export function parseFinalScores(
  awayRaw: string | undefined,
  homeRaw: string | undefined,
): { away: number; home: number } | null {
  const away = parseScoreCell(awayRaw);
  const home = parseScoreCell(homeRaw);
  if (away === null || home === null) return null;
  return { away, home };
}

function parseScoreCell(raw: string | undefined): number | null {
  const text = (raw ?? "").trim();
  if (!text || text.toUpperCase() === "NA" || text.toUpperCase() === "NULL") return null;
  if (!/^-?\d+$/.test(text)) return null;
  const n = Number(text);
  if (!Number.isInteger(n) || n < 0 || n > 99) return null;
  return n;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

export function parseNflverseGamesCsv(
  csvText: string,
  season = PLAYOFF_SEASON,
): ParseCsvResult {
  const lines = csvText.split(/\r?\n/).filter((line) => line.length > 0);
  if (lines.length < 2) {
    return { playoffRows: [], totalRows: 0, seasonRows: 0 };
  }

  const headers = parseCsvLine(lines[0]);
  const idx = (name: string) => {
    const i = headers.indexOf(name);
    if (i < 0) throw new Error(`nflverse CSV missing column: ${name}`);
    return i;
  };

  const iGameId = idx("game_id");
  const iSeason = idx("season");
  const iGameType = idx("game_type");
  const iGameday = idx("gameday");
  const iGametime = idx("gametime");
  const iAway = idx("away_team");
  const iHome = idx("home_team");
  const iAwayScore = idx("away_score");
  const iHomeScore = idx("home_score");

  const playoffTypes = new Set(Object.keys(GAME_TYPE_TO_ROUND));
  const playoffRows: NflversePlayoffRow[] = [];
  let seasonRows = 0;

  for (let n = 1; n < lines.length; n += 1) {
    const cells = parseCsvLine(lines[n]);
    if (cells.length < headers.length) continue;
    const rowSeason = Number(cells[iSeason]);
    if (rowSeason !== season) continue;
    seasonRows += 1;
    const gameType = cells[iGameType]?.trim();
    if (!playoffTypes.has(gameType)) continue;

    const gameday = cells[iGameday]?.trim();
    const gametime = cells[iGametime]?.trim() || "13:00";
    const scores = parseFinalScores(cells[iAwayScore], cells[iHomeScore]);
    playoffRows.push({
      external_game_id: cells[iGameId].trim(),
      round_label: GAME_TYPE_TO_ROUND[gameType],
      away_team: cells[iAway].trim(),
      home_team: cells[iHome].trim(),
      kickoff_at: easternKickoffToUtcIso(gameday, gametime),
      away_score: scores?.away ?? null,
      home_score: scores?.home ?? null,
    });
  }

  playoffRows.sort(
    (a, b) =>
      new Date(a.kickoff_at).getTime() - new Date(b.kickoff_at).getTime() ||
      a.external_game_id.localeCompare(b.external_game_id),
  );

  return { playoffRows, totalRows: lines.length - 1, seasonRows };
}

export async function fetchNflversePlayoffSchedule(
  season = PLAYOFF_SEASON,
  fetchImpl: typeof fetch = fetch,
): Promise<ParseCsvResult & { sourceUrl: string }> {
  const res = await fetchImpl(NFLVERSE_GAMES_CSV_URL, {
    headers: { Accept: "text/csv,*/*" },
    // Avoid Next Data Cache freezing an empty playoff slate forever.
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to download nflverse schedules (${res.status})`);
  }
  const text = await res.text();
  return { ...parseNflverseGamesCsv(text, season), sourceUrl: NFLVERSE_GAMES_CSV_URL };
}
