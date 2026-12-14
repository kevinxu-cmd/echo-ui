import { expect, it } from "vitest";

import { chatIdFromPath, parseSourceParam, runIdFromPath, threadHref, withSource } from "./chat-routes";

it.each([
  ["/chat/abc", "abc"],
  [threadHref("a b/c"), "a b/c"],
  ["/chat/abc?tab=logs", "abc"],
  ["/chat/abc#top", "abc"],
  ["/chat/abc/", "abc"],
  ["/chat/%E0%A4%A", "%E0%A4%A"],
  ["", null],
  ["/chat", null],
  ["/chat/", null],
  ["/deployments/abc", null],
  ["/chat/abc/extra", null],
  ["/chat-archive/abc", null],
])("chatIdFromPath(%j) = %j", (path, expected) => {
  expect(chatIdFromPath(path)).toBe(expected);
});

it.each([
  ["/runs/r1", "r1"],
  ["/runs", null],
  ["/runs/r1/steps", null],
  ["/chat/r1", null],
])("runIdFromPath(%j) = %j", (path, expected) => {
  expect(runIdFromPath(path)).toBe(expected);
});

it.each([
  ["agent:a1", { kind: "agent", id: "a1" }],
  ["workflow:w:with:colons", { kind: "workflow", id: "w:with:colons" }],
  [null, null],
  ["", null],
  ["skill:x", null],
  ["agent:", null],
])("parseSourceParam(%j) = %j", (raw, expected) => {
  expect(parseSourceParam(raw)).toEqual(expected);
});

it("withSource encodes the source for the composer", () => {
  expect(withSource("agent", "a1")).toBe("/chat?source=agent%3Aa1");
});
