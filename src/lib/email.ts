import { Resend } from "resend";

export type EmailDelivery = {
  sent: boolean;
  /** Why email was skipped or failed (safe for logs/docs; UI uses generic copy). */
  reason?: string;
  /** Which provider attempted the send (when applicable). */
  provider?: "mailgun" | "resend";
};

function deliveryMode(): "auto" | "screen" {
  const raw = (process.env.AUTH_DELIVERY ?? "auto").trim().toLowerCase();
  return raw === "screen" ? "screen" : "auto";
}

function fromAddress(): string | null {
  const from = process.env.EMAIL_FROM?.trim();
  return from || null;
}

function mailgunConfig(): {
  apiKey: string;
  domain: string;
  baseUrl: string;
} | null {
  const apiKey = process.env.MAILGUN_API_KEY?.trim();
  const domain = process.env.MAILGUN_DOMAIN?.trim();
  if (!apiKey || !domain) return null;
  const baseUrl = (process.env.MAILGUN_BASE_URL?.trim() || "https://api.mailgun.net").replace(
    /\/$/,
    "",
  );
  return { apiKey, domain, baseUrl };
}

function resendApiKey(): string | null {
  const key = process.env.RESEND_API_KEY?.trim();
  return key || null;
}

/** True when any provider is configured and AUTH_DELIVERY is not screen-only. */
export function emailDeliveryConfigured(): boolean {
  if (deliveryMode() === "screen") return false;
  const from = fromAddress();
  if (!from) return false;
  return Boolean(mailgunConfig() || resendApiKey());
}

/** Prefer Mailgun when MAILGUN_API_KEY + MAILGUN_DOMAIN are set; else Resend. */
export function preferredEmailProvider(): "mailgun" | "resend" | null {
  if (deliveryMode() === "screen") return null;
  if (!fromAddress()) return null;
  if (mailgunConfig()) return "mailgun";
  if (resendApiKey()) return "resend";
  return null;
}

async function sendViaMailgun(params: {
  to: string;
  subject: string;
  text: string;
  from: string;
}): Promise<EmailDelivery> {
  const cfg = mailgunConfig();
  if (!cfg) {
    return { sent: false, reason: "Mailgun not configured", provider: "mailgun" };
  }

  const url = `${cfg.baseUrl}/v3/${encodeURIComponent(cfg.domain)}/messages`;
  const body = new URLSearchParams();
  body.set("from", params.from);
  body.set("to", params.to);
  body.set("subject", params.subject);
  body.set("text", params.text);

  try {
    const auth = Buffer.from(`api:${cfg.apiKey}`).toString("base64");
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });

    if (!res.ok) {
      let detail = `Mailgun HTTP ${res.status}`;
      try {
        const json = (await res.json()) as { message?: string };
        if (json.message) detail = json.message;
      } catch {
        // ignore body parse
      }
      return { sent: false, reason: detail, provider: "mailgun" };
    }
    return { sent: true, provider: "mailgun" };
  } catch (e) {
    return {
      sent: false,
      reason: e instanceof Error ? e.message : "Mailgun send failed",
      provider: "mailgun",
    };
  }
}

async function sendViaResend(params: {
  to: string;
  subject: string;
  text: string;
  from: string;
}): Promise<EmailDelivery> {
  const key = resendApiKey();
  if (!key) {
    return { sent: false, reason: "RESEND_API_KEY missing", provider: "resend" };
  }

  try {
    const { error } = await new Resend(key).emails.send({
      from: params.from,
      to: [params.to],
      subject: params.subject,
      text: params.text,
    });
    if (error) {
      return { sent: false, reason: error.message || "Resend send failed", provider: "resend" };
    }
    return { sent: true, provider: "resend" };
  } catch (e) {
    return {
      sent: false,
      reason: e instanceof Error ? e.message : "Resend send failed",
      provider: "resend",
    };
  }
}

async function trySend(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<EmailDelivery> {
  if (deliveryMode() === "screen") {
    return { sent: false, reason: "AUTH_DELIVERY=screen" };
  }

  const from = fromAddress();
  if (!from) {
    return { sent: false, reason: "EMAIL_FROM missing" };
  }

  const provider = preferredEmailProvider();
  if (!provider) {
    return { sent: false, reason: "No email provider configured (Mailgun or Resend)" };
  }

  if (provider === "mailgun") {
    return sendViaMailgun({ ...params, from });
  }
  return sendViaResend({ ...params, from });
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
