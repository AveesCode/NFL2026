"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  checkAdminPin,
  clearSessionCookie,
  getSessionPlayer,
  setSessionCookie,
} from "@/lib/auth";
import { sendOtpEmail, sendPinEmail } from "@/lib/email";
import {
  adminDeletePlayer,
  adminUpdatePlayerTeam,
  clearGameResult,
  consumeRegistrationCode,
  createRegistrationCodes,
  findPlayerByEmail,
  findPlayerById,
  registerVerifiedPlayer,
  revokeRegistrationCode,
  rotatePlayerSession,
  setGameResult,
  syncScheduleFromNflverse,
  updateGameSchedule,
  updatePlayerPinHash,
  upsertPrediction,
  countRecentRateEvents,
  recordRateEvent,
} from "@/lib/db";
import { easternKickoffToUtcIso } from "@/lib/nflverse";
import { isValidEmail, normalizeEmail, startEmailOtp, verifyEmailOtp } from "@/lib/otp";
import { generatePin, hashPin, isValidPinFormat, normalizePin, verifyPin } from "@/lib/pin";
import { clearPinFlash, getPinFlash, setPinFlash } from "@/lib/pin-flash";
import { normalizeRegistrationCode } from "@/lib/registration-code";

export type ActionState = {
  ok: boolean;
  error?: string;
  message?: string;
  pin?: string;
  /** Shown when email was not delivered — copy this OTP on screen. */
  otp?: string;
  emailDelivered?: boolean;
  step?: "otp" | "done";
  email?: string;
  /** Newly generated registration codes (admin). */
  codes?: string[];
};

const LOGIN_FAIL_LIMIT = 5;
const LOGIN_FAIL_WINDOW_MS = 15 * 60 * 1000;

/**
 * After /join/pin: activate the deferred session and go to games.
 * Session is intentionally NOT set until the user acknowledges the PIN.
 */
export async function continueAfterPinFlashAction() {
  const flash = await getPinFlash();
  if (!flash) {
    redirect("/join?mode=login");
  }
  await setSessionCookie(flash.sessionToken);
  await clearPinFlash();
  redirect("/games");
}

/** After /join/pin: drop flash (no session) and open login with email prefilled. */
export async function pinFlashToLoginAction() {
  const flash = await getPinFlash();
  const email = flash?.email && isValidEmail(flash.email) ? flash.email : "";
  await clearPinFlash();
  await clearSessionCookie();
  if (email) {
    redirect(`/join?mode=login&email=${encodeURIComponent(email)}`);
  }
  redirect("/join?mode=login");
}

/**
 * Self-register gated by an admin registration code.
 * Consumes one use of the code, creates email+PIN account, shows PIN once (no OTP/Resend).
 */
export async function registerWithCodeAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const registrationCode = normalizeRegistrationCode(
    String(formData.get("registrationCode") ?? ""),
  );
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const displayName = String(formData.get("displayName") ?? "").trim();
  const teamName = String(formData.get("teamName") ?? "").trim();

  if (!registrationCode) {
    return { ok: false, error: "Enter the registration code from your admin." };
  }
  if (!isValidEmail(email)) return { ok: false, error: "Enter a valid email address." };
  if (!displayName || !teamName) {
    return { ok: false, error: "Name and team are required." };
  }
  if (displayName.length > 60 || teamName.length > 60) {
    return { ok: false, error: "Name or team is too long." };
  }

  let redirectToPin = false;
  try {
    const existing = await findPlayerByEmail(email);
    if (existing?.pin_hash) {
      return { ok: false, error: "That email is already registered. Log in with your PIN." };
    }

    // Gate first — burn a use only for a valid unused code.
    await consumeRegistrationCode(registrationCode);

    const pin = generatePin();
    const pinHash = await hashPin(pin);
    let player;
    try {
      player = await registerVerifiedPlayer({
        email,
        displayName,
        teamName,
        pinHash,
      });
    } catch (e) {
      // Code was consumed; surface a clear error (admin can issue another code).
      return {
        ok: false,
        error:
          e instanceof Error
            ? `${e.message} Your registration code was marked used — ask admin for a new one if needed.`
            : "Registration failed after using the code. Ask admin for a new code.",
      };
    }

    const stored = await findPlayerByEmail(email);
    if (!stored?.pin_hash || !(await verifyPin(pin, stored.pin_hash))) {
      return { ok: false, error: "PIN save failed. Please try registering again with a new code." };
    }

    // Optional Resend — never block or skip PIN reveal if it fails.
    let emailDelivered = false;
    try {
      const delivery = await sendPinEmail(email, pin, "new");
      emailDelivered = delivery.sent;
    } catch {
      emailDelivered = false;
    }

    const message = emailDelivered
      ? "Registered. Save your 6-digit login PIN — it was also emailed."
      : "Registered. Copy and save this 6-digit login PIN — you need it to log in.";

    // Defer session until user acknowledges PIN on /join/pin.
    // Setting the session first caused /join?mode=login → /games when flash was missing.
    await setPinFlash({
      pin,
      email,
      message,
      emailDelivered,
      sessionToken: player.session_token,
    });
    redirectToPin = true;
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not register." };
  }
  // redirect() throws; must stay outside try/catch.
  if (redirectToPin) redirect("/join/pin");
  return { ok: false, error: "Could not register." };
}

export async function loginAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const pin = normalizePin(String(formData.get("pin") ?? ""));

  if (!isValidEmail(email)) return { ok: false, error: "Enter a valid email address." };
  if (!isValidPinFormat(pin)) return { ok: false, error: "PIN must be 6 digits." };

  const failKey = `login-fail:${email}`;
  try {
    const fails = await countRecentRateEvents(failKey, LOGIN_FAIL_WINDOW_MS);
    if (fails >= LOGIN_FAIL_LIMIT) {
      return { ok: false, error: "Too many failed logins. Try again in 15 minutes or reset your PIN." };
    }

    const player = await findPlayerByEmail(email);
    if (!player) {
      await recordRateEvent(failKey);
      return {
        ok: false,
        error: "No account with that email. Register first (use the same email you joined with).",
      };
    }
    if (!player.pin_hash) {
      await recordRateEvent(failKey);
      return {
        ok: false,
        error: "That email has no login PIN yet. Register again to create one, or contact an admin.",
      };
    }

    const ok = await verifyPin(pin, player.pin_hash);
    if (!ok) {
      await recordRateEvent(failKey);
      return {
        ok: false,
        error:
          "Incorrect PIN. Use your 6-digit login PIN (not the verification code). Reset again if needed.",
      };
    }

    const token = await rotatePlayerSession(player.id);
    await setSessionCookie(token);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Login failed." };
  }
  redirect("/games");
}

export async function resetPinStartAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  if (!isValidEmail(email)) return { ok: false, error: "Enter a valid email address." };

  try {
    const player = await findPlayerByEmail(email);
    if (!player?.pin_hash) {
      return { ok: false, error: "No account with that email." };
    }
    const code = await startEmailOtp({ destination: email, purpose: "reset" });
    const delivery = await sendOtpEmail(email, code, "reset");
    if (delivery.sent) {
      return {
        ok: true,
        step: "otp",
        email,
        emailDelivered: true,
        message: "Check your email for a 6-digit code.",
      };
    }
    return {
      ok: true,
      step: "otp",
      email,
      otp: code,
      emailDelivered: false,
      message: "Email not sent — copy this verification code.",
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not start PIN reset." };
  }
}

export async function resetPinVerifyAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const code = String(formData.get("code") ?? "");

  let redirectToPin = false;
  try {
    await verifyEmailOtp({ destination: email, purpose: "reset", code });
    const player = await findPlayerByEmail(email);
    if (!player) return { ok: false, error: "No account with that email." };

    const pin = generatePin();
    const pinHash = await hashPin(pin);
    await updatePlayerPinHash(player.id, pinHash);
    // Re-read and verify so the on-screen PIN always matches pin_hash (double-submit race guard).
    const stored = await findPlayerByEmail(email);
    if (!stored?.pin_hash || !(await verifyPin(pin, stored.pin_hash))) {
      return {
        ok: false,
        error: "PIN save conflict — another reset may have finished first. Request a new code.",
      };
    }
    const token = await rotatePlayerSession(player.id);

    let emailDelivered = false;
    try {
      const delivery = await sendPinEmail(email, pin, "reset");
      emailDelivered = delivery.sent;
    } catch {
      emailDelivered = false;
    }

    const message = emailDelivered
      ? "PIN reset. Save your new login PIN (not the verification code) — it was also emailed."
      : "PIN reset. Email not sent — copy this login PIN (not the verification code).";

    // Defer session until /join/pin acknowledge — same failure mode as register.
    await setPinFlash({
      pin,
      email,
      message,
      emailDelivered,
      sessionToken: token,
    });
    redirectToPin = true;
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Reset failed." };
  }
  if (redirectToPin) redirect("/join/pin");
  return { ok: false, error: "Reset failed." };
}

/**
 * Leave clears the session cookie. Redirect to login with the player's email so
 * /join?mode=login&email=… actually renders (a plain /join?email=… link while
 * still cookied would hit join page's session redirect → /games).
 */
export async function leaveAction() {
  const player = await getSessionPlayer();
  const email = player?.email ? normalizeEmail(player.email) : "";
  await clearSessionCookie();
  if (email && isValidEmail(email)) {
    redirect(`/join?mode=login&email=${encodeURIComponent(email)}`);
  }
  redirect("/join?mode=login");
}

/** PinReveal "Log in" — same as Leave, but always lands on the login tab. */
export async function leaveToLoginAction(formData: FormData) {
  const fromForm = normalizeEmail(String(formData.get("email") ?? ""));
  const player = await getSessionPlayer();
  const email =
    (player?.email ? normalizeEmail(player.email) : "") || fromForm;
  await clearSessionCookie();
  if (email && isValidEmail(email)) {
    redirect(`/join?mode=login&email=${encodeURIComponent(email)}`);
  }
  redirect("/join?mode=login");
}

export async function savePredictionAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const player = await getSessionPlayer();
  if (!player) return { ok: false, error: "Join the challenge first." };

  const gameId = Number(formData.get("gameId"));
  const awayScore = Number(formData.get("awayScore"));
  const homeScore = Number(formData.get("homeScore"));

  try {
    await upsertPrediction(player.id, gameId, awayScore, homeScore);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Save failed." };
  }

  revalidatePath("/games");
  revalidatePath("/leaderboard");
  return { ok: true };
}

export async function adminSetScoreAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const pin = String(formData.get("pin") ?? "");
  if (!checkAdminPin(pin)) return { ok: false, error: "Invalid admin PIN." };

  const gameId = Number(formData.get("gameId"));
  const clear = formData.get("clear") === "1";

  try {
    if (clear) {
      await clearGameResult(gameId);
    } else {
      const awayScore = Number(formData.get("awayScore"));
      const homeScore = Number(formData.get("homeScore"));
      await setGameResult(gameId, awayScore, homeScore);
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Update failed." };
  }

  revalidatePath("/games");
  revalidatePath("/leaderboard");
  revalidatePath("/admin");
  return { ok: true };
}

export async function adminSyncScheduleAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const pin = String(formData.get("pin") ?? "");
  if (!checkAdminPin(pin)) return { ok: false, error: "Invalid admin PIN." };

  try {
    const result = await syncScheduleFromNflverse();
    revalidatePath("/games");
    revalidatePath("/leaderboard");
    revalidatePath("/admin");
    return { ok: true, message: result.message };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Sync failed." };
  }
}

export async function adminUpdateScheduleAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const pin = String(formData.get("pin") ?? "");
  if (!checkAdminPin(pin)) return { ok: false, error: "Invalid admin PIN." };

  const gameId = Number(formData.get("gameId"));
  const round_label = String(formData.get("roundLabel") ?? "");
  const away_team = String(formData.get("awayTeam") ?? "");
  const home_team = String(formData.get("homeTeam") ?? "");
  const kickoffLocal = String(formData.get("kickoffLocal") ?? "");
  const match = kickoffLocal.trim().match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/);
  if (!match) return { ok: false, error: "Invalid kickoff time." };

  try {
    // datetime-local is Eastern wall clock from the admin form.
    const kickoff_at = easternKickoffToUtcIso(match[1], match[2]);
    await updateGameSchedule(gameId, { round_label, away_team, home_team, kickoff_at });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Update failed." };
  }

  revalidatePath("/games");
  revalidatePath("/leaderboard");
  revalidatePath("/admin");
  return { ok: true };
}

export async function adminUpdatePlayerTeamAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const pin = String(formData.get("pin") ?? "");
  if (!checkAdminPin(pin)) return { ok: false, error: "Invalid admin PIN." };

  const playerId = Number(formData.get("playerId"));
  const teamName = String(formData.get("teamName") ?? "").trim();
  if (!Number.isFinite(playerId) || playerId <= 0) {
    return { ok: false, error: "Invalid player." };
  }
  if (!teamName) return { ok: false, error: "Team name is required." };

  try {
    await adminUpdatePlayerTeam(playerId, teamName);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Update failed." };
  }

  revalidatePath("/admin");
  revalidatePath("/leaderboard");
  revalidatePath("/games");
  return { ok: true, message: "Team updated." };
}

export async function adminDeletePlayerAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const pin = String(formData.get("pin") ?? "");
  if (!checkAdminPin(pin)) return { ok: false, error: "Invalid admin PIN." };

  const playerId = Number(formData.get("playerId"));
  if (!Number.isFinite(playerId) || playerId <= 0) {
    return { ok: false, error: "Invalid player." };
  }

  try {
    await adminDeletePlayer(playerId);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Delete failed." };
  }

  revalidatePath("/admin");
  revalidatePath("/leaderboard");
  revalidatePath("/games");
  return { ok: true, message: "Participant deleted." };
}

/** Admin generates one or more registration invite codes. */
export async function adminCreateRegistrationCodesAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const adminPin = String(formData.get("pin") ?? "");
  if (!checkAdminPin(adminPin)) return { ok: false, error: "Invalid admin PIN." };

  const count = Number(formData.get("count") ?? "1");
  const maxUses = Number(formData.get("maxUses") ?? "1");
  const label = String(formData.get("label") ?? "").trim();
  const expiresDaysRaw = String(formData.get("expiresDays") ?? "").trim();

  let expiresAt: string | null = null;
  if (expiresDaysRaw) {
    const days = Number(expiresDaysRaw);
    if (!Number.isFinite(days) || days < 1 || days > 365) {
      return { ok: false, error: "Expires in days must be 1–365, or leave blank." };
    }
    expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  }

  try {
    const created = await createRegistrationCodes({
      count,
      maxUses,
      label: label || null,
      expiresAt,
    });
    revalidatePath("/admin");
    return {
      ok: true,
      step: "done",
      codes: created.map((c) => c.code),
      message:
        created.length === 1
          ? "Registration code created — copy and share it. Shown below; also listed under Active codes."
          : `${created.length} registration codes created — copy and share. Also listed under Active codes.`,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not create codes." };
  }
}

export async function adminRevokeRegistrationCodeAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const adminPin = String(formData.get("pin") ?? "");
  if (!checkAdminPin(adminPin)) return { ok: false, error: "Invalid admin PIN." };

  const codeId = Number(formData.get("codeId"));
  if (!Number.isFinite(codeId) || codeId <= 0) {
    return { ok: false, error: "Invalid code." };
  }

  try {
    await revokeRegistrationCode(codeId);
    revalidatePath("/admin");
    return { ok: true, message: "Registration code revoked." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not revoke code." };
  }
}

/** Admin creates a participant with email + hashed login PIN (shown once). */
export async function adminCreatePlayerAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const adminPin = String(formData.get("pin") ?? "");
  if (!checkAdminPin(adminPin)) return { ok: false, error: "Invalid admin PIN." };

  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const displayName = String(formData.get("displayName") ?? "").trim();
  const teamName = String(formData.get("teamName") ?? "").trim();

  if (!isValidEmail(email)) return { ok: false, error: "Enter a valid email address." };
  if (!displayName || !teamName) {
    return { ok: false, error: "Name and team are required." };
  }
  if (displayName.length > 60 || teamName.length > 60) {
    return { ok: false, error: "Name or team is too long." };
  }

  try {
    const existing = await findPlayerByEmail(email);
    if (existing?.pin_hash) {
      return {
        ok: false,
        error: "That email already has a login PIN. Use Reset PIN on their row, or delete first.",
      };
    }

    const loginPin = generatePin();
    const pinHash = await hashPin(loginPin);
    const player = await registerVerifiedPlayer({
      email,
      displayName,
      teamName,
      pinHash,
    });
    const stored = await findPlayerByEmail(email);
    if (!stored?.pin_hash || !(await verifyPin(loginPin, stored.pin_hash))) {
      return { ok: false, error: "PIN save failed. Try again." };
    }

    revalidatePath("/admin");
    revalidatePath("/leaderboard");
    revalidatePath("/games");
    return {
      ok: true,
      step: "done",
      pin: loginPin,
      email: player.email ?? email,
      emailDelivered: false,
      message: `Created ${displayName}. Copy this login PIN and share it with them — it is shown only once.`,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not create participant." };
  }
}

/** Admin issues a new login PIN for an existing participant (shown once). */
export async function adminResetPlayerPinAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const adminPin = String(formData.get("pin") ?? "");
  if (!checkAdminPin(adminPin)) return { ok: false, error: "Invalid admin PIN." };

  const playerId = Number(formData.get("playerId"));
  if (!Number.isFinite(playerId) || playerId <= 0) {
    return { ok: false, error: "Invalid player." };
  }

  try {
    const player = await findPlayerById(playerId);
    if (!player) return { ok: false, error: "Participant not found." };
    if (!player.email) {
      return {
        ok: false,
        error: "This participant has no email. Delete and recreate with an email, or ask them to self-register.",
      };
    }

    const loginPin = generatePin();
    const pinHash = await hashPin(loginPin);
    await updatePlayerPinHash(player.id, pinHash);
    const stored = await findPlayerById(player.id);
    if (!stored?.pin_hash || !(await verifyPin(loginPin, stored.pin_hash))) {
      return { ok: false, error: "PIN save failed. Try again." };
    }
    // Invalidate any existing session cookie for this player.
    await rotatePlayerSession(player.id);

    revalidatePath("/admin");
    return {
      ok: true,
      step: "done",
      pin: loginPin,
      email: player.email,
      emailDelivered: false,
      message: `New login PIN for ${player.display_name}. Copy and share it — shown only once.`,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not reset PIN." };
  }
}
