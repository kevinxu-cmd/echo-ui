import { describe, expect, it } from "vitest";

import { deriveAgentTriggerState, type AgentTriggerOption } from "./chat-agent-dropdown-core";

const OPTIONS: AgentTriggerOption[] = [
  { id: "legal", name: "Legal", iconName: "Scale", color: "#0d9488", blurb: "Contract review" },
  { id: "marketing", name: "Marketing", iconName: "Megaphone", color: "#db2777" },
  { id: "sales", name: "Sales", iconName: "TrendingUp", color: "#2563eb" },
  { id: "finance", name: "Finance", iconName: "Landmark", color: "#d97706" },
];

const glyph = ({ id, iconName, color }: AgentTriggerOption) => ({ id, iconName, color });

describe("deriveAgentTriggerState", () => {
  it.each([
    [false, "selected"],
    [true, "locked"],
  ] as const)("resolves a known agent with locked=%s to %s, without the blurb", (locked, state) => {
    expect(deriveAgentTriggerState({ agentId: "legal", agentOptions: OPTIONS, locked })).toEqual({
      state,
      agent: { id: "legal", name: "Legal", iconName: "Scale", color: "#0d9488" },
    });
  });

  it.each([
    ["empty id", "", OPTIONS, false, OPTIONS.slice(0, 3)],
    ["stale id", "gone", OPTIONS, false, OPTIONS.slice(0, 3)],
    ["stale id on a locked thread", "gone", OPTIONS, true, OPTIONS.slice(0, 3)],
    ["fewer ready agents", "", OPTIONS.slice(0, 2), false, OPTIONS.slice(0, 2)],
    ["no ready agents", "", [], false, []],
  ])("degrades %s to unselected with up to three candidates", (_name, agentId, agentOptions, locked, expected) => {
    expect(deriveAgentTriggerState({ agentId, agentOptions, locked })).toEqual({
      state: "unselected",
      candidates: expected.map(glyph),
    });
  });
});
