import Link from "next/link";
import { PredictionForm } from "@/components/PredictionForm";
import { getSessionPlayer } from "@/lib/auth";
import { listGamesWithPredictions } from "@/lib/db";
import { formatKickoff } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function GamesPage() {
  const player = await getSessionPlayer();
  const games = await listGamesWithPredictions(player?.id ?? null);

  return (
    <section className="panel">
      <h1>Games</h1>
      <p className="lede">
        Predict final scores for each 2026-season playoff game (Jan–Feb 2027). Times shown in Eastern
        (America/New_York).
        {!player ? (
          <>
            {" "}
            <Link href="/join">Register or log in</Link> to submit picks.
          </>
        ) : null}
      </p>

      {games.length === 0 ? (
        <p className="empty-state">
          No playoff games yet. The 2026 bracket has not been published in the schedule feed. Check
          back after Wild Card matchups are set, or ask an admin to sync once they appear.
        </p>
      ) : (
        <div className="game-list">
          {games.map((game) => {
            const hasFinal = game.away_score != null && game.home_score != null;
            return (
              <article key={game.id} className="game-card">
                <div className="game-card__meta">
                  <span className="game-card__round">{game.round_label}</span>
                  <span className="game-card__kickoff">{formatKickoff(game.kickoff_at)}</span>
                  <span className={`badge ${game.locked ? "badge-locked" : "badge-open"}`}>
                    {game.locked ? "Locked" : "Open"}
                  </span>
                </div>
                <h2 className="game-card__matchup">
                  {game.away_team} @ {game.home_team}
                </h2>
                {hasFinal ? (
                  <p className="final-score">
                    Final: {game.away_team} {game.away_score}–{game.home_score} {game.home_team}
                    {game.points_earned != null ? (
                      <span className="points-pill">+{game.points_earned} pts</span>
                    ) : null}
                  </p>
                ) : null}
                {player ? (
                  <PredictionForm
                    gameId={game.id}
                    awayTeam={game.away_team}
                    homeTeam={game.home_team}
                    defaultAway={game.prediction?.away_score}
                    defaultHome={game.prediction?.home_score}
                    locked={game.locked}
                  />
                ) : game.locked ? (
                  <p className="locked-note">Locked after kickoff</p>
                ) : (
                  <p className="locked-note">
                    <Link href="/join">Register or log in</Link> to enter a prediction.
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
