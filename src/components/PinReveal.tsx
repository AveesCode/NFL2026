"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { leaveToLoginAction } from "@/app/actions";

const EMAIL_STORAGE_KEY = "nfl_auth_email";

type Props = {
  pin: string;
  email?: string;
  message?: string;
  emailDelivered?: boolean;
  continueHref?: string;
  /** Admin create/reset: copy-only, no Leave / Continue CTAs. */
  mode?: "participant" | "admin";
};

export function PinReveal({
  pin,
  email,
  message,
  emailDelivered = false,
  continueHref = "/games",
  mode = "participant",
}: Props) {
  const [copied, setCopied] = useState(false);
  const isAdmin = mode === "admin";

  useEffect(() => {
    if (isAdmin || !email || typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(EMAIL_STORAGE_KEY, email);
    } catch {
      // ignore storage failures
    }
  }, [email, isAdmin]);

  async function copyPin() {
    try {
      await navigator.clipboard.writeText(pin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="pin-reveal" role="status">
      <p className="pin-reveal__label">{isAdmin ? "Login PIN (share once)" : "Your login PIN"}</p>
      <p className={emailDelivered ? "form-ok" : "form-warn"}>
        {message ??
          (emailDelivered
            ? "Save this login PIN — you will need it to sign in later."
            : "Email not sent — copy and save this login PIN.")}
      </p>
      {email ? (
        <p className="hint">
          {isAdmin ? (
            <>
              Participant logs in with <strong>{email}</strong> + this PIN.
            </>
          ) : (
            <>
              Log in with <strong>{email}</strong> + this PIN (same email you registered).
            </>
          )}
        </p>
      ) : null}
      <p className="pin-reveal__code" aria-label="Login PIN">
        {pin}
      </p>
      <label className="pin-reveal__copy-label">
        Copyable PIN
        <input
          className="pin-reveal__copy-input"
          readOnly
          value={pin}
          aria-label="Login PIN to copy"
          onFocus={(e) => e.currentTarget.select()}
        />
      </label>
      <button type="button" className="btn-ghost" onClick={copyPin}>
        {copied ? "Copied" : "Copy login PIN"}
      </button>
      {isAdmin ? (
        <p className="hint">
          This PIN is not emailed. Share it out of band. Refreshing or leaving this page hides it.
        </p>
      ) : (
        <>
          <p className="hint">
            This is <strong>not</strong> the verification code. Use{" "}
            <strong>Leave</strong> (or Log in below) so your email is carried to the login form —
            then paste this PIN.
          </p>
          <form action={leaveToLoginAction} className="pin-reveal__login-form">
            {email ? <input type="hidden" name="email" value={email} /> : null}
            <button type="submit" className="btn-ghost">
              Log in with this email
            </button>
          </form>
          <Link href={continueHref} className="btn-primary pin-reveal__cta">
            Continue to games
          </Link>
        </>
      )}
    </div>
  );
}

export { EMAIL_STORAGE_KEY };
