"use client";

type Props = {
  code: string;
  email: string;
  emailDelivered?: boolean;
};

/** On-screen OTP when Resend is skipped or fails. */
export function OtpReveal({ code, email, emailDelivered = false }: Props) {
  if (emailDelivered) {
    return (
      <p className="hint">
        We emailed a code to <strong>{email}</strong>. Enter it below to continue.
      </p>
    );
  }

  return (
    <div className="otp-reveal" role="status">
      <p className="form-warn">Email not sent — copy this verification code.</p>
      <p className="otp-reveal__code" aria-label="Verification code">
        {code}
      </p>
      <p className="hint">
        Enter it below for <strong>{email}</strong>. It expires in 10 minutes.
      </p>
    </div>
  );
}
