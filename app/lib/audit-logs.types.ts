import type { EchoState } from "~/utils/echo-fsm-colors";

export type LogEchoState = EchoState;

export type LogRoundEvent = {
  type: string;
  from: string;
  to: string;
  transitionReason: string;
  reason?: string;
};

export type LogRoundSummary = {
  round: number;
  userContent?: string;
  assistantReply?: string;
  scoringPending?: boolean;
  state?: LogEchoState;
  alignmentScore?: number;
  latencyMs?: number;
  createdAt?: string | null;
};

export type LogRoundDetail = LogRoundSummary & {
  inputTokens?: number;
  completionTokens?: number;
  topicStreak?: number;
  events?: LogRoundEvent[];
};

type LogSessionSummary = {
  totalRounds: number;
  avgAlignmentScore: number | null;
  stableRounds: number;
  driftRounds: number;
  refusalRounds: number;
};

export type LogSessionMeta = {
  runId: string;
  agent: string;
  model: string;
  startedAt: string;
  summary: LogSessionSummary;
};

export type LogChatRow = {
  _id: string;
  title: string;
  agentId: string;
  agent: string;
  model: string | null;
  totalRounds: number;
  avgAlignmentScore: number | null;
  startedAt: string;
  updatedAt?: string;
};
