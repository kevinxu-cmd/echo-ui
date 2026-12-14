import { describe, expect, it } from "vitest";

import { buildChatRecentRows, CHAT_RECENTS_COUNT, formatRecentTimestamp } from "./chat-recents";

const AGENTS = [
  { id: "a1", name: "Support Triage", iconName: "headset", color: "#3b76f6" },
  { id: "a2", name: "Contract Review", iconName: null, color: null },
];

function chat(id: string, agentId: string, title: string | null, updatedAt: number) {
  return { id, agentId, title, updatedAt };
}

describe("buildChatRecentRows", () => {
  it("orders by updatedAt descending and caps the list", () => {
    const chats = Array.from({ length: 9 }, (_, i) => chat(`c${i}`, "a1", `Chat ${i}`, i * 1000));
    const rows = buildChatRecentRows(chats, AGENTS);
    expect(rows).toHaveLength(CHAT_RECENTS_COUNT);
    expect(rows.map((r) => r.id)).toEqual(["c8", "c7", "c6", "c5", "c4", "c3"]);
  });

  it("joins the agent, leaving an unknown agent and a missing title null", () => {
    const rows = buildChatRecentRows([chat("c1", "a1", "Ticket 8841", 20), chat("c2", "gone", null, 10)], AGENTS);
    expect(rows).toEqual([
      { id: "c1", title: "Ticket 8841", agentName: "Support Triage", iconName: "headset", color: "#3b76f6", updatedAt: 20 },
      { id: "c2", title: null, agentName: null, iconName: null, color: null, updatedAt: 10 },
    ]);
  });

  it("applies optimistic renames and drops optimistic deletes", () => {
    const chats = [chat("c1", "a1", "Old", 20), chat("c2", "a2", "Keep", 10)];
    const rows = buildChatRecentRows(chats, AGENTS, {
      renamedTitles: new Map([["c1", "New"]]),
      deletedIds: new Set(["c2"]),
    });
    expect(rows.map((r) => [r.id, r.title])).toEqual([["c1", "New"]]);
  });
});

it.each([
  ["today", Date.UTC(2026, 8, 11, 16, 38), Date.UTC(2026, 8, 11, 18, 0), "UTC", "16:38"],
  ["just after midnight", Date.UTC(2026, 8, 11, 0, 5), Date.UTC(2026, 8, 11, 18, 0), "UTC", "00:05"],
  ["an older day", Date.UTC(2026, 8, 8, 16, 38), Date.UTC(2026, 8, 11, 18, 0), "UTC", "Sep 8"],
  ["yesterday, minutes ago", Date.UTC(2026, 8, 10, 23, 59), Date.UTC(2026, 8, 11, 0, 1), "UTC", "Sep 10"],
  // 16:30 UTC on Sep 10 is already 00:30 on Sep 11 in Taipei, the same day as "now" there.
  ["today in the viewer's zone", Date.UTC(2026, 8, 10, 16, 30), Date.UTC(2026, 8, 11, 2, 0), "Asia/Taipei", "00:30"],
])("formatRecentTimestamp: %s", (_case, at, now, timeZone, expected) => {
  expect(formatRecentTimestamp(at, now, timeZone)).toBe(expected);
});
