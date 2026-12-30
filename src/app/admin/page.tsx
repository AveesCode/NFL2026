import { AdminScheduleForm } from "@/components/AdminScheduleForm";
import { AdminScoreForm } from "@/components/AdminScoreForm";
import { AdminSyncForm } from "@/components/AdminSyncForm";
import { listGames } from "@/lib/db";
import { formatKickoff } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const games = await listGames();

  return (
    <section className="panel">
      <h1>Admin — schedule &amp; scores</h1>
      <p className="lede">
        Sync 2026-season playoff matchups and finished scores from nflverse, or override finals if
        needed. Sync also removes any leftover placeholder (non-nflverse) games. Default PIN is{" "}
        <code>nfl2026</code> (override with <code>ADMIN_PIN</code>).
      </p>

      <AdminSyncForm />

      {games.length === 0 ? (
        <p className="empty-state">
          No games in the database. Sync after nflverse publishes 2026 playoff rows, or wait for the
          daily cron.
        </p>
      ) : (
        <div className="admin-list">
          {games.map((game) => (
            <article key={game.id} className="game-card">
              <div className="game-card__meta">
                <span className="game-card__round">{game.round_label}</span>
                <span className="game-card__kickoff">{formatKickoff(game.kickoff_at)}</span>
                {game.external_game_id ? (
                  <span className="badge badge-open">Synced</span>
                ) : (
                  <span className="badge badge-placeholder">Unlinked</span>
                )}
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
              <AdminScheduleForm game={game} />
              <AdminScoreForm game={game} />
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
