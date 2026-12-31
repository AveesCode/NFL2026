import { randomInt } from "node:crypto";

/** Ambiguity-safe alphabet (no 0/O, 1/I/L). */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Normalize invite code for lookup (trim, upper, strip spaces/dashes). */
export function normalizeRegistrationCode(raw: string): string {
  return String(raw ?? "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "");
}

/** Human-friendly code like NFL-AB12CD. */
export function generateRegistrationCode(): string {
  let body = "";
  for (let i = 0; i < 6; i += 1) {
    body += ALPHABET[randomInt(ALPHABET.length)]!;
  }
  return `NFL-${body}`;
}

export function isValidRegistrationCodeFormat(code: string): boolean {
  const normalized = normalizeRegistrationCode(code);
  return /^NFL[A-Z0-9]{6}$/.test(normalized) || /^[A-Z0-9]{6,16}$/.test(normalized);
}
