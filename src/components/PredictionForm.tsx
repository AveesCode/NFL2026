"use client";

import { useActionState } from "react";
import { savePredictionAction, type ActionState } from "@/app/actions";

type Props = {
  gameId: number;
  awayTeam: string;
  homeTeam: string;
  defaultAway?: number;
  defaultHome?: number;
  locked: boolean;
};

const initial: ActionState = { ok: false };

export function PredictionForm({
  gameId,
  awayTeam,
  homeTeam,
  defaultAway,
  defaultHome,
  locked,
}: Props) {
  const [state, formAction, pending] = useActionState(savePredictionAction, initial);

  if (locked) {
    return (
      <p className="locked-note">
        Locked after kickoff
        {defaultAway != null && defaultHome != null
          ? ` — your pick: ${awayTeam} ${defaultAway}–${defaultHome} ${homeTeam}`
          : " — no pick submitted"}
      </p>
    );
  }

  return (
    <form action={formAction} className="score-form">
      <input type="hidden" name="gameId" value={gameId} />
      <label>
        {awayTeam}
        <input
          name="awayScore"
          type="number"
          min={0}
          max={99}
          step={1}
          required
          defaultValue={defaultAway ?? ""}
        />
      </label>
      <span className="score-sep" aria-hidden>
        –
      </span>
      <label>
        {homeTeam}
        <input
          name="homeScore"
          type="number"
          min={0}
          max={99}
          step={1}
          required
          defaultValue={defaultHome ?? ""}
        />
      </label>
      <button type="submit" disabled={pending} className="btn-secondary">
        {pending ? "Saving…" : defaultAway != null ? "Update" : "Save pick"}
      </button>
      {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
      {state.ok ? <p className="form-ok">Saved</p> : null}
    </form>
  );
}
