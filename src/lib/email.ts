import { Resend } from "resend";

export type EmailDelivery = {
  sent: boolean;
  /** Why email was skipped or failed (safe to show in admin/docs context; UI uses generic copy). */
  reason?: string;
};

function deliveryMode(): "auto" | "screen" {
  const raw = (process.env.AUTH_DELIVERY ?? "auto").trim().toLowerCase();
  return raw === "screen" ? "screen" : "auto";
}

function fromAddress(): string | null {
  const from = process.env.EMAIL_FROM?.trim();
  return from || null;
}

function apiKey(): string | null {
  const key = process.env.RESEND_API_KEY?.trim();
  return key || null;
}

/** True when Resend is configured and AUTH_DELIVERY is not forced to screen-only. */
export function emailDeliveryConfigured(): boolean {
  if (deliveryMode() === "screen") return false;
  return Boolean(apiKey() && fromAddress());
}

async function trySend(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<EmailDelivery> {
  if (deliveryMode() === "screen") {
    return { sent: false, reason: "AUTH_DELIVERY=screen" };
  }

  const key = apiKey();
  const from = fromAddress();
  if (!key || !from) {
    return {
      sent: false,
      reason: !key ? "RESEND_API_KEY missing" : "EMAIL_FROM missing",
    };
  }

  try {
    const { error } = await new Resend(key).emails.send({
      from,
      to: [params.to],
      subject: params.subject,
      text: params.text,
    });
    if (error) {
      return { sent: false, reason: error.message || "Resend send failed" };
    }
    return { sent: true };
  } catch (e) {
    return {
      sent: false,
      reason: e instanceof Error ? e.message : "Resend send failed",
    };
  }
}

export async function sendOtpEmail(
  to: string,
  code: string,
  purpose: "register" | "reset",
): Promise<EmailDelivery> {
  const subject =
    purpose === "register"
      ? "Your NFL 2026 challenge verification code"
      : "Reset your NFL 2026 challenge PIN";
  const intro =
    purpose === "register"
      ? "Use this code to finish registering for the NFL 2026 Prediction Challenge."
      : "Use this code to reset your login PIN for the NFL 2026 Prediction Challenge.";

  return trySend({
    to,
    subject,
    text: `${intro}\n\nYour code: ${code}\n\nIt expires in 10 minutes. If you did not request this, ignore this email.`,
  });
}

export async function sendPinEmail(
  to: string,
  pin: string,
  kind: "new" | "reset",
): Promise<EmailDelivery> {
  const subject =
    kind === "new" ? "Your NFL 2026 challenge login PIN" : "Your new NFL 2026 challenge login PIN";
  return trySend({
    to,
    subject,
    text: `Your login PIN is: ${pin}\n\nUse your email + this PIN to sign in on another device. Keep it private.`,
  });
}
