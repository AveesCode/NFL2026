"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  resetPinStartAction,
  resetPinVerifyAction,
  type ActionState,
} from "@/app/actions";
import { OtpReveal } from "./OtpReveal";
import { PinReveal } from "./PinReveal";

const initial: ActionState = { ok: false };

export function ResetPinForm() {
  const [start, startAction, startPending] = useActionState(resetPinStartAction, initial);
  const [verify, verifyAction, verifyPending] = useActionState(resetPinVerifyAction, initial);

  const otpEmail = start.ok && start.step === "otp" ? start.email : undefined;
  const donePin = verify.ok && verify.step === "done" ? verify.pin : undefined;

  if (donePin) {
    return (
      <PinReveal
        pin={donePin}
        message={verify.message}
        emailDelivered={verify.emailDelivered === true}
      />
    );
  }

  if (otpEmail) {
    return (
      <form action={verifyAction} className="panel-form">
        <input type="hidden" name="email" value={otpEmail} />
        <OtpReveal
          code={start.otp ?? ""}
          email={otpEmail}
          emailDelivered={start.emailDelivered === true}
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
            defaultValue={start.otp && start.emailDelivered === false ? start.otp : ""}
          />
        </label>
        {verify.error ? (
          <p className="form-error" role="alert">
            {verify.error}
          </p>
        ) : null}
        <button type="submit" disabled={verifyPending} className="btn-primary">
          {verifyPending ? "Resetting…" : "Verify & get new login PIN"}
        </button>
        <p className="hint">
          Next you&apos;ll get a <strong>login PIN</strong> — different from this verification code.
        </p>
        <p className="hint">
          <Link href="/join">Back to join</Link>
        </p>
      </form>
    );
  }

  return (
    <form action={startAction} className="panel-form">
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
      <p className="hint">
        We&apos;ll create a verification code (emailed when Resend works, otherwise shown on screen)
        so you can set a new 6-digit login PIN.
      </p>
      {start.error ? (
        <p className="form-error" role="alert">
          {start.error}
        </p>
      ) : null}
      <button type="submit" disabled={startPending} className="btn-primary">
        {startPending ? "Creating code…" : "Get reset code"}
      </button>
      <p className="hint">
        <Link href="/join">Back to join</Link>
      </p>
    </form>
  );
}
