import { describe, expect, it } from "vitest";

import {
  buildCheckMessages,
  CHECK_MESSAGES_MAX_VISIBLE,
} from "./canvas-check-messages-logic";
import type { PreflightIssue } from "./run-preflight";

function issue(over: Partial<PreflightIssue> = {}): PreflightIssue {
  return {
    code: "agent_not_linked",
    message: "Agent_1 has no agent selected. Pick one in its panel.",
    node: { kind: "agent", id: "a1" },
    blocking: true,
    ...over,
  };
}

describe("buildCheckMessages", () => {
  it("is empty before a check settles", () => {
    for (const state of ["idle", "checking"] as const) {
      expect(
        buildCheckMessages({ state, issues: [issue()], engineErrors: ["x"], engineWarnings: [] }),
      ).toEqual([]);
    }
  });

  it("collapses a clean pass to the single ready pill", () => {
    expect(
      buildCheckMessages({ state: "ready", issues: [], engineErrors: [], engineWarnings: [] }),
    ).toEqual([{ kind: "ready", key: "ready" }]);
  });

  it("keeps engine warnings on a ready verdict", () => {
    const messages = buildCheckMessages({
      state: "ready",
      issues: [],
      engineErrors: [],
      engineWarnings: ["condition c1 has no routes"],
    });
    expect(messages).toHaveLength(2);
    expect(messages[0]).toEqual({ kind: "ready", key: "ready" });
    expect(messages[1]).toMatchObject({
      kind: "note",
      text: "condition c1 has no routes",
      blocking: false,
    });
  });

  it("orders an issues verdict: issues, engine errors, warnings", () => {
    const messages = buildCheckMessages({
      state: "issues",
      issues: [issue()],
      engineErrors: ["nodes not reachable from trigger: 7f3a"],
      engineWarnings: ["merge m1 has one input"],
    });
    expect(messages.map((m) => (m.kind === "note" ? m.text : m.kind))).toEqual([
      "Agent_1 has no agent selected. Pick one in its panel.",
      "nodes not reachable from trigger: 7f3a",
      "merge m1 has one input",
    ]);
    expect(messages[0]).toMatchObject({ node: { kind: "agent", id: "a1" }, blocking: true });
    expect(messages[1]).toMatchObject({ node: null, blocking: true });
    expect(messages[2]).toMatchObject({ node: null, blocking: false });
  });

  it("copies each issue's blocking flag onto its note", () => {
    const messages = buildCheckMessages({
      state: "issues",
      issues: [issue({ blocking: false, code: "unsaved_changes" })],
      engineErrors: [],
      engineWarnings: [],
    });
    expect(messages[0]).toMatchObject({ kind: "note", blocking: false });
  });

  it("assigns unique keys to repeated issues on the same node", () => {
    const messages = buildCheckMessages({
      state: "issues",
      issues: [issue(), issue({ code: "agent_missing_input" }), issue()],
      engineErrors: [],
      engineWarnings: [],
    });
    const keys = messages.map((m) => m.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("caps the stack and says how many findings were folded", () => {
    const many = Array.from({ length: 8 }, (_, i) =>
      issue({ node: { kind: "agent", id: `a${i}` }, message: `Agent_${i} problem` }),
    );
    const messages = buildCheckMessages({
      state: "issues",
      issues: many,
      engineErrors: [],
      engineWarnings: [],
    });
    expect(messages).toHaveLength(CHECK_MESSAGES_MAX_VISIBLE);
    const last = messages[messages.length - 1];
    expect(last).toMatchObject({ kind: "note", key: "overflow", node: null, blocking: true });
    if (last.kind === "note") {
      // 8 findings, 4 shown: the overflow note owns the remaining 4.
      expect(last.text).toContain("4 more findings");
    }
  });

  it("does not cap a stack that exactly fits", () => {
    const five = Array.from({ length: CHECK_MESSAGES_MAX_VISIBLE }, (_, i) =>
      issue({ node: { kind: "agent", id: `a${i}` } }),
    );
    const messages = buildCheckMessages({
      state: "issues",
      issues: five,
      engineErrors: [],
      engineWarnings: [],
    });
    expect(messages).toHaveLength(CHECK_MESSAGES_MAX_VISIBLE);
    expect(messages.every((m) => m.key !== "overflow")).toBe(true);
  });
});
