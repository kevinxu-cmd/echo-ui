
export function alignmentScoreMovement(
  summaries: readonly { alignmentScore?: number | null }[],
  roundIndex: number,
  currentScore: number | undefined | null,
): { previous: number; current: number } | null {
  if (roundIndex <= 0 || roundIndex >= summaries.length) return null;
  const previous = summaries[roundIndex - 1]?.alignmentScore;
  if (typeof previous !== "number" || !Number.isFinite(previous)) return null;
  if (typeof currentScore !== "number" || !Number.isFinite(currentScore)) return null;
  return { previous, current: currentScore };
}

export function roundNavTargets(
  roundIndex: number,
  totalRounds: number,
): { previous: number | null; next: number | null } {
  if (roundIndex < 0 || roundIndex >= totalRounds) {
    return { previous: null, next: null };
  }
  return {
    previous: roundIndex > 0 ? roundIndex - 1 : null,
    next: roundIndex < totalRounds - 1 ? roundIndex + 1 : null,
  };
}

export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    return true;
  }
  if (target.isContentEditable) return true;
  const attr = target.getAttribute("contenteditable");
  return attr === "" || attr === "true" || attr === "plaintext-only";
}
