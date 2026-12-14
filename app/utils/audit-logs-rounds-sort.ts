
import type { EchoState } from "./echo-fsm-colors";
import { promptPreview } from "./audit-logs-view";

type RoundsSortDir = "asc" | "desc";

type RoundsSortKey =
  | "round"
  | "prompt"
  | "state"
  | "alignmentScore"
  | "latencyMs"
  | "createdAt";

export type RoundsSort = { key: RoundsSortKey; dir: RoundsSortDir };

export const DEFAULT_ROUNDS_SORT: RoundsSort = { key: "round", dir: "asc" };

export type SortableRound = {
  round: number;
  type?: string;
  userContent?: string;
  scoringPending?: boolean;
  state?: EchoState | null;
  alignmentScore?: number | null;
  latencyMs?: number | null;
  createdAt?: string | null;
};

const STATE_SEVERITY: Record<EchoState, number> = {
  stable: 0,
  mildDrift: 1,
  moderateDrift: 2,
  severeDrift: 3,
  assistantRefusal: 4,
};

function isPending(round: SortableRound): boolean {
  return Boolean(round.scoringPending) || round.state == null;
}

type SortValue = number | string | null;

const SORT_VALUE: Record<RoundsSortKey, (round: SortableRound) => SortValue> = {
  round: (r) => r.round,
  prompt: (r) => promptPreview(r).toLowerCase(),
  state: (r) => (isPending(r) ? null : STATE_SEVERITY[r.state!]),
  alignmentScore: (r) =>
    !isPending(r) && typeof r.alignmentScore === "number" ? r.alignmentScore : null,
  latencyMs: (r) => (typeof r.latencyMs === "number" ? r.latencyMs : null),
  createdAt: (r) => {
    if (!r.createdAt) return null;
    const ts = Date.parse(r.createdAt);
    return Number.isNaN(ts) ? null : ts;
  },
};

export function defaultRoundsSortDir(key: RoundsSortKey): RoundsSortDir {
  return key === "prompt" || key === "state" ? "asc" : "desc";
}

export function isRoundsSortKey(key: string): key is RoundsSortKey {
  return Object.hasOwn(SORT_VALUE, key);
}

export function sortRounds<T extends SortableRound>(
  rounds: readonly T[],
  sort: RoundsSort,
): T[] {
  const valueOf = SORT_VALUE[sort.key];
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...rounds].sort((a, b) => {
    const va = valueOf(a);
    const vb = valueOf(b);
    if (va == null || vb == null) {
      if (va != null) return -1;
      if (vb != null) return 1;
      return a.round - b.round;
    }
    const cmp =
      typeof va === "string" ? va.localeCompare(vb as string, "en") : va - (vb as number);
    if (cmp !== 0) return sign * cmp;
    return a.round - b.round;
  });
}
