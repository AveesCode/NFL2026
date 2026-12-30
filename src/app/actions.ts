"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  checkAdminPin,
  clearSessionCookie,
  getSessionPlayer,
  setSessionCookie,
} from "@/lib/auth";
import {
  clearGameResult,
  joinChallenge,
  setGameResult,
  syncScheduleFromNflverse,
  updateGameSchedule,
  upsertPrediction,
} from "@/lib/db";
import { easternKickoffToUtcIso } from "@/lib/nflverse";

export type ActionState = { ok: boolean; error?: string; message?: string };

export async function joinAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const displayName = String(formData.get("displayName") ?? "");
  const teamName = String(formData.get("teamName") ?? "");
  try {
    const player = await joinChallenge(displayName, teamName);
    await setSessionCookie(player.session_token);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Join failed." };
  }
  redirect("/games");
}

export async function leaveAction() {
  await clearSessionCookie();
  redirect("/join");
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
