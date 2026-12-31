import { cookies } from "next/headers";

/** Short-lived httpOnly flash so register/reset can redirect to a PIN reveal page. */
export const PIN_FLASH_COOKIE = "nfl_pin_flash";

export type PinFlashPayload = {
  pin: string;
  email: string;
  message: string;
  emailDelivered: boolean;
  /** Session token to activate only after the user acknowledges the PIN. */
  sessionToken: string;
};

function cookieBase() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
  };
}

function encodePayload(payload: PinFlashPayload): string {
  // base64url avoids cookie/encoding footguns (encodeURIComponent + Next decode races).
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function parsePayload(raw: string): PinFlashPayload | null {
  const candidates = [raw];
  try {
    candidates.push(decodeURIComponent(raw));
  } catch {
    // ignore
  }
  try {
    candidates.push(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    // ignore
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as Partial<PinFlashPayload>;
      if (
        typeof parsed.pin !== "string" ||
        !/^\d{6}$/.test(parsed.pin) ||
        typeof parsed.email !== "string" ||
        typeof parsed.message !== "string" ||
        typeof parsed.sessionToken !== "string" ||
        parsed.sessionToken.length < 8
      ) {
        continue;
      }
      return {
        pin: parsed.pin,
        email: parsed.email,
        message: parsed.message,
        emailDelivered: parsed.emailDelivered === true,
        sessionToken: parsed.sessionToken,
      };
    } catch {
      // try next candidate
    }
  }
  return null;
}

/** Write flash from a Server Action only (never from a Server Component). */
export async function setPinFlash(payload: PinFlashPayload): Promise<void> {
  if (!/^\d{6}$/.test(payload.pin)) {
    throw new Error("PIN flash requires a 6-digit PIN.");
  }
  if (!payload.sessionToken || payload.sessionToken.length < 8) {
    throw new Error("PIN flash requires a session token.");
  }
  const jar = await cookies();
  jar.set(PIN_FLASH_COOKIE, encodePayload(payload), {
    ...cookieBase(),
    maxAge: 60 * 10, // 10 minutes
  });
}

/**
 * Read-only — safe in Server Components.
 * Do NOT clear here: Next.js forbids cookies().set in RSC render.
 */
export async function getPinFlash(): Promise<PinFlashPayload | null> {
  const jar = await cookies();
  const raw = jar.get(PIN_FLASH_COOKIE)?.value;
  if (!raw) return null;
  return parsePayload(raw);
}

/** Clear flash — call only from a Server Action or Route Handler. */
export async function clearPinFlash(): Promise<void> {
  const jar = await cookies();
  jar.set(PIN_FLASH_COOKIE, "", {
    ...cookieBase(),
    maxAge: 0,
  });
}
