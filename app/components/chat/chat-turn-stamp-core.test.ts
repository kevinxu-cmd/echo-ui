import { describe, expect, it } from "vitest";

import {
  deriveHistoricalStamp,
  deriveTurnStamp,
  stampSegments,
  type ChatModelOption,
  type DeriveHistoricalStampInput,
  type TurnStamp,
} from "./chat-turn-stamp-core";

const CATALOG: ChatModelOption[] = [
  { id: "gemini/gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite", provider: "Google" },
  { id: "gpt-4o-mini", label: "GPT-4o mini", provider: "OpenAI" },
];

describe("deriveTurnStamp", () => {
  it.each([
    ["gemini/gemini-3.1-flash-lite", "Gemini 3.1 Flash-Lite"],
    ["some-retired-model", "some-retired-model"],
  ])("labels model %s as %s and passes the config through", (modelId, modelLabel) => {
    expect(
      deriveTurnStamp({ agentName: "Legal", modelId, models: CATALOG, dataroomScope: "custom", rerank: "advanced" }),
    ).toEqual({ agentName: "Legal", modelLabel, dataroom: "custom", rerank: "advanced" });
  });
});

describe("deriveHistoricalStamp", () => {
  const base: DeriveHistoricalStampInput = {
    agentName: "Legal",
    agentModelId: "gemini/gemini-3.1-flash-lite",
    chatRag: {},
    models: CATALOG,
  };

  it("defaults to the agent model, whole dataroom, standard rerank", () => {
    expect(deriveHistoricalStamp(base)).toEqual({
      agentName: "Legal",
      modelLabel: "Gemini 3.1 Flash-Lite",
      dataroom: "whole",
      rerank: "standard",
    });
    expect(deriveHistoricalStamp({ ...base, agentModelId: "some-retired-model" }).modelLabel).toBe(
      "some-retired-model",
    );
  });

  it.each<[DeriveHistoricalStampInput["chatRag"], TurnStamp["dataroom"]]>([
    [{ ragEnabled: false, ragIncludeDocumentIds: ["doc-1"] }, "off"],
    [{ ragEnabled: true, ragIncludeDocumentIds: ["doc-1", "doc-2"] }, "custom"],
    [{ ragIncludeDocumentIds: [] }, "whole"],
    [{ ragIncludeDocumentIds: null }, "whole"],
    [{ ragEnabled: null }, "whole"],
    [{ ragExcludeDocumentIds: ["doc-9"] }, "whole"],
  ])("derives dataroom from %j as %s", (chatRag, dataroom) => {
    expect(deriveHistoricalStamp({ ...base, chatRag }).dataroom).toBe(dataroom);
  });

  it.each<[DeriveHistoricalStampInput["chatRag"], TurnStamp["rerank"]]>([
    [{ ragReranking: false, ragRerankingType: "llm" }, "off"],
    [{ ragReranking: true, ragRerankingType: "llm" }, "advanced"],
    [{ ragReranking: true, ragRerankingType: "cohere" }, "standard"],
    [{ ragRerankingType: null }, "standard"],
    [{ ragReranking: null }, "standard"],
  ])("derives rerank from %j as %s", (chatRag, rerank) => {
    expect(deriveHistoricalStamp({ ...base, chatRag }).rerank).toBe(rerank);
  });
});

describe("stampSegments", () => {
  const full: TurnStamp = {
    agentName: "Legal",
    modelLabel: "Gemini 3.1 Flash-Lite",
    dataroom: "whole",
    rerank: "standard",
  };

  it.each<[Partial<TurnStamp>, string[]]>([
    [{}, ["Legal", "Gemini 3.1 Flash-Lite", "Dataroom: whole", "Rerank: standard"]],
    [{ dataroom: "custom", rerank: "advanced" }, ["Legal", "Gemini 3.1 Flash-Lite", "Dataroom: custom", "Rerank: advanced"]],
    [{ rerank: "off" }, ["Legal", "Gemini 3.1 Flash-Lite", "Dataroom: whole"]],
    [{ dataroom: "off", rerank: "advanced" }, ["Legal", "Gemini 3.1 Flash-Lite"]],
  ])("renders %j as %j", (over, texts) => {
    expect(stampSegments({ ...full, ...over }).map((segment) => segment.text)).toEqual(texts);
  });
});
