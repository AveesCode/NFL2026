"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  loginAction,
  registerStartAction,
  registerVerifyAction,
  type ActionState,
} from "@/app/actions";
import { PinReveal } from "./PinReveal";

const initial: ActionState = { ok: false };

type Mode = "register" | "login";

export function JoinForm() {
  const [mode, setMode] = useState<Mode>("register");
  const [regStart, regStartAction, regStartPending] = useActionState(
    registerStartAction,
    initial,
  );
  const [regVerify, regVerifyAction, regVerifyPending] = useActionState(
    registerVerifyAction,
    initial,
  );
  const [login, loginFormAction, loginPending] = useActionState(loginAction, initial);

  const otpEmail = regStart.ok && regStart.step === "otp" ? regStart.email : undefined;
  const donePin = regVerify.ok && regVerify.step === "done" ? regVerify.pin : undefined;

  if (donePin) {
    return <PinReveal pin={donePin} message={regVerify.message} />;
  }

  return (
    <div className="auth-panel">
      <div className="auth-tabs" role="tablist" aria-label="Join options">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          className={mode === "register" ? "auth-tab auth-tab--active" : "auth-tab"}
          onClick={() => setMode("register")}
        >
          Register
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          className={mode === "login" ? "auth-tab auth-tab--active" : "auth-tab"}
          onClick={() => setMode("login")}
        >
          Log in
        </button>
      </div>

      {mode === "register" ? (
        otpEmail ? (
          <form action={regVerifyAction} className="panel-form">
            <input type="hidden" name="email" value={otpEmail} />
            <p className="hint">
              We emailed a code to <strong>{otpEmail}</strong>. Enter it to finish registration.
            </p>
            <label>
              Verification code
              <input
                name="code"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                autoComplete="one-time-code"
                placeholder="123456"
              />
            </label>
            {regVerify.error ? (
              <p className="form-error" role="alert">
                {regVerify.error}
              </p>
            ) : null}
            <button type="submit" disabled={regVerifyPending} className="btn-primary">
              {regVerifyPending ? "Verifying…" : "Verify & get PIN"}
            </button>
            <p className="hint">
              Wrong email?{" "}
              <button type="button" className="linkish" onClick={() => window.location.reload()}>
                Start over
              </button>
            </p>
          </form>
        ) : (
          <form action={regStartAction} className="panel-form">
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
              Join with the same team name as your coworkers. We&apos;ll email a verification code,
              then give you a 6-digit login PIN.
            </p>
            {regStart.error ? (
              <p className="form-error" role="alert">
                {regStart.error}
              </p>
            ) : null}
            {regStart.message ? <p className="form-ok">{regStart.message}</p> : null}
            <button type="submit" disabled={regStartPending} className="btn-primary">
              {regStartPending ? "Sending code…" : "Send verification code"}
            </button>
          </form>
        )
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
              autoComplete="email"
            />
          </label>
          <label>
            Login PIN
            <input
              name="pin"
              type="password"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              required
              autoComplete="current-password"
              placeholder="6 digits"
            />
          </label>
          <p className="hint">
            Forgot your PIN?{" "}
            <Link href="/join/reset">Reset it by email</Link>.
          </p>
          {login.error ? (
            <p className="form-error" role="alert">
              {login.error}
            </p>
          ) : null}
          <button type="submit" disabled={loginPending} className="btn-primary">
            {loginPending ? "Signing in…" : "Log in"}
          </button>
        </form>
      )}
    </div>
  );
}
