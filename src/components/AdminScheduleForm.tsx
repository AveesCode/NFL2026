"use client";

import { useActionState } from "react";
import { adminUpdateScheduleAction, type ActionState } from "@/app/actions";
import type { Game } from "@/lib/types";

const initial: ActionState = { ok: false };

function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  // datetime-local is wall time without zone; use Eastern for admin editing.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function AdminScheduleForm({ game }: { game: Game }) {
  const [state, formAction, pending] = useActionState(adminUpdateScheduleAction, initial);

  return (
    <form action={formAction} className="admin-score-form">
      <input type="hidden" name="gameId" value={game.id} />
      <p className="hint">
        Edit matchup / kickoff (Eastern).{" "}
        {game.external_game_id
          ? `Synced id: ${game.external_game_id}`
          : "Unlinked — will be removed on the next sync."}
      </p>
      <label>
        Round
        <input name="roundLabel" type="text" required defaultValue={game.round_label} maxLength={40} />
      </label>
      <div className="score-row">
        <label>
          Away
          <input name="awayTeam" type="text" required defaultValue={game.away_team} maxLength={60} />
        </label>
        <label>
          Home
          <input name="homeTeam" type="text" required defaultValue={game.home_team} maxLength={60} />
        </label>
      </div>
      <label>
        Kickoff (Eastern)
        <input
          name="kickoffLocal"
          type="datetime-local"
          required
          defaultValue={toDatetimeLocalValue(game.kickoff_at)}
        />
      </label>
      <label className="pin-field">
        Admin PIN
        <input name="pin" type="password" required autoComplete="current-password" />
      </label>
      <button type="submit" disabled={pending} className="btn-ghost">
        {pending ? "Saving…" : "Save schedule"}
      </button>
      {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
      {state.ok ? <p className="form-ok">Schedule updated</p> : null}
    </form>
  );
}
