"use client";

import Link from "next/link";
import { useState } from "react";

type Props = {
  pin: string;
  message?: string;
  emailDelivered?: boolean;
  continueHref?: string;
};

export function PinReveal({
  pin,
  message,
  emailDelivered = false,
  continueHref = "/games",
}: Props) {
  const [copied, setCopied] = useState(false);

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
      <p className="pin-reveal__label">Your login PIN</p>
      <p className={emailDelivered ? "form-ok" : "form-warn"}>
        {message ??
          (emailDelivered
            ? "Save this login PIN — you will need it to sign in later."
            : "Email not sent — copy and save this login PIN.")}
      </p>
      <p className="pin-reveal__code" aria-label="Your login PIN">
        {pin}
      </p>
      {/* Selectable field — avoids letter-spacing copy quirks on some browsers */}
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
      <p className="hint">
        This is <strong>not</strong> the verification code from the previous step. Use{" "}
        <strong>email + this 6-digit login PIN</strong> on the Log in tab.
      </p>
      <Link href={continueHref} className="btn-primary pin-reveal__cta">
        Continue to games
      </Link>
    </div>
  );
}
