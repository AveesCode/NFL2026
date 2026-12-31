import { cookies } from "next/headers";

/** Short-lived httpOnly flash so register/reset can redirect to a PIN reveal page. */
export const PIN_FLASH_COOKIE = "nfl_pin_flash";

export type PinFlashPayload = {
  pin: string;
  email: string;
  message: string;
  emailDelivered: boolean;
};

function cookieBase() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
  };
}

function parsePayload(raw: string): PinFlashPayload | null {
  try {
    const decoded = decodeURIComponent(raw);
    const parsed = JSON.parse(decoded) as Partial<PinFlashPayload>;
    if (
      typeof parsed.pin !== "string" ||
      !/^\d{6}$/.test(parsed.pin) ||
      typeof parsed.email !== "string" ||
      typeof parsed.message !== "string"
    ) {
      return null;
    }
    return {
      pin: parsed.pin,
      email: parsed.email,
      message: parsed.message,
      emailDelivered: parsed.emailDelivered === true,
    };
  } catch {
    return null;
  }
}

/** Write flash from a Server Action only (never from a Server Component). */
export async function setPinFlash(payload: PinFlashPayload): Promise<void> {
  if (!/^\d{6}$/.test(payload.pin)) {
    throw new Error("PIN flash requires a 6-digit PIN.");
  }
  const jar = await cookies();
  jar.set(PIN_FLASH_COOKIE, encodeURIComponent(JSON.stringify(payload)), {
    ...cookieBase(),
    maxAge: 60 * 10, // 10 minutes
  });
}

/**
 * Read-only — safe in Server Components.
 * Do NOT clear here: Next.js forbids cookies().set in RSC render (crashes /join/pin).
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
