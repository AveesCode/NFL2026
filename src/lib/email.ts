import { Resend } from "resend";

function fromAddress(): string {
  const from = process.env.EMAIL_FROM?.trim();
  if (!from) {
    throw new Error(
      "EMAIL_FROM is not set. Add a Resend from-address (e.g. NFL Challenge <onboarding@resend.dev>).",
    );
  }
  return from;
}

function client(): Resend {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    throw new Error("RESEND_API_KEY is not set. Add your Resend API key in Vercel env vars.");
  }
  return new Resend(key);
}

export async function sendOtpEmail(to: string, code: string, purpose: "register" | "reset") {
  const subject =
    purpose === "register"
      ? "Your NFL 2026 challenge verification code"
      : "Reset your NFL 2026 challenge PIN";
  const intro =
    purpose === "register"
      ? "Use this code to finish registering for the NFL 2026 Prediction Challenge."
      : "Use this code to reset your login PIN for the NFL 2026 Prediction Challenge.";

  const { error } = await client().emails.send({
    from: fromAddress(),
    to: [to],
    subject,
    text: `${intro}\n\nYour code: ${code}\n\nIt expires in 10 minutes. If you did not request this, ignore this email.`,
  });
  if (error) throw new Error(error.message || "Failed to send verification email.");
}

export async function sendPinEmail(to: string, pin: string, kind: "new" | "reset") {
  const subject =
    kind === "new" ? "Your NFL 2026 challenge login PIN" : "Your new NFL 2026 challenge login PIN";
  const { error } = await client().emails.send({
    from: fromAddress(),
    to: [to],
    subject,
    text: `Your login PIN is: ${pin}\n\nUse your email + this PIN to sign in on another device. Keep it private.`,
  });
  if (error) throw new Error(error.message || "Failed to send PIN email.");
}
