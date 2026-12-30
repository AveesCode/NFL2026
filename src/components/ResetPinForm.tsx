"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  resetPinStartAction,
  resetPinVerifyAction,
  type ActionState,
} from "@/app/actions";
import { PinReveal } from "./PinReveal";

const initial: ActionState = { ok: false };

export function ResetPinForm() {
  const [start, startAction, startPending] = useActionState(resetPinStartAction, initial);
  const [verify, verifyAction, verifyPending] = useActionState(resetPinVerifyAction, initial);

  const otpEmail = start.ok && start.step === "otp" ? start.email : undefined;
  const donePin = verify.ok && verify.step === "done" ? verify.pin : undefined;

  if (donePin) {
    return <PinReveal pin={donePin} message={verify.message} />;
  }

  if (otpEmail) {
    return (
      <form action={verifyAction} className="panel-form">
        <input type="hidden" name="email" value={otpEmail} />
        <p className="hint">
          Enter the code we sent to <strong>{otpEmail}</strong>.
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
        {verify.error ? (
          <p className="form-error" role="alert">
            {verify.error}
          </p>
        ) : null}
        <button type="submit" disabled={verifyPending} className="btn-primary">
          {verifyPending ? "Resetting…" : "Verify & get new PIN"}
        </button>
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
      <p className="hint">We&apos;ll email a code so you can set a new 6-digit login PIN.</p>
      {start.error ? (
        <p className="form-error" role="alert">
          {start.error}
        </p>
      ) : null}
      <button type="submit" disabled={startPending} className="btn-primary">
        {startPending ? "Sending…" : "Send reset code"}
      </button>
      <p className="hint">
        <Link href="/join">Back to join</Link>
      </p>
    </form>
  );
}
