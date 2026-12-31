"use client";

import { useEffect, useState } from "react";
import {
  continueAfterPinFlashAction,
  pinFlashToLoginAction,
} from "@/app/actions";
import type { PinFlashPayload } from "@/lib/pin-flash";

const EMAIL_STORAGE_KEY = "nfl_auth_email";

/**
 * Must-see PIN reveal after register/reset.
 * Session is not active yet — Continue / Log in activates or discards the flash.
 */
export function JoinPinReveal({ flash }: { flash: PinFlashPayload }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(EMAIL_STORAGE_KEY, flash.email);
    } catch {
      // ignore
    }
  }, [flash.email]);

  async function copyPin() {
    try {
      await navigator.clipboard.writeText(flash.pin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="pin-reveal" role="status">
      <p className="pin-reveal__label">Your login PIN</p>
      <p className={flash.emailDelivered ? "form-ok" : "form-warn"}>{flash.message}</p>
      <p className="hint">
        Log in with <strong>{flash.email}</strong> + this PIN. Copy it before continuing — it will
        not be shown again.
      </p>
      <p className="pin-reveal__code" aria-label="Login PIN">
        {flash.pin}
      </p>
      <label className="pin-reveal__copy-label">
        Copyable PIN
        <input
          className="pin-reveal__copy-input"
          readOnly
          value={flash.pin}
          aria-label="Login PIN to copy"
          onFocus={(e) => e.currentTarget.select()}
        />
      </label>
      <button type="button" className="btn-ghost" onClick={copyPin}>
        {copied ? "Copied" : "Copy login PIN"}
      </button>
      <p className="hint">
        This is your <strong>6-digit login PIN</strong> (not the verification code).
      </p>
      <form action={pinFlashToLoginAction} className="pin-reveal__login-form">
        <button type="submit" className="btn-ghost">
          I saved it — go to Log in
        </button>
      </form>
      <form action={continueAfterPinFlashAction}>
        <button type="submit" className="btn-primary pin-reveal__cta">
          I saved my PIN — continue to games
        </button>
      </form>
    </div>
  );
}
