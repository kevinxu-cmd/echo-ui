// One run's steps and the scale, ticks, and bars built from them, shared by the timeline parts' stories.
import type { RunStepDetail } from "~/lib/workflows.mappers";
import { axisTicks, buildLaneScale, laneBar, type LaneBar, type LaneScale } from "~/utils/run-lanes";

export const T0 = new Date(2026, 8, 1, 11, 58, 12).getTime();
export const TOTAL_MS = 262_000;

function timed(id: string, from: number, to: number, over: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id,
    nodeId: id,
    nodeType: "agent",
    agentId: null,
    agentName: null,
    model: null,
    status: "succeeded",
    inputData: null,
    outputData: null,
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: null,
    cost: null,
    driftScore: null,
    driftFsmState: null,
    startedAt: T0 + from,
    completedAt: T0 + to,
    durationMs: to - from,
    ...over,
  };
}

/** A support run that waited four minutes on a manager: the axis compresses that wait. */
export const STEPS: RunStepDetail[] = [
  timed("classify", 0, 3_200),
  timed("policy", 3_200, 6_600),
  timed("gate", 6_600, 258_600, { nodeType: "checkpoint" }),
  timed("draft", 258_600, 261_400),
  timed("notify", 261_400, TOTAL_MS),
];

function scaleOf(): LaneScale {
  const scale = buildLaneScale(STEPS, T0, T0 + TOTAL_MS);
  if (scale == null) throw new Error("the story steps have no span");
  return scale;
}

export const SCALE = scaleOf();
export const TICKS = axisTicks(SCALE);

export function barOf(id: string): LaneBar {
  const step = STEPS.find((s) => s.id === id);
  const bar = step && laneBar(SCALE, step);
  if (!bar) throw new Error(`no story step ${id}`);
  return bar;
}
