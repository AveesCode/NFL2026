import { AdminPlayersForm } from "@/components/AdminPlayersForm";
import { AdminRegistrationCodesForm } from "@/components/AdminRegistrationCodesForm";
import { AdminScheduleForm } from "@/components/AdminScheduleForm";
import { AdminScoreForm } from "@/components/AdminScoreForm";
import { AdminSyncForm } from "@/components/AdminSyncForm";
import { listGames, listPlayersAdmin, listRegistrationCodes } from "@/lib/db";
import { formatKickoff } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [games, players, registrationCodes] = await Promise.all([
    listGames(),
    listPlayersAdmin(),
    listRegistrationCodes(),
  ]);

  return (
    <section className="panel">
      <h1>Admin — schedule, scores &amp; participants</h1>
      <p className="lede">
        Sync 2026-season playoff matchups and finished scores from nflverse, override finals, issue
        registration codes, or manage participants (create with login PIN, reset PIN, edit team,
        delete). Default PIN is <code>nfl2026</code> (override with <code>ADMIN_PIN</code>).
      </p>

      <AdminSyncForm />

      <h2 className="admin-section-title">Registration codes</h2>
      <p className="hint admin-section-hint">
        Company challenge: generate invite codes and share them out of band. Coworkers register at{" "}
        <code>/join</code> with a code + email + name + team, then get a login PIN. Without a valid
        unused code, self-register fails. Each action requires the admin PIN.
      </p>
      <AdminRegistrationCodesForm codes={registrationCodes} />

      <h2 className="admin-section-title">Participants</h2>
      <p className="hint admin-section-hint">
        Or <strong>Add participant</strong> yourself: enter email, name, and team, then copy the
        one-time login PIN to share. You can also reset a PIN, edit team, or delete.
      </p>
      <AdminPlayersForm players={players} />

      <h2 className="admin-section-title">Games</h2>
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
