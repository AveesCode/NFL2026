"use client";

import { useActionState } from "react";
import { joinAction, type ActionState } from "@/app/actions";

const initial: ActionState = { ok: false };

export function JoinForm() {
  const [state, formAction, pending] = useActionState(joinAction, initial);

  return (
    <form action={formAction} className="panel-form">
      <label>
        Your name
        <input
          name="displayName"
          required
          maxLength={60}
          placeholder="Alex Rivera"
          autoComplete="nickname"
        />
      </label>
      <label>
        Team name
        <input
          name="teamName"
          required
          maxLength={60}
          placeholder="Gridiron Guardians"
          autoComplete="organization"
        />
      </label>
      <p className="hint">
        Join with the same team name as your coworkers to group on the leaderboard. No password —
        your browser keeps a session cookie.
      </p>
      {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Joining…" : "Enter the challenge"}
      </button>
    </form>
  );
}
