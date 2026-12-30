"use client";

import { useActionState } from "react";
import { adminSyncScheduleAction, type ActionState } from "@/app/actions";

const initial: ActionState = { ok: false };

export function AdminSyncForm() {
  const [state, formAction, pending] = useActionState(adminSyncScheduleAction, initial);

  return (
    <form action={formAction} className="admin-score-form sync-panel">
      <h2 className="sync-panel__title">Schedule &amp; scores sync (nflverse)</h2>
      <p className="hint">
        Pulls 2026-season playoff matchups and kickoffs when nflverse publishes them. When a game is
        finished in the feed, empty final scores are auto-filled. Admin-entered scores are left alone
        (clear a result, then sync again to pull from the feed). Until playoff rows exist,
        placeholders are kept.
      </p>
      <label className="pin-field">
        Admin PIN
        <input name="pin" type="password" required autoComplete="current-password" />
      </label>
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Syncing…" : "Sync schedule & scores"}
      </button>
      {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
      {state.ok && state.message ? <p className="form-ok">{state.message}</p> : null}
    </form>
  );
}
