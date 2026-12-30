"use client";

import { useActionState } from "react";
import { adminSetScoreAction, type ActionState } from "@/app/actions";
import type { Game } from "@/lib/types";

const initial: ActionState = { ok: false };

export function AdminScoreForm({ game }: { game: Game }) {
  const [state, formAction, pending] = useActionState(adminSetScoreAction, initial);

  return (
    <form action={formAction} className="admin-score-form">
      <input type="hidden" name="gameId" value={game.id} />
      <label className="pin-field">
        Admin PIN
        <input name="pin" type="password" required autoComplete="current-password" />
      </label>
      <div className="score-row">
        <label>
          {game.away_team}
          <input
            name="awayScore"
            type="number"
            min={0}
            max={99}
            step={1}
            defaultValue={game.away_score ?? ""}
            required
          />
        </label>
        <span aria-hidden>–</span>
        <label>
          {game.home_team}
          <input
            name="homeScore"
            type="number"
            min={0}
            max={99}
            step={1}
            defaultValue={game.home_score ?? ""}
            required
          />
        </label>
      </div>
      <div className="admin-actions">
        <button type="submit" disabled={pending} className="btn-primary" name="clear" value="0">
          {pending ? "Saving…" : "Set final score"}
        </button>
        <button
          type="submit"
          disabled={pending}
          className="btn-ghost"
          name="clear"
          value="1"
          formNoValidate
        >
          Clear result
        </button>
      </div>
      {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
      {state.ok ? <p className="form-ok">Updated</p> : null}
    </form>
  );
}
