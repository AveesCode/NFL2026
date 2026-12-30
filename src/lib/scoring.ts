/** Exact winner + both scores match → 5 points; otherwise 0. */
export function scorePrediction(
  predictedAway: number,
  predictedHome: number,
  actualAway: number | null,
  actualHome: number | null,
): number | null {
  if (actualAway === null || actualHome === null) return null;

  const predWinner =
    predictedAway === predictedHome
      ? "tie"
      : predictedAway > predictedHome
        ? "away"
        : "home";
  const actualWinner =
    actualAway === actualHome ? "tie" : actualAway > actualHome ? "away" : "home";

  const winnerOk = predWinner === actualWinner;
  const scoresOk = predictedAway === actualAway && predictedHome === actualHome;

  return winnerOk && scoresOk ? 5 : 0;
}

export function isLocked(kickoffAtIso: string, now = new Date()): boolean {
  return now.getTime() >= new Date(kickoffAtIso).getTime();
}
