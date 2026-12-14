import { describe, expect, it } from "vitest";

import {
  isReservedAgentTag,
  isToolAgent,
  newAgentPath,
  TOOL_AGENT_PARAM,
  toolAgentFromSearchParams,
  withoutReservedTags,
} from "./tool-agent";

describe("isToolAgent", () => {
  it.each([
    [["tool"], true],
    [["ops", "tool"], true],
    [[" Tool "], false],
    [["TOOL"], false],
    [["tools", "ops"], false],
    [[], false],
    [null, false],
    [undefined, false],
  ])("%j → %s", (tags, expected) => {
    expect(isToolAgent(tags)).toBe(expected);
  });
});

describe("reserved tags", () => {
  it("recognises the reserved tag however it is typed and strips only it", () => {
    expect(isReservedAgentTag("  TOOL ")).toBe(true);
    expect(isReservedAgentTag("tools")).toBe(false);
    expect(withoutReservedTags(["tool", "ops", "Tool", "finance"])).toEqual(["ops", "finance"]);
    expect(withoutReservedTags(undefined)).toEqual([]);
  });
});

describe("tool agent URL flag", () => {
  it("round-trips through newAgentPath and accepts only the exact flag", () => {
    for (const toolAgent of [false, true]) {
      const query = newAgentPath(toolAgent).split("?")[1] ?? "";
      expect(toolAgentFromSearchParams(new URLSearchParams(query))).toBe(toolAgent);
    }
    expect(newAgentPath(false)).toBe("/agent-library/new");
    for (const query of [`${TOOL_AGENT_PARAM}=0`, `${TOOL_AGENT_PARAM}=true`, "other=1"]) {
      expect(toolAgentFromSearchParams(new URLSearchParams(query))).toBe(false);
    }
  });
});
