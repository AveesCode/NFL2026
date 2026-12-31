"use client";

import { useActionState } from "react";
import {
  adminCreateRegistrationCodesAction,
  adminRevokeRegistrationCodeAction,
  type ActionState,
} from "@/app/actions";
import type { RegistrationCode } from "@/lib/types";

const initial: ActionState = { ok: false };

function GenerateCodesForm() {
  const [state, action, pending] = useActionState(
    adminCreateRegistrationCodesAction,
    initial,
  );

  if (state.ok && state.step === "done" && state.codes?.length) {
    return (
      <div className="admin-create-panel">
        <h3 className="admin-subsection-title">New registration code(s)</h3>
        <p className="hint">{state.message}</p>
        <ul className="reg-code-reveal-list">
          {state.codes.map((code) => (
            <li key={code}>
              <code className="reg-code-value">{code}</code>
            </li>
          ))}
        </ul>
        <p className="hint">
          Share with coworkers so they can Register at Join. Single-use codes stop working after one
          successful registration.
        </p>
        <button type="button" className="btn-ghost" onClick={() => window.location.reload()}>
          Generate more / refresh list
        </button>
      </div>
    );
  }

  return (
    <form action={action} className="panel-form admin-create-form">
      <h3 className="admin-subsection-title">Generate registration codes</h3>
      <p className="hint">
        Coworkers need a valid code to self-register. Prefer several <strong>single-use</strong>{" "}
        codes (one per person), or one multi-use code for the whole company.
      </p>
      <label className="pin-field">
        Admin PIN
        <input name="pin" type="password" required autoComplete="current-password" />
      </label>
      <label>
        How many codes
        <input
          name="count"
          type="number"
          min={1}
          max={50}
          defaultValue={1}
          required
        />
      </label>
      <label>
        Max uses per code
        <input
          name="maxUses"
          type="number"
          min={1}
          max={500}
          defaultValue={1}
          required
        />
      </label>
      <label>
        Label (optional)
        <input name="label" maxLength={80} placeholder="Wave 1 — Product" />
      </label>
      <label>
        Expires in days (optional)
        <input
          name="expiresDays"
          type="number"
          min={1}
          max={365}
          placeholder="Leave blank = no expiry"
        />
      </label>
      {state.error ? (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Generating…" : "Generate code(s)"}
      </button>
    </form>
  );
}

function CodeRow({ code }: { code: RegistrationCode }) {
  const [state, action, pending] = useActionState(
    adminRevokeRegistrationCodeAction,
    initial,
  );

  const remaining = Math.max(0, code.max_uses - code.use_count);
  const status = !code.active
    ? code.revoked_at
      ? "Revoked"
      : remaining <= 0
        ? "Used up"
        : "Expired"
    : remaining === code.max_uses
      ? "Active"
      : `Active · ${remaining} left`;

  return (
    <article className="admin-player-card">
      <div className="admin-player-card__head">
        <h3>
          <code className="reg-code-value">{code.code}</code>
        </h3>
        <p className="hint">
          {status}
          {code.label ? ` · ${code.label}` : ""}
          {` · uses ${code.use_count}/${code.max_uses}`}
          {code.expires_at
            ? ` · expires ${new Date(code.expires_at).toLocaleString()}`
            : ""}
        </p>
      </div>
      {code.active ? (
        <form action={action} className="admin-player-form">
          <input type="hidden" name="codeId" value={code.id} />
          <label className="pin-field">
            Admin PIN (required to revoke)
            <input name="pin" type="password" required autoComplete="current-password" />
          </label>
          <button
            type="submit"
            disabled={pending}
            className="btn-danger"
            onClick={(e) => {
              if (!confirm(`Revoke ${code.code}? It can no longer be used to register.`)) {
                e.preventDefault();
              }
            }}
          >
            {pending ? "Revoking…" : "Revoke code"}
          </button>
          {state.error ? (
            <p className="form-error" role="alert">
              {state.error}
            </p>
          ) : null}
          {state.ok ? <p className="form-ok">{state.message ?? "Revoked"}</p> : null}
        </form>
      ) : null}
    </article>
  );
}

export function AdminRegistrationCodesForm({ codes }: { codes: RegistrationCode[] }) {
  const active = codes.filter((c) => c.active);
  const inactive = codes.filter((c) => !c.active).slice(0, 10);

  return (
    <div className="admin-players-block">
      <GenerateCodesForm />
      <div>
        <h3 className="admin-subsection-title">Active codes</h3>
        {active.length === 0 ? (
          <p className="empty-state">No active codes — generate one above.</p>
        ) : (
          <div className="admin-player-list">
            {active.map((c) => (
              <CodeRow key={c.id} code={c} />
            ))}
          </div>
        )}
      </div>
      {inactive.length > 0 ? (
        <div>
          <h3 className="admin-subsection-title">Recently inactive</h3>
          <div className="admin-player-list">
            {inactive.map((c) => (
              <CodeRow key={c.id} code={c} />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
