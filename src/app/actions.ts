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
  upsertPrediction,
} from "@/lib/db";

export type ActionState = { ok: boolean; error?: string };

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
