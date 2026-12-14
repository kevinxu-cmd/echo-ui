import { describe, expect, it } from "vitest";
import {
  chatReasoningEffort,
  type LiteLLMModelOption,
  type ReasoningEffort,
} from "~/utils/models";

const model = (
  thinkingToggleable: boolean,
  reasoningEfforts: ReasoningEffort[],
): LiteLLMModelOption => ({
  id: "m",
  label: "m",
  provider: "p",
  supportsReasoning: true,
  thinkingToggleable,
  reasoningEfforts,
});

describe("chatReasoningEffort", () => {
  it.each([
    [model(true, ["none", "low", "medium", "high"]), false, "none"],
    [model(true, ["none", "low", "medium", "high"]), true, "medium"],
    [model(true, ["none", "minimal", "high"]), true, "high"],
    [model(true, ["none", "low", "high"]), true, "low"],
    [model(true, ["low", "medium", "high"]), false, "low"],
    [model(true, ["low", "medium", "high"]), true, "medium"],
    [model(false, ["high"]), true, undefined],
  ])(
    "sends the lowest effort when off, the effort nearest medium above it when on, and nothing without a toggle",
    (m, thinking, expected) => {
      expect(chatReasoningEffort(m, thinking)).toBe(expected);
    },
  );
});
