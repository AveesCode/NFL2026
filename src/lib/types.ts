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
  created_at: string;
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
  placeholdersKeptWithPredictions: number;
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
