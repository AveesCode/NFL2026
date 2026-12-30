"use client";

import { useActionState } from "react";
import {
  adminDeletePlayerAction,
  adminUpdatePlayerTeamAction,
  type ActionState,
} from "@/app/actions";
import type { AdminPlayerRow } from "@/lib/types";

const initial: ActionState = { ok: false };

function PlayerRow({ player }: { player: AdminPlayerRow }) {
  const [teamState, teamAction, teamPending] = useActionState(
    adminUpdatePlayerTeamAction,
    initial,
  );
  const [delState, delAction, delPending] = useActionState(adminDeletePlayerAction, initial);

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
  if (players.length === 0) {
    return <p className="empty-state">No participants yet.</p>;
  }

  return (
    <div className="admin-player-list">
      {players.map((p) => (
        <PlayerRow key={p.id} player={p} />
      ))}
    </div>
  );
}
