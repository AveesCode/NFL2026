import { AdminScoreForm } from "@/components/AdminScoreForm";
import { listGames } from "@/lib/db";
import { formatKickoff } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const games = await listGames();

  return (
    <section className="panel">
      <h1>Admin — final scores</h1>
      <p className="lede">
        Enter actual final scores after games finish. Default PIN is <code>nfl2026</code> (override
        with <code>ADMIN_PIN</code>). Clearing a result removes points until you set scores again.
      </p>

      <div className="admin-list">
        {games.map((game) => (
          <article key={game.id} className="game-card">
            <div className="game-card__meta">
              <span className="game-card__round">{game.round_label}</span>
              <span className="game-card__kickoff">{formatKickoff(game.kickoff_at)}</span>
            </div>
            <h2 className="game-card__matchup">
              {game.away_team} @ {game.home_team}
            </h2>
            {game.away_score != null && game.home_score != null ? (
              <p className="final-score">
                Current final: {game.away_score}–{game.home_score}
              </p>
            ) : (
              <p className="locked-note">No final score yet</p>
            )}
            <AdminScoreForm game={game} />
          </article>
        ))}
      </div>
    </section>
  );
}
