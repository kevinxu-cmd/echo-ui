import { describe, expect, it } from "vitest";

import {
  filterPaletteItems,
  canvasNodesUsing,
  filterAgentFamilies,
  groupAgentVersions,
  toolAgentKeywords,
  toolAgentIconSlug,
  toolAgentTooltip,
} from "~/components/workflow/palette-model";

const agents = [
  { label: "Reconciliation", description: "Collections & payment matching" },
  { label: "Late Payment Contact", description: "Dunning & outreach" },
  { label: "Research Analyst" },
];

describe("filterPaletteItems", () => {
  it("returns every item for an empty or whitespace query", () => {
    expect(filterPaletteItems(agents, "")).toEqual(agents);
    expect(filterPaletteItems(agents, "   ")).toEqual(agents);
  });

  it("matches labels case-insensitively", () => {
    expect(filterPaletteItems(agents, "late pay").map((a) => a.label)).toEqual([
      "Late Payment Contact",
    ]);
    expect(filterPaletteItems(agents, "RECON").map((a) => a.label)).toEqual(["Reconciliation"]);
  });

  it("matches descriptions too", () => {
    expect(filterPaletteItems(agents, "dunning").map((a) => a.label)).toEqual([
      "Late Payment Contact",
    ]);
  });

  it("returns an empty list when nothing matches", () => {
    expect(filterPaletteItems(agents, "zzz")).toEqual([]);
  });

  it("matches keywords, where tool agents keep every action name", () => {
    const workspace = {
      label: "Google Workspace",
      keywords: toolAgentKeywords({
        description: "Mail and files",
        providers: ["google_gmail"],
        actions: [1, 2, 3, 4, 5, 6].map((n) => ({
          id: `a${n}`,
          name: n === 6 ? "Gmail: create draft" : `Gmail: action ${n}`,
          description: "",
          connectionKey: null,
        })),
      }),
    };
    const items = [workspace, ...agents];
    // The sixth action: past the four the tooltip lists, still searchable.
    expect(filterPaletteItems(items, "create draft").map((a) => a.label)).toEqual(["Google Workspace"]);
    expect(filterPaletteItems(items, "gmail").map((a) => a.label)).toEqual(["Google Workspace"]);
    // Tooltip boilerplate is not searched.
    expect(filterPaletteItems(items, "tools")).toEqual([]);
  });
});

describe("groupAgentVersions", () => {
  const items = [
    { label: "Triage v1", sourceDraftId: "d1", publishedAt: 100 },
    { label: "Research", sourceDraftId: "d2", publishedAt: 50 },
    { label: "Triage v3", sourceDraftId: "d1", publishedAt: 300 },
    { label: "Triage v2", sourceDraftId: "d1", publishedAt: 200 },
  ];

  it("folds copies of one draft newest first, at the newest copy's position", () => {
    const families = groupAgentVersions(items);
    expect(families.map((f) => f.versions.map((v) => v.label))).toEqual([
      ["Research"],
      ["Triage v3", "Triage v2", "Triage v1"],
    ]);
    expect(families.map((f) => f.key)).toEqual(["draft:d2", "draft:d1"]);
  });

  it("never groups agents without a draft id", () => {
    const loose = [{ label: "A" }, { label: "A" }, { label: "B", sourceDraftId: "" }, { id: "x", label: "C" }];
    const families = groupAgentVersions(loose);
    expect(families).toHaveLength(4);
    expect(families[3].key).toBe("agent:x");
  });

  it("keeps the first copy current when publish times tie or are missing", () => {
    const tied = [
      { label: "first", sourceDraftId: "d1" },
      { label: "second", sourceDraftId: "d1" },
    ];
    expect(groupAgentVersions(tied)[0].versions.map((v) => v.label)).toEqual(["first", "second"]);
  });
});

describe("filterAgentFamilies", () => {
  const families = groupAgentVersions([
    { label: "Mail Sorter", description: "Routes mail", sourceDraftId: "d1", publishedAt: 2 },
    { label: "Mail Triage", description: "Labels mail", sourceDraftId: "d1", publishedAt: 1 },
    { label: "Freight Ops", sourceDraftId: "d2", publishedAt: 3 },
  ]);

  it("returns every family, none opened, for an empty query", () => {
    expect(filterAgentFamilies(families, " ").map((m) => m.olderOnly)).toEqual([false, false]);
  });

  it("keeps a family when its current version matches", () => {
    expect(filterAgentFamilies(families, "routes")).toEqual([{ family: families[0], olderOnly: false }]);
  });

  it("flags a family that matches only in an older version", () => {
    expect(filterAgentFamilies(families, "triage")).toEqual([{ family: families[0], olderOnly: true }]);
  });

  it("drops families with no matching version", () => {
    expect(filterAgentFamilies(families, "zzz")).toEqual([]);
  });
});

describe("canvasNodesUsing", () => {
  it("counts every node running one of the ids, ignoring unbound nodes", () => {
    expect(canvasNodesUsing(["a", "b"], ["a", "a", "c", undefined, "b"])).toBe(3);
    expect(canvasNodesUsing([undefined], [undefined])).toBe(0);
  });
});

describe("toolAgentTooltip", () => {
  it("lists short action names after the count", () => {
    expect(
      toolAgentTooltip({
        description: "Send Slack messages",
        toolIds: ["slack.send_message", "slack.list_channels"],
        actions: [
          { id: "slack.send_message", name: "Slack: send message", description: "", connectionKey: null },
          { id: "slack.list_channels", name: "Slack: list channels", description: "", connectionKey: null },
        ],
      }),
    ).toBe("Send Slack messages · 2 tools: Send message, List channels");
  });

  it("elides beyond four action names", () => {
    const actions = ["a", "b", "c", "d", "e"].map((n) => ({
      id: `p.${n}`,
      name: `P: ${n}`,
      description: "",
      connectionKey: null,
    }));
    expect(
      toolAgentTooltip({ description: "", toolIds: actions.map((a) => a.id), actions }),
    ).toBe("5 tools: A, B, C, D, …");
  });

  it("appends a not-connected hint when the org lacks the connection", () => {
    expect(
      toolAgentTooltip({
        description: "Operates GitHub",
        toolIds: ["github.list_issues"],
        actions: [],
        connected: false,
      }),
    ).toBe("Operates GitHub · 1 tool - not connected; connect in Agent Settings");
  });

});

describe("toolAgentIconSlug", () => {
  it("uses the single provider for per-provider templates", () => {
    expect(
      toolAgentIconSlug({ slug: "slack", providers: ["slack"], iconName: "slack" }),
    ).toBe("slack");
  });

  it("falls back to iconName then slug when providers are empty", () => {
    expect(toolAgentIconSlug({ slug: "http", providers: [], iconName: "globe" })).toBe("globe");
    expect(toolAgentIconSlug({ slug: "http", providers: [], iconName: null })).toBe("http");
  });
});
