import { getLeaderboard } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  const rows = await getLeaderboard();

  return (
    <section className="panel">
      <h1>Leaderboard</h1>
      <p className="lede">
        5 points per game when both the winner and exact score match the final result. Ranked by
        points, then correct count.
      </p>

      {rows.length === 0 ? (
        <p className="hint">No players yet — be the first to join.</p>
      ) : (
        <div className="table-wrap">
          <table className="board">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Player</th>
                <th scope="col">Team</th>
                <th scope="col">Points</th>
                <th scope="col">Exact hits</th>
                <th scope="col">Picks</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.player_id}>
                  <td className="rank">{index + 1}</td>
                  <td>{row.display_name}</td>
                  <td>{row.team_name}</td>
                  <td>{row.points}</td>
                  <td>{row.correct_count}</td>
                  <td>{row.prediction_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
