/**
 * Echo FSM state colors — shared by Logs, chat status pills, and golden-case alignment chips.
 * Score → state thresholds mirror `DEFAULT_STATE_THRESHOLDS` in echo/constants.py.
 */

export type EchoDriftState = "stable" | "mildDrift" | "moderateDrift" | "severeDrift";

export type EchoState = EchoDriftState | "assistantRefusal";

export const ECHO_STATE_COLORS: Record<EchoState, string> = {
  stable: "var(--accent-green)",
  mildDrift: "var(--accent-yellow)",
  moderateDrift: "var(--accent-red)",
  severeDrift: "var(--accent-purple)",
  assistantRefusal: "var(--accent-blue)",
};

/** Tinted chip backgrounds — matches Logs quick-view state pills. */
export const ECHO_STATE_CHIP_TINT: Record<EchoState, { bg: string; border: string }> = {
  stable: {
    bg: "var(--accent-green-tint)",
    border: "color-mix(in srgb, var(--accent-green) 20%, transparent)",
  },
  mildDrift: {
    bg: "var(--accent-yellow-tint)",
    border: "color-mix(in srgb, var(--accent-yellow) 25%, transparent)",
  },
  moderateDrift: {
    bg: "var(--accent-red-tint)",
    border: "color-mix(in srgb, var(--accent-red) 20%, transparent)",
  },
  severeDrift: {
    bg: "var(--accent-purple-tint)",
    border: "color-mix(in srgb, var(--accent-purple) 22%, transparent)",
  },
  assistantRefusal: {
    bg: "var(--accent-blue-tint)",
    border: "color-mix(in srgb, var(--accent-blue) 28%, transparent)",
  },
};

export const ECHO_FSM_THRESHOLDS = {
  mildDrift: 65,
  moderateDrift: 55,
  severeDrift: 45,
} as const;

export function echoStateFromScore(score: number): EchoDriftState {
  if (score >= ECHO_FSM_THRESHOLDS.mildDrift) return "stable";
  if (score >= ECHO_FSM_THRESHOLDS.moderateDrift) return "mildDrift";
  if (score >= ECHO_FSM_THRESHOLDS.severeDrift) return "moderateDrift";
  return "severeDrift";
}

export function echoStateColor(state: EchoState): string {
  return ECHO_STATE_COLORS[state];
}

/** Inline chip style for Echo alignment scores (golden cases, etc.). */
export function fsmAlignmentScoreChipStyle(score: number): {
  color: string;
  backgroundColor: string;
  borderColor: string;
} {
  const state = echoStateFromScore(score);
  const tint = ECHO_STATE_CHIP_TINT[state];
  return {
    color: ECHO_STATE_COLORS[state],
    backgroundColor: tint.bg,
    borderColor: tint.border,
  };
}

export type ScoreChipColorClasses = {
  text: string;
  bg: string;
  border: string;
};

/** PEEM eval dimensions — original 80 / 60 thresholds (not Echo FSM). */
export function evalScoreChipClasses(score: number): ScoreChipColorClasses {
  if (score >= 80) {
    return {
      text: "text-[var(--accent-dark-green)]",
      bg: "bg-[var(--accent-green-tint)]",
      border: "border-[var(--accent-green-tint)]",
    };
  }
  if (score >= 60) {
    return {
      text: "text-[var(--accent-dark-yellow)]",
      bg: "bg-[var(--accent-yellow-tint)]",
      border: "border-[var(--accent-yellow-tint)]",
    };
  }
  return {
    text: "text-[var(--accent-red)]",
    bg: "bg-[var(--accent-red-tint)]",
    border: "border-[var(--accent-red-tint)]",
  };
}

export function echoStateLabel(state: EchoState): string {
  const labels: Record<EchoState, string> = {
    stable: "Stable",
    mildDrift: "Mild drift",
    moderateDrift: "Moderate drift",
    severeDrift: "Severe drift",
    assistantRefusal: "Assistant refusal",
  };
  return labels[state];
}
