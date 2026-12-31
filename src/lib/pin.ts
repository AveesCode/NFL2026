import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";

export const PIN_LENGTH = 6;
const BCRYPT_ROUNDS = 10;

function peppered(pin: string): string {
  const pepper = process.env.AUTH_PEPPER ?? "";
  return pepper ? `${pepper}:${pin}` : pin;
}

/** Cryptographically random 6-digit PIN (000000–999999, zero-padded). */
export function generatePin(): string {
  return String(randomInt(0, 1_000_000)).padStart(PIN_LENGTH, "0");
}

/** Strip whitespace / formatting so pasted PINs still match. */
export function normalizePin(raw: string): string {
  return String(raw ?? "").replace(/\D/g, "");
}

export function isValidPinFormat(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);
}

export async function hashPin(pin: string): Promise<string> {
  const normalized = normalizePin(pin);
  if (!isValidPinFormat(normalized)) throw new Error("PIN must be 6 digits.");
  return bcrypt.hash(peppered(normalized), BCRYPT_ROUNDS);
}

export async function verifyPin(pin: string, pinHash: string): Promise<boolean> {
  const normalized = normalizePin(pin);
  if (!isValidPinFormat(normalized)) return false;
  if (!pinHash) return false;
  return bcrypt.compare(peppered(normalized), pinHash);
}
