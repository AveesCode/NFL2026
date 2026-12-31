"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  loginAction,
  registerWithCodeAction,
  type ActionState,
} from "@/app/actions";
import { PinReveal } from "./PinReveal";

const initial: ActionState = { ok: false };

type Mode = "register" | "login";

type Props = {
  initialMode?: Mode;
  initialEmail?: string;
};

export function JoinForm({ initialMode = "login", initialEmail = "" }: Props) {
  // Email comes from Leave / leaveToLoginAction → /join?mode=login&email=… (SSR).
  const [mode, setMode] = useState<Mode>(initialEmail ? "login" : initialMode);
  const [loginEmail, setLoginEmail] = useState(initialEmail);
  const [reg, regAction, regPending] = useActionState(registerWithCodeAction, initial);
  const [login, loginFormAction, loginPending] = useActionState(loginAction, initial);

  const donePin = reg.ok && reg.step === "done" ? reg.pin : undefined;

  if (donePin) {
    return (
      <PinReveal
        pin={donePin}
        email={reg.email}
        message={reg.message}
        emailDelivered={reg.emailDelivered === true}
      />
    );
  }

  return (
    <div className="auth-panel">
      <div className="auth-tabs" role="tablist" aria-label="Login or register">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          className={mode === "login" ? "auth-tab auth-tab--active" : "auth-tab"}
          onClick={() => setMode("login")}
        >
          Log in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          className={mode === "register" ? "auth-tab auth-tab--active" : "auth-tab"}
          onClick={() => setMode("register")}
        >
          Register
        </button>
      </div>

      {mode === "register" ? (
        <form action={regAction} className="panel-form">
          <label>
            Registration code
            <input
              name="registrationCode"
              required
              maxLength={32}
              placeholder="NFL-AB12CD"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label>
            Email
            <input
              name="email"
              type="email"
              required
              maxLength={254}
              placeholder="you@company.com"
              autoComplete="email"
            />
          </label>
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
            Ask your admin for a <strong>registration code</strong>. Join with the same team name as
            your coworkers. You&apos;ll get a 6-digit <strong>login PIN</strong> — save it. Use this
            email + PIN to log in later.
          </p>
          {reg.error ? (
            <p className="form-error" role="alert">
              {reg.error}
            </p>
          ) : null}
          <button type="submit" disabled={regPending} className="btn-primary">
            {regPending ? "Registering…" : "Register & get PIN"}
          </button>
        </form>
      ) : (
        <form action={loginFormAction} className="panel-form">
          <label>
            Email
            <input
              name="email"
              type="email"
              required
              maxLength={254}
              placeholder="you@company.com"
              autoComplete="username"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
            />
          </label>
          <label>
            Login PIN
            <input
              name="pin"
              type="text"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              required
              autoComplete="one-time-code"
              placeholder="6 digits"
              spellCheck={false}
            />
          </label>
          <p className="hint">
            Use the <strong>same email</strong> you registered with and your 6-digit{" "}
            <strong>login PIN</strong>.
          </p>
          {login.error ? (
            <p className="form-error" role="alert">
              {login.error}
            </p>
          ) : null}
          <button type="submit" disabled={loginPending} className="btn-primary">
            {loginPending ? "Signing in…" : "Log in"}
          </button>
          <p className="hint">
            Forgot your PIN? Ask an admin to reset it, or use{" "}
            <Link href="/join/reset">Reset Login PIN</Link> (on-screen code).
          </p>
        </form>
      )}
    </div>
  );
}
