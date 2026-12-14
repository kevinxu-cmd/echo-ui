/**
 * Pure logic for `ChatTurnConfigStamp` (plan B5 / design §4.9, contract D6).
 *
 * Two producers feed the same stamp shape:
 * - `deriveTurnStamp` — live turns, captured client-side at send time (the
 *   route reconciles `modelId` from the SSE `done.model` echo).
 * - `deriveHistoricalStamp` — reloaded turns, approximated from per-chat state
 *   (agent, `rag_*`); exact unless settings changed
 *   mid-thread (documented limitation).
 */
export type ChatModelOption = {
  id: string;
  label: string;
  provider: string;
};

export type TurnStampDataroom = "whole" | "custom" | "off";
export type TurnStampRerank = "off" | "standard" | "advanced";

/** What actually ran for one assistant turn. */
export type TurnStamp = {
  agentName: string;
  modelLabel: string;
  dataroom: TurnStampDataroom;
  rerank: TurnStampRerank;
};

export type DeriveTurnStampInput = {
  agentName: string;
  modelId: string;
  models: ChatModelOption[];
  dataroomScope: TurnStampDataroom;
  rerank: TurnStampRerank;
};

function resolveModelLabel(modelId: string, models: ChatModelOption[]): string {
  return models.find((model) => model.id === modelId)?.label ?? modelId;
}

/** Build the exact stamp for a live turn at send time. */
export function deriveTurnStamp(input: DeriveTurnStampInput): TurnStamp {
  return {
    agentName: input.agentName,
    modelLabel: resolveModelLabel(input.modelId, input.models),
    dataroom: input.dataroomScope,
    rerank: input.rerank,
  };
}

/** The per-chat RAG state as reloaded from chat history. */
export type ChatRagSnapshot = {
  ragEnabled?: boolean | null;
  ragReranking?: boolean | null;
  ragRerankingType?: string | null;
  ragIncludeDocumentIds?: string[] | null;
  ragExcludeDocumentIds?: string[] | null;
};

export type DeriveHistoricalStampInput = {
  agentName: string;
  agentModelId: string;
  chatRag: ChatRagSnapshot;
  models: ChatModelOption[];
};

/** Approximate the stamp for a reloaded turn from per-chat state (D6). */
export function deriveHistoricalStamp(input: DeriveHistoricalStampInput): TurnStamp {
  const { chatRag } = input;

  let dataroom: TurnStampDataroom;
  if (chatRag.ragEnabled === false) {
    dataroom = "off";
  } else if (chatRag.ragIncludeDocumentIds != null && chatRag.ragIncludeDocumentIds.length > 0) {
    dataroom = "custom";
  } else {
    dataroom = "whole";
  }

  let rerank: TurnStampRerank;
  if (chatRag.ragReranking === false) {
    rerank = "off";
  } else if (chatRag.ragRerankingType === "llm") {
    rerank = "advanced";
  } else {
    rerank = "standard";
  }

  return {
    agentName: input.agentName,
    modelLabel: resolveModelLabel(input.agentModelId, input.models),
    dataroom,
    rerank,
  };
}

export type StampSegment =
  | { kind: "agent"; text: string }
  | { kind: "model"; text: string }
  | { kind: "dataroom"; text: string }
  | { kind: "rerank"; text: string };

/**
 * The ordered display segments for the thin line, with the omission rules:
 * the dataroom segment is omitted when off, and the rerank segment is omitted
 * when rerank is off or when the dataroom is off (rerank without retrieval is
 * meaningless).
 */
export function stampSegments(stamp: TurnStamp): StampSegment[] {
  const segments: StampSegment[] = [
    { kind: "agent", text: stamp.agentName },
    { kind: "model", text: stamp.modelLabel },
  ];
  if (stamp.dataroom !== "off") {
    segments.push({ kind: "dataroom", text: `Dataroom: ${stamp.dataroom}` });
    if (stamp.rerank !== "off") {
      segments.push({ kind: "rerank", text: `Rerank: ${stamp.rerank}` });
    }
  }
  return segments;
}
