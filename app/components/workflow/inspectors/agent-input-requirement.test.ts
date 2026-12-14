import { describe, expect, it } from "vitest";
import { agentInputFieldState } from "./agent-input-requirement";

describe("agentInputFieldState", () => {
  it.each([
    { required: true, value: "", invalid: true },
    { required: true, value: "   \n ", invalid: true },
    { required: true, value: "summarize the ticket", invalid: false },
    { required: false, value: "", invalid: false },
  ])("required=$required value=$value -> invalid=$invalid", ({ required, value, invalid }) => {
    const s = agentInputFieldState({ required, value, isToolAgent: false });
    expect(s.required).toBe(required);
    expect(s.invalid).toBe(invalid);
  });
});
