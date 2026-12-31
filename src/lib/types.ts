export type ChallengeTeam = {
  id: number;
  name: string;
  slug: string;
  created_at: string;
};

export type Player = {
  id: number;
  display_name: string;
  team_id: number;
  session_token: string;
  email: string | null;
  pin_hash: string | null;
  contact_verified_at: string | null;
  created_at: string;
};

export type AuthChallenge = {
  id: number;
  channel: string;
  destination: string;
  purpose: string;
  code_hash: string;
  expires_at: string;
  consumed_at: string | null;
  attempt_count: number;
  meta: Record<string, string> | null;
  created_at: string;
};

export type AdminPlayerRow = {
  id: number;
  display_name: string;
  email: string | null;
  team_id: number;
  team_name: string;
  has_pin: boolean;
  created_at: string;
};

/** Invite code that gates self-registration (company challenge). */
export type RegistrationCode = {
  id: number;
  code: string;
  label: string | null;
  max_uses: number;
  use_count: number;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
  last_used_at: string | null;
  /** Derived: not revoked, not expired, uses remaining. */
  active: boolean;
};

export type Game = {
  id: number;
  round_label: string;
  away_team: string;
  home_team: string;
  kickoff_at: string;
  away_score: number | null;
  home_score: number | null;
  external_game_id: string | null;
  created_at: string;
};

export type ScheduleSyncResult = {
  playoffRowsFound: number;
  upserted: number;
  scoresFilled: number;
  scoresSkippedManual: number;
  placeholdersRemoved: number;
  message: string;
};

export type Prediction = {
  id: number;
  player_id: number;
  game_id: number;
  away_score: number;
  home_score: number;
  updated_at: string;
};

export type GameWithPrediction = Game & {
  locked: boolean;
  prediction: Prediction | null;
  points_earned: number | null;
};

export type LeaderboardRow = {
  player_id: number;
  display_name: string;
  team_name: string;
  points: number;
  correct_count: number;
  prediction_count: number;
};
