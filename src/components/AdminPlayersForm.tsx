"use client";

import { useActionState } from "react";
import {
  adminCreatePlayerAction,
  adminDeletePlayerAction,
  adminResetPlayerPinAction,
  adminUpdatePlayerTeamAction,
  type ActionState,
} from "@/app/actions";
import type { AdminPlayerRow } from "@/lib/types";
import { PinReveal } from "./PinReveal";

const initial: ActionState = { ok: false };

function CreateParticipantForm() {
  const [state, action, pending] = useActionState(adminCreatePlayerAction, initial);

  if (state.ok && state.step === "done" && state.pin) {
    return (
      <div className="admin-create-panel">
        <PinReveal
          mode="admin"
          pin={state.pin}
          email={state.email}
          message={state.message}
          emailDelivered={false}
        />
        <button type="button" className="btn-ghost" onClick={() => window.location.reload()}>
          Add another participant
        </button>
      </div>
    );
  }

  return (
    <form action={action} className="panel-form admin-create-form">
      <h3 className="admin-subsection-title">Add participant</h3>
      <p className="hint">
        Creates an account with a login PIN (no OTP). Copy the PIN once and share it with them —
        they log in at Join → Log in with email + PIN.
      </p>
      <label className="pin-field">
        Admin PIN
        <input name="pin" type="password" required autoComplete="current-password" />
      </label>
      <label>
        Email
        <input
          name="email"
          type="email"
          required
          maxLength={254}
          placeholder="teammate@company.com"
          autoComplete="off"
        />
      </label>
      <label>
        Display name
        <input name="displayName" required maxLength={60} placeholder="Alex Rivera" />
      </label>
      <label>
        Team name
        <input name="teamName" required maxLength={60} placeholder="Gridiron Guardians" />
      </label>
      {state.error ? (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Creating…" : "Create & show login PIN"}
      </button>
    </form>
  );
}

function PlayerRow({ player }: { player: AdminPlayerRow }) {
  const [teamState, teamAction, teamPending] = useActionState(
    adminUpdatePlayerTeamAction,
    initial,
  );
  const [resetState, resetAction, resetPending] = useActionState(
    adminResetPlayerPinAction,
    initial,
  );
  const [delState, delAction, delPending] = useActionState(adminDeletePlayerAction, initial);

  if (resetState.ok && resetState.step === "done" && resetState.pin) {
    return (
      <article className="admin-player-card">
        <div className="admin-player-card__head">
          <h3>{player.display_name}</h3>
        </div>
        <PinReveal
          mode="admin"
          pin={resetState.pin}
          email={resetState.email ?? player.email ?? undefined}
          message={resetState.message}
          emailDelivered={false}
        />
        <button type="button" className="btn-ghost" onClick={() => window.location.reload()}>
          Back to participant list
        </button>
      </article>
    );
  }

  return (
    <article className="admin-player-card">
      <div className="admin-player-card__head">
        <h3>{player.display_name}</h3>
        <p className="hint">
          {player.email ?? "No email (cookie-era)"}
          {player.has_pin ? " · PIN set" : " · no PIN"}
        </p>
      </div>

      <form action={teamAction} className="admin-player-form">
        <input type="hidden" name="playerId" value={player.id} />
        <label className="pin-field">
          Admin PIN
          <input name="pin" type="password" required autoComplete="current-password" />
        </label>
        <label>
          Team name
          <input name="teamName" required maxLength={60} defaultValue={player.team_name} />
        </label>
        <button type="submit" disabled={teamPending} className="btn-primary">
          {teamPending ? "Saving…" : "Update team"}
        </button>
        {teamState.error ? (
          <p className="form-error" role="alert">
            {teamState.error}
          </p>
        ) : null}
        {teamState.ok ? <p className="form-ok">{teamState.message ?? "Updated"}</p> : null}
      </form>

      {player.email ? (
        <form action={resetAction} className="admin-player-form">
          <input type="hidden" name="playerId" value={player.id} />
          <label className="pin-field">
            Admin PIN (required to reset login PIN)
            <input name="pin" type="password" required autoComplete="current-password" />
          </label>
          <button
            type="submit"
            disabled={resetPending}
            className="btn-ghost"
            onClick={(e) => {
              if (
                !confirm(
                  `Issue a new login PIN for ${player.display_name}? Their old PIN will stop working. Copy the new PIN from the next screen and share it.`,
                )
              ) {
                e.preventDefault();
              }
            }}
          >
            {resetPending ? "Resetting…" : "Reset login PIN"}
          </button>
          {resetState.error ? (
            <p className="form-error" role="alert">
              {resetState.error}
            </p>
          ) : null}
        </form>
      ) : (
        <p className="hint">No email — cannot issue an email+PIN login. Delete and recreate, or use self-join.</p>
      )}

      <form action={delAction} className="admin-player-form admin-player-form--danger">
        <input type="hidden" name="playerId" value={player.id} />
        <label className="pin-field">
          Admin PIN (required to delete)
          <input name="pin" type="password" required autoComplete="current-password" />
        </label>
        <button
          type="submit"
          disabled={delPending}
          className="btn-danger"
          onClick={(e) => {
            if (
              !confirm(
                `Delete ${player.display_name} and all their predictions? This cannot be undone.`,
              )
            ) {
              e.preventDefault();
            }
          }}
        >
          {delPending ? "Deleting…" : "Delete participant"}
        </button>
        {delState.error ? (
          <p className="form-error" role="alert">
            {delState.error}
          </p>
        ) : null}
        {delState.ok ? <p className="form-ok">{delState.message ?? "Deleted"}</p> : null}
      </form>
    </article>
  );
}

export function AdminPlayersForm({ players }: { players: AdminPlayerRow[] }) {
  return (
    <div className="admin-players-block">
      <CreateParticipantForm />
      {players.length === 0 ? (
        <p className="empty-state">No participants yet — add one above.</p>
      ) : (
        <div className="admin-player-list">
          {players.map((p) => (
            <PlayerRow key={p.id} player={p} />
          ))}
        </div>
      )}
    </div>
  );
}
