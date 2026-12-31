import { cookies } from "next/headers";
import { findPlayerByToken } from "./db";
import type { Player } from "./types";

export const SESSION_COOKIE = "nfl_challenge_session";

export async function getSessionPlayer(): Promise<(Player & { team_name: string }) | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return findPlayerByToken(token);
}

export async function setSessionCookie(token: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 60, // 60 days
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  // Match set() attributes so production Secure cookies actually clear.
  jar.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
}

export function checkAdminPin(pin: string): boolean {
  const expected = process.env.ADMIN_PIN || "nfl2026";
  return pin === expected;
}
