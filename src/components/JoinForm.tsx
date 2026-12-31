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
import { OtpReveal } from "./OtpReveal";

const initial: ActionState = { ok: false };

type Mode = "register" | "login";

type Props = {
  initialMode?: Mode;
  initialEmail?: string;
};

export function JoinForm({ initialMode = "login", initialEmail = "" }: Props) {
  // Email comes from Leave / leaveToLoginAction → /join?mode=login&email=… (SSR).
  // Do not rely on sessionStorage in useState — SSR leaves it empty and hydration
  // does not re-run the initializer. Default tab is Log in; Register only when chosen.
  const [mode, setMode] = useState<Mode>(initialEmail ? "login" : initialMode);
  const [loginEmail, setLoginEmail] = useState(initialEmail);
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
    return (
      <PinReveal
        pin={donePin}
        email={regVerify.email}
        message={regVerify.message}
        emailDelivered={regVerify.emailDelivered === true}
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
        otpEmail ? (
          <form action={regVerifyAction} className="panel-form">
            <input type="hidden" name="email" value={otpEmail} />
            <OtpReveal
              code={regStart.otp ?? ""}
              email={otpEmail}
              emailDelivered={regStart.emailDelivered === true}
            />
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
                defaultValue={regStart.otp && regStart.emailDelivered === false ? regStart.otp : ""}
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
              Join with the same team name as your coworkers. You&apos;ll get a verification code
              (emailed when Resend is configured, otherwise shown on screen), then a 6-digit login
              PIN. Remember the email — you need it to log in later.
            </p>
            {regStart.error ? (
              <p className="form-error" role="alert">
                {regStart.error}
              </p>
            ) : null}
            <button type="submit" disabled={regStartPending} className="btn-primary">
              {regStartPending ? "Creating code…" : "Get verification code"}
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
            <strong>login PIN</strong> (not the verification code).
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
            Forgot your PIN?{" "}
            <Link href="/join/reset">Reset Login PIN</Link>
          </p>
        </form>
      )}
    </div>
  );
}
