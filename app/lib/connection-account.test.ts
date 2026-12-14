import { describe, expect, it } from "vitest";
import { connectionFormFields, humanizeFieldLabel } from "./connection-account";

describe("humanizeFieldLabel", () => {
  it.each([
    ["bot_token", "Bot Token"],
    ["Api key", "Api Key"],
    ["Brave Search API key", "Brave Search API Key"],
  ])("%s → %s", (raw, label) => {
    expect(humanizeFieldLabel(raw)).toBe(label);
  });
});

it("connectionFormFields marks every field required and falls back to the key for a blank label", () => {
  expect(
    connectionFormFields([
      { key: "email", label: "Email", secret: false },
      { key: "bot_token", label: "", secret: true },
    ]),
  ).toEqual([
    { key: "email", label: "Email", secret: false, required: true },
    { key: "bot_token", label: "Bot Token", secret: true, required: true },
  ]);
});
