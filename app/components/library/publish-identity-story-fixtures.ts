// Publish identities for an agent publish beside earlier versions, and beside a same-name agent.
import type { PublishIdentity } from "./publish-identity-body";

const PREVIOUS = {
  id: "a3",
  name: "Contract Analyst",
  sourceDraftId: "d1",
  sourceVersionId: "ver-3",
  ownedByUser: true,
  publishedByName: "you",
  publishedAt: Date.UTC(2026, 10, 13, 16, 2),
};

export const REPUBLISH: PublishIdentity = {
  name: "Contract Analyst",
  versionLabel: "v4",
  clash: { kind: "republish", latest: PREVIOUS, count: 3 },
  previous: { label: "v3", publishedAt: PREVIOUS.publishedAt, usage: "14 chats" },
  siblingLabels: ["v3", "v2", "v1"],
  changes: [
    { kind: "model", from: "gemini/gemini-3.1-flash-lite", to: "gemini/gemini-3.1-pro" },
    { kind: "toolsAdded", tools: ["gmail.send"] },
    { kind: "prompt", added: 212, removed: 40 },
  ],
  sameName: null,
  suggestions: ["Contract Analyst (gemini-3.1-pro)"],
  schedule: null,
  canRename: true,
};

export const SAME_NAME: PublishIdentity = {
  ...REPUBLISH,
  versionLabel: "v2",
  clash: { kind: "name", other: { ...PREVIOUS, id: "x9", sourceDraftId: "d9", ownedByUser: false, publishedByName: "Mei Lin" } },
  previous: null,
  siblingLabels: [],
  changes: null,
  sameName: {
    name: "Contract Analyst",
    publisher: "Mei Lin",
    publishedAt: Date.UTC(2026, 10, 10),
    facts: "claude-sonnet-4.5 · 40 chats",
    href: "#x9",
  },
};
