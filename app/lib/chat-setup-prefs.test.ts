import { beforeEach, describe, expect, it } from "vitest";
import {
  applyRerankLevel,
  loadChatSetupPrefs,
  rerankLevel,
  resolveInitialSetup,
  saveAgentPref,
  saveKnowledgePrefs,
  type KnowledgeState,
} from "./chat-setup-prefs";

const USER_ID = "user-1";
const STORAGE_KEY = `echo.chat-setup.v1:${USER_ID}`;

const knowledge: KnowledgeState = { enabled: true, rerank: false, rerankModel: "llm" };

const storedConfig = {
  agentId: "legal",
  visibility: "team_level",
  teamIds: ["team-a"],
  teamAllMembers: false,
  knowledge,
};

function seedStore(blob: Record<string, unknown>): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(blob));
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("stored prefs", () => {
  it("saving the agent keeps every other stored field, and works on an empty store", () => {
    saveAgentPref(USER_ID, "legal");
    expect(loadChatSetupPrefs(USER_ID)).toEqual({ agentId: "legal" });

    seedStore(storedConfig);
    saveAgentPref(USER_ID, "marketing");
    expect(loadChatSetupPrefs(USER_ID)).toEqual({ ...storedConfig, agentId: "marketing" });
  });

  it("saving knowledge keeps the stored agent", () => {
    seedStore(storedConfig);
    const next: KnowledgeState = { enabled: false, rerank: true, rerankModel: "cross_encoder" };
    saveKnowledgePrefs(USER_ID, next);
    expect(loadChatSetupPrefs(USER_ID)).toMatchObject({ agentId: "legal", knowledge: next });
  });

  it("resolves a legacy blob that still carries modelOverride", () => {
    seedStore({ ...storedConfig, modelOverride: "gemini/gemini-3.1-flash-lite" });
    expect(resolveInitialSetup(loadChatSetupPrefs(USER_ID), ["legal"])).toEqual(storedConfig);
  });
});

it.each([
  ["off", { rerank: false }],
  ["standard", { rerank: true, rerankModel: "cross_encoder" }],
  ["advanced", { rerank: true, rerankModel: "llm" }],
] as const)("rerank level %s maps to %j and back, keeping other fields", (level, fields) => {
  const base: KnowledgeState = { enabled: true, rerank: true, rerankModel: "cross_encoder" };
  const applied = applyRerankLevel(base, level);
  expect(applied).toEqual({ ...base, ...fields });
  expect(rerankLevel(applied)).toBe(level);
});
