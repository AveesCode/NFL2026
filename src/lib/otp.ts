import { createHash, randomInt } from "node:crypto";
import {
  countRecentRateEvents,
  createAuthChallenge,
  findOpenAuthChallenge,
  incrementChallengeAttempts,
  recordRateEvent,
  tryConsumeAuthChallenge,
} from "./db";

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_SEND_LIMIT = 3;
const OTP_SEND_WINDOW_MS = 15 * 60 * 1000;

function hashCode(code: string): string {
  const pepper = process.env.AUTH_PEPPER ?? "";
  return createHash("sha256").update(`${pepper}:otp:${code}`).digest("hex");
}

function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function normalizeEmail(raw: string): string {
  // Strip invisible format chars (ZWSP etc.) that survive trim() and break lookups.
  return String(raw ?? "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim()
    .toLowerCase();
}

export function isValidEmail(email: string): boolean {
  // Practical validation — ownership is proven by OTP.
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

export async function assertOtpSendAllowed(destination: string) {
  const key = `otp-send:${destination}`;
  const recent = await countRecentRateEvents(key, OTP_SEND_WINDOW_MS);
  if (recent >= OTP_SEND_LIMIT) {
    throw new Error("Too many codes sent. Wait a few minutes and try again.");
  }
  await recordRateEvent(key);
}

export async function startEmailOtp(params: {
  destination: string;
  purpose: "register" | "reset";
  meta?: Record<string, string>;
}): Promise<string> {
  const destination = normalizeEmail(params.destination);
  if (!isValidEmail(destination)) throw new Error("Enter a valid email address.");
  await assertOtpSendAllowed(destination);

  const code = generateOtpCode();
  const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();
  await createAuthChallenge({
    channel: "email",
    destination,
    purpose: params.purpose,
    codeHash: hashCode(code),
    expiresAt,
    meta: params.meta ?? null,
  });
  return code;
}

export async function verifyEmailOtp(params: {
  destination: string;
  purpose: "register" | "reset";
  code: string;
}): Promise<{ meta: Record<string, string> | null }> {
  const destination = normalizeEmail(params.destination);
  const code = params.code.trim();
  if (!/^\d{6}$/.test(code)) throw new Error("Enter the 6-digit code from your email.");

  const challenge = await findOpenAuthChallenge(destination, params.purpose);
  if (!challenge) throw new Error("No active code for that email. Request a new one.");
  if (challenge.attempt_count >= OTP_MAX_ATTEMPTS) {
    throw new Error("Too many incorrect attempts. Request a new code.");
  }
  if (new Date(challenge.expires_at).getTime() < Date.now()) {
    throw new Error("That code expired. Request a new one.");
  }

  const ok = challenge.code_hash === hashCode(code);
  if (!ok) {
    await incrementChallengeAttempts(challenge.id);
    throw new Error("Incorrect code. Try again.");
  }

  // Atomic claim — only one concurrent verify may proceed to issue a PIN.
  const claimed = await tryConsumeAuthChallenge(challenge.id);
  if (!claimed) {
    throw new Error("That code was already used. Request a new one.");
  }
  return { meta: challenge.meta };
}
