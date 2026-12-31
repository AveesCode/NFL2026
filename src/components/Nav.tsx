import Link from "next/link";
import { leaveAction } from "@/app/actions";

type Props = {
  playerName?: string | null;
  teamName?: string | null;
};

export function Nav({ playerName, teamName }: Props) {
  return (
    <header className="site-header">
      <div className="site-header__brand">
        <Link href="/" className="brand-mark">
          NFL 2026-27 PREDICTION CHALLENGE
          <span className="brand-mark__powered">Powered by Super SOLAR</span>
        </Link>
      </div>
      <nav className="site-nav" aria-label="Primary">
        <Link href="/games">Games</Link>
        <Link href="/leaderboard">Leaderboard</Link>
        {playerName ? (
          <form action={leaveAction} className="session-chip">
            <span>
              {playerName}
              {teamName ? <em> · {teamName}</em> : null}
            </span>
            <button type="submit">Leave</button>
          </form>
        ) : (
          <Link href="/join" className="nav-cta">
            Login/Join
          </Link>
        )}
      </nav>
    </header>
  );
}
