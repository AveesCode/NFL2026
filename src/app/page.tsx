import Link from "next/link";
import { getSessionPlayer } from "@/lib/auth";

export default async function HomePage() {
  const player = await getSessionPlayer();

  return (
    <>
      <section className="hero">
        <h1>Call the playoffs before the whistle.</h1>
        <p>
          Pick final scores for NFL 2026 playoff games with your team. Games lock at kickoff.
          Nail the winner and the exact score for 5 points.
        </p>
        <div className="hero-actions">
          {player ? (
            <Link href="/games" className="primary">
              Make your picks
            </Link>
          ) : (
            <Link href="/join" className="primary">
              Join the challenge
            </Link>
          )}
          <Link href="/leaderboard" className="secondary">
            View leaderboard
          </Link>
        </div>
      </section>

      <ul className="rules">
        <li>
          <strong>Teams &amp; players</strong>
          Register with email (verified), pick a display name and free-form team, then keep your
          6-digit login PIN. Same team name groups coworkers on the board.
        </li>
        <li>
          <strong>Lock at kickoff</strong>
          Predictions can be edited until the game&apos;s start time. After that, picks freeze.
        </li>
        <li>
          <strong>Scoring</strong>
          Correct winner <em>and</em> exact final score = <strong>5 points</strong>. Anything else = 0 for
          that game (MVP rule — partial credit can be added later).
        </li>
      </ul>
    </>
  );
}
