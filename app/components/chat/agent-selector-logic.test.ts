import { describe, expect, it, vi } from "vitest";
import {
  derivePublisherOptions,
  deriveSelectorSort,
  filterPersonas,
  nextSelectorColSort,
  parseSelectorView,
  personaBlurb,
  readStoredSelectorView,
  resolvePersonaPublishing,
  runsCountLabel,
  sortPersonas,
  writeStoredSelectorView,
  type SelectorPersona,
} from "./agent-selector-logic";

function persona(overrides: Partial<SelectorPersona> & { id: string }): SelectorPersona {
  return {
    name: overrides.id,
    systemPrompt: "You are a helpful agent.",
    iconName: null,
    color: null,
    tags: [],
    usage: null,
    updatedAt: null,
    publishedByName: "Echo",
    ownedByUser: false,
    isDefault: true,
    ...overrides,
  };
}

const marketing = persona({
  id: "marketing",
  name: "Marketing",
  systemPrompt: "You are a senior marketing professional with b2b focus.",
  tags: ["b2b", "content", "ads"],
  usage: 1200,
  updatedAt: 300,
  publishedByName: "Echo",
  isDefault: true,
});
const legal = persona({
  id: "legal",
  name: "Legal",
  systemPrompt: "You are a senior legal professional.",
  tags: ["law"],
  usage: 890,
  updatedAt: 200,
  publishedByName: "Echo",
  isDefault: true,
});
const sales = persona({
  id: "sales",
  name: "Sales",
  systemPrompt: "You are a senior B2B sales representative.",
  tags: [],
  usage: 2100,
  updatedAt: 400,
  publishedByName: "you",
  ownedByUser: true,
  isDefault: false,
});
const health = persona({
  id: "health",
  name: "Healthcare",
  systemPrompt: "You are a senior healthcare professional.",
  tags: ["med"],
  usage: 0,
  updatedAt: 100,
  publishedByName: "Jane Doe",
  ownedByUser: false,
  isDefault: false,
});
const all = [marketing, legal, sales, health];

describe("personaBlurb", () => {
  it.each([
    ["collapses whitespace", "You are\n\na  senior\tagent.", undefined, "You are a senior agent."],
    ["falls back for an empty prompt", "   ", undefined, "Custom agent."],
    ["keeps a prompt under a custom max", "Short prompt.", 220, "Short prompt."],
  ])("%s", (_name, prompt, max, expected) => {
    expect(personaBlurb(prompt, max)).toBe(expected);
  });

  it.each([
    [undefined, 0, 96],
    [220, 96, 220],
  ])("truncates long prompts to max %s with an ellipsis", (max, above, atMost) => {
    const blurb = personaBlurb("word ".repeat(60), max);
    expect(blurb.length).toBeGreaterThan(above);
    expect(blurb.length).toBeLessThanOrEqual(atMost);
    expect(blurb.endsWith("…")).toBe(true);
  });
});

describe("filterPersonas", () => {
  it.each([
    ["blank query, all publishers", "  ", "all", all],
    ["name, case-insensitive", "LEGAL", "all", [legal]],
    ["system prompt", "healthcare professional", "all", [health]],
    ["tags", "law", "all", [legal]],
    ["publisher name", "jane", "all", [health]],
    ["Echo defaults", "", "echo", [marketing, legal]],
    ["own agents", "", "mine", [sales]],
    ["named teammate", "", "p:Jane Doe", [health]],
    ["query and publisher composed", "senior", "echo", [marketing, legal]],
    ["query and publisher with no overlap", "marketing", "mine", []],
  ])("matches %s", (_name, query, publisher, expected) => {
    expect(filterPersonas(all, { query, publisher })).toEqual(expected);
  });
});

describe("derivePublisherOptions", () => {
  it.each([
    ["only teammates", [health], ["all", "p:Jane Doe"]],
    ["Echo and own", [marketing, sales], ["all", "echo", "mine"]],
    [
      "unique teammates A-Z after the fixed options",
      [
        persona({ id: "z", publishedByName: "Zoe", isDefault: false }),
        health,
        persona({ id: "z2", publishedByName: "Zoe", isDefault: false }),
        marketing,
        sales,
      ],
      ["all", "echo", "mine", "p:Jane Doe", "p:Zoe"],
    ],
  ])("lists %s", (_name, personas, values) => {
    expect(derivePublisherOptions(personas).map((o) => o.value)).toEqual(values);
  });
});

describe("selector column sort", () => {
  it.each([
    [null, "recent", { key: "recent", dir: "desc" }],
    [null, "name", { key: "name", dir: "asc" }],
    [null, "runs", { key: "runs", dir: "desc" }],
    [{ key: "publishedBy", dir: "desc" }, "recent", { key: "publishedBy", dir: "desc" }],
  ] as const)("deriveSelectorSort(%j, %s) is %j", (override, order, expected) => {
    expect(deriveSelectorSort(override, order)).toEqual(expected);
  });

  it.each([
    [{ key: "name", dir: "asc" }, "name", { key: "name", dir: "desc" }],
    [{ key: "name", dir: "asc" }, "runs", { key: "runs", dir: "desc" }],
    [{ key: "runs", dir: "desc" }, "publishedBy", { key: "publishedBy", dir: "asc" }],
  ] as const)("nextSelectorColSort(%j, %s) is %j", (current, key, expected) => {
    expect(nextSelectorColSort(current, key)).toEqual(expected);
  });
});

describe("sortPersonas", () => {
  const anon = persona({ id: "anon", usage: null });

  it.each([
    [{ key: "name", dir: "asc" }, all, ["health", "legal", "marketing", "sales"]],
    [{ key: "runs", dir: "desc" }, [...all, anon], ["sales", "marketing", "legal", "health", "anon"]],
    [{ key: "publishedBy", dir: "asc" }, all, ["marketing", "legal", "health", "sales"]],
    [{ key: "recent", dir: "desc" }, all, ["sales", "marketing", "legal", "health"]],
  ] as const)("sorts by %j without mutating the input", (sort, input, ids) => {
    const before = input.map((p) => p.id);
    expect(sortPersonas([...input], sort).map((p) => p.id)).toEqual(ids);
    expect(input.map((p) => p.id)).toEqual(before);
  });
});

describe("count labels", () => {
  it.each([
    [1200, "1,200 runs"],
    [1, "1 run"],
    [0, null],
    [null, null],
  ])("runsCountLabel(%s) is %s", (usage, expected) => {
    expect(runsCountLabel(usage)).toBe(expected);
  });

  it.each([
    [1, "1 run", 1],
    [1200, "1,200 runs", 1200],
  ])("formats %s runs through t with a numeric count for pluralization", (usage, expected, count) => {
    const t = vi.fn((_key: string, fallback: string, opts?: Record<string, unknown>) =>
      fallback.replace("{{formatted}}", String(opts?.formatted ?? "")),
    );
    expect(runsCountLabel(usage, t)).toBe(expected);
    expect(t.mock.calls[0][2]?.count).toBe(count);
  });
});

describe("resolvePersonaPublishing", () => {
  const raw = { visibility: "org_level", created_by: "u2", created_by_name: "Jane Doe" };

  it.each([
    ["universal", { ...raw, visibility: "universal" }, { publishedByName: "Echo", ownedByUser: false, isDefault: true }],
    ["own", { ...raw, created_by: "u1" }, { publishedByName: "you", ownedByUser: true, isDefault: false }],
    ["teammate", raw, { publishedByName: "Jane Doe", ownedByUser: false, isDefault: false }],
    ["nameless teammate", { ...raw, created_by_name: null }, { publishedByName: "Unknown", ownedByUser: false, isDefault: false }],
  ])("labels a %s agent", (_name, agent, expected) => {
    expect(resolvePersonaPublishing(agent, "u1")).toEqual(expected);
  });
});

describe("view persistence", () => {
  it.each([
    ["grid", "grid"],
    ["list", "list"],
    ["table", null],
    [null, null],
  ])("parseSelectorView(%s) is %s", (raw, expected) => {
    expect(parseSelectorView(raw)).toBe(expected);
  });

  it("round-trips per key and ignores unknown stored values", () => {
    const libraryKey = "echo.agent-library.view";
    window.localStorage.clear();
    expect(readStoredSelectorView()).toBeNull();
    writeStoredSelectorView("list");
    writeStoredSelectorView("grid", libraryKey);
    expect(readStoredSelectorView()).toBe("list");
    expect(readStoredSelectorView(libraryKey)).toBe("grid");
    window.localStorage.setItem(libraryKey, "table");
    expect(readStoredSelectorView(libraryKey)).toBeNull();
    window.localStorage.clear();
  });
});
