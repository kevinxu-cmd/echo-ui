import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import {
  buildModel,
  collectIdentifiers,
  createDocParser,
  discoverUnits,
  splitDescription,
  STORY_FILE_ID,
  titleFromSlug,
  toExportDocs,
} from "./components.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.join(here, "../../..");

function tree(files) {
  const root = mkdtempSync(path.join(tmpdir(), "components-"));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return root;
}

test("discovers primitives, directory primitives, and feature components", () => {
  const root = tree({
    "ui/atoms/button.tsx": "",
    "ui/atoms/button.stories.tsx": "",
    "ui/atoms/button.test.tsx": "",
    "ui/organisms/data-table/index.ts": "",
    "ui/organisms/data-table/data-table.tsx": "",
    "ui/organisms/data-table/cells.tsx": "",
    "ui/organisms/data-table/cells.stories.tsx": "",
    "ui/organisms/data-table/types.ts": "",
    "agent/agent-card.tsx": "",
    "agent/agent-card.stories.tsx": "",
    "agent/builder/step.tsx": "",
    "dataroom/dataroom-data.ts": "",
    "scroll-fade.tsx": "",
  });
  const units = discoverUnits(root);
  const brief = units.map((u) => [u.kind, u.group ?? u.area, u.slug, u.id, u.files.length, u.storyFiles.length]);
  assert.deepEqual(brief, [
    ["primitive", "atoms", "button", "ui/atoms/button", 1, 1],
    ["primitive", "organisms", "data-table", "ui/organisms/data-table", 2, 1],
    ["feature", "agent", "agent-card", "agent/agent-card", 1, 1],
    ["feature", "agent", "step", "agent/builder/step", 1, 0],
    ["feature", "other", "scroll-fade", "scroll-fade", 1, 0],
  ]);
});

test("a directory component's own stories come first, ahead of its parts' stories", () => {
  const root = tree({
    "ui/organisms/data-table/index.ts": "",
    "ui/organisms/data-table/data-table.tsx": "",
    "ui/organisms/data-table/data-table.stories.tsx": "",
    "ui/organisms/data-table/cells.tsx": "",
    "ui/organisms/data-table/cells.stories.tsx": "",
  });
  const [unit] = discoverUnits(root);
  // The page opens on the table, and its card shows the table, not one cell.
  assert.deepEqual(unit.storyFiles.map((f) => path.basename(f)), ["data-table.stories.tsx", "cells.stories.tsx"]);
});

const raw = (displayName, props = {}, extra = {}) => ({ displayName, description: "", tags: {}, props, ...extra });

test("keeps components, drops cva helpers and constants, orders by source position", () => {
  const text = "export const buttonVariants = cva();\nexport const MARK = 1;\nexport function Menu() {}\nexport const MenuItem = () => null;";
  const docs = toExportDocs(text, [raw("MenuItem"), raw("buttonVariants"), raw("MARK"), raw("Menu")]);
  assert.deepEqual(docs.map((d) => d.name), ["Menu", "MenuItem"]);
});

test("prints enum props as their values and sorts required first", () => {
  const [doc] = toExportDocs("export function Select() {}", [
    raw("Select", {
      size: { name: "size", required: false, type: { name: "enum", value: [{ value: '"sm"' }, { value: '"md"' }] }, defaultValue: { value: "md" }, description: "" },
      value: { name: "value", required: true, type: { name: "string" }, defaultValue: null, description: "The selected value." },
    }),
  ]);
  assert.deepEqual(doc.props, [
    { name: "value", type: "string", required: true, defaultValue: null, description: "The selected value." },
    { name: "size", type: '"sm" | "md"', required: false, defaultValue: "md", description: null },
  ]);
});

test("marks the default export, in each form a module can declare it", () => {
  const docs = toExportDocs("export default function LogomarkEcho() {}\nexport function LogomarkEchoStatic() {}", [
    raw("LogomarkEchoStatic"),
    raw("LogomarkEcho"),
  ]);
  assert.deepEqual(docs.map((d) => [d.name, d.isDefault]), [["LogomarkEcho", true], ["LogomarkEchoStatic", false]]);
  for (const text of ["const Chip = () => null;\nexport default Chip;", "function Chip() {}\nexport { Chip as default };", "export default class Chip {}"]) {
    assert.deepEqual(toExportDocs(text, [raw("Chip")]).map((d) => d.isDefault), [true], text);
  }
  assert.deepEqual(toExportDocs("export function Chip() {}", [raw("Chip")]).map((d) => d.isDefault), [false]);
});

test("imports a default export by its default binding, the rest by name", () => {
  const units = [{ kind: "primitive", group: "atoms", area: null, slug: "logomark-echo", id: "ui/atoms/logomark-echo", files: ["/c/ui/atoms/logomark-echo.tsx"], storyFiles: [] }];
  const text = "export default function LogomarkEcho() {}\nexport function LogomarkEchoStatic() {}";
  const { components } = model({
    units,
    texts: new Map([[units[0].files[0], text]]),
    docs: new Map([[units[0].files[0], [raw("LogomarkEcho"), raw("LogomarkEchoStatic")]]]),
  });
  assert.deepEqual([components[0].defaultImport, components[0].importNames], ["LogomarkEcho", ["LogomarkEchoStatic"]]);
  assert.deepEqual(components[0].exports.map((e) => [e.name, e.isDefault]), [["LogomarkEcho", true], ["LogomarkEchoStatic", false]]);
});

test("flags @internal", () => {
  const [doc] = toExportDocs("export function Secret() {}", [raw("Secret", {}, { tags: { internal: "" } })]);
  assert.equal(doc.internal, true);
});

test("splits a description into summary and guidance", () => {
  assert.deepEqual(splitDescription("The primary action.\nIn five variants.\n\nOne per view."), {
    summary: "The primary action. In five variants.",
    guidance: "One per view.",
  });
  assert.deepEqual(splitDescription(""), { summary: null, guidance: null });
});

test("titles slugs in sentence case", () => {
  assert.equal(titleFromSlug("button-group"), "Button group");
});

test("keeps acronyms and proper nouns as written in a sentence-case title", () => {
  assert.equal(titleFromSlug("api-keys-panel"), "API keys panel");
  assert.equal(titleFromSlug("mcp-connector-section"), "MCP connector section");
  assert.equal(titleFromSlug("logs-kpi-row"), "Logs KPI row");
  assert.equal(titleFromSlug("dataroom-pdf-thumb"), "Dataroom PDF thumb");
  assert.equal(titleFromSlug("dataroom-rag-settings"), "Dataroom RAG settings");
  assert.equal(titleFromSlug("step-io"), "Step I/O");
  assert.equal(titleFromSlug("google-oauth-connect-dialog"), "Google OAuth connect dialog");
  assert.equal(titleFromSlug("echo-logo"), "Echo logo");
  assert.equal(titleFromSlug("logomark-echo"), "Logomark Echo");
  assert.equal(titleFromSlug("sso-button"), "SSO button");
  assert.equal(titleFromSlug("export-csv-url-id"), "Export CSV URL ID");
  assert.equal(titleFromSlug("ai-summary"), "AI summary");
  // Only whole words: a word that merely contains an acronym is left alone.
  assert.equal(titleFromSlug("rapid-idle"), "Rapid idle");
});

const story = (exportName, extra = {}) => ({ exportName, name: exportName, description: null, docs: true, code: "<X />", minHeight: null, ...extra });

function model(overrides = {}) {
  const units = overrides.units ?? [
    { kind: "primitive", group: "atoms", area: null, slug: "button", id: "ui/atoms/button", files: ["/c/ui/atoms/button.tsx"], storyFiles: ["/c/ui/atoms/button.stories.tsx"] },
    { kind: "primitive", group: "atoms", area: null, slug: "use-thing", id: "ui/atoms/use-thing", files: ["/c/ui/atoms/use-thing.tsx"], storyFiles: [] },
    { kind: "feature", group: null, area: "agent", slug: "agent-card", id: "agent/agent-card", files: ["/c/agent/agent-card.tsx"], storyFiles: [] },
    { kind: "feature", group: null, area: "legal", slug: "terms", id: "legal/terms", files: ["/c/legal/terms.tsx"], storyFiles: [] },
    { kind: "feature", group: null, area: "labs", slug: "lab", id: "labs/lab", files: ["/c/labs/lab.tsx"], storyFiles: [] },
  ];
  return buildModel({
    componentsDir: "/c",
    units,
    texts: overrides.texts ?? new Map(units.flatMap((u) => u.files.map((f) => [f, overrides.text ?? "export function X() {}"]))),
    docs: overrides.docs ?? new Map([
      ["/c/ui/atoms/button.tsx", [raw("Button", {}, { description: "The primary action.\n\nOne per view." })]],
      ["/c/ui/atoms/use-thing.tsx", []],
      ["/c/agent/agent-card.tsx", [raw("AgentCard", {}, { description: "An agent at a glance." })]],
      ["/c/legal/terms.tsx", [raw("Terms")]],
      ["/c/labs/lab.tsx", [raw("Lab", {}, { description: "Lab." })]],
    ]),
    stories: overrides.stories ?? new Map([
      ["/c/ui/atoms/button.stories.tsx", { title: "Atoms/Button", stories: [story("Playground", { docs: false }), story("Variants")] }],
    ]),
    areas: overrides.areas ?? { agent: { title: "Agents", slug: "agents", intro: "Build and publish agents.", order: 1 }, legal: { title: "Legal", order: 2, exclude: true } },
  });
}

test("builds one flat, alphabetical list with a tag on every component", () => {
  const { components } = model();
  assert.deepEqual(components.map((c) => [c.slug, c.title, c.tag.title]), [
    ["agent-card", "Agent card", "Agents"],
    ["button", "Button", "Design system"],
    ["lab", "Lab", "Labs"],
  ]);
  const button = components.find((c) => c.slug === "button");
  assert.deepEqual(
    [button.kind, button.name, button.importPath, button.summary, button.guidance],
    ["primitive", "Button", "~/components/ui/atoms/button", "The primary action.", "One per view."],
  );
  assert.deepEqual(button.stories.map((s) => [s.exportName, s.file]), [["Variants", "ui/atoms/button"]]);
});

test("skips a file with no readable component, silently when it exports no rendering of its own", () => {
  const { components, warnings } = model();
  assert.ok(!components.some((c) => c.slug === "use-thing"));
  assert.ok(!warnings.some((w) => w.includes("ui/atoms/use-thing")));
});

const labUnit = (slug) => ({ kind: "feature", group: null, area: "labs", slug, id: `labs/${slug}`, files: [`/c/labs/${slug}.tsx`], storyFiles: [] });
const LABS = { labs: { title: "Labs", order: 1, intro: "Labs." } };

test("warns about a file with no readable component only when one of its exports renders JSX", () => {
  const sources = {
    // Constants and plain helpers: nothing to render, so nothing to report.
    constants: 'export const LABEL = "x";\nexport function formatLabel(v: string) { return v; }',
    // A hook module: JSX in a private cell and in the hook itself is not a component.
    "use-columns": "function Cell() { return <span />; }\nexport function useColumns() { return [{ cell: () => <Cell /> }]; }",
    // Exports that render JSX yet come back from neither docgen nor the AST scan.
    wrapped: "export const Wrapped = withRouter(function Inner() { return <div />; });",
    "render-badge": "export function renderBadge() { return <span />; }",
  };
  const units = Object.keys(sources).map(labUnit);
  const { components, warnings } = model({
    units,
    texts: new Map(units.map((u) => [u.files[0], sources[u.slug]])),
    docs: new Map(units.map((u) => [u.files[0], []])),
    areas: LABS,
  });
  assert.equal(components.length, 0);
  assert.deepEqual(warnings.map((w) => w.split(":")[0]).sort(), ["labs/render-badge", "labs/wrapped"]);
});

test("an @internal export named after its file keeps the whole page out, even beside public exports", () => {
  const units = [labUnit("gadget")];
  const { components, warnings } = model({
    units,
    docs: new Map([["/c/labs/gadget.tsx", [raw("Gadget", {}, { tags: { internal: "" } }), raw("GadgetPart", {}, { description: "A part." })]]]),
    areas: LABS,
  });
  assert.deepEqual(components, []);
  assert.deepEqual(warnings, []);
});

test("lists tags in order, honors exclude, and titles unmapped areas", () => {
  const { tags, coverage } = model();
  assert.deepEqual(tags.map((t) => [t.slug, t.title, t.count]), [
    ["design-system", "Design system", 1],
    ["agents", "Agents", 1],
    ["labs", "Labs", 1],
  ]);
  assert.deepEqual(coverage.noIntro, ["labs"]);
  assert.deepEqual(coverage.noStory.sort(), ["agent/agent-card", "labs/lab"]);
});

test("picks the first docs-visible story as the thumbnail, fixed height or not", () => {
  const { components } = model({
    stories: new Map([
      [
        "/c/ui/atoms/button.stories.tsx",
        {
          title: "Atoms/Button",
          stories: [story("Hidden", { docs: false }), story("Closed", { minHeight: 272 }), story("Disabled")],
        },
      ],
    ]),
  });
  assert.equal(components.find((c) => c.slug === "button").thumbnail.exportName, "Closed");
  assert.equal(components.find((c) => c.slug === "agent-card").thumbnail, null);
});

test("leads a page with the export named after its file, then one containing that name, never an @internal one", () => {
  const unit = (slug) => ({ kind: "feature", group: null, area: "workflow", slug, id: `workflow/${slug}`, files: [`/c/workflow/${slug}.tsx`], storyFiles: [] });
  const units = [unit("canvas"), unit("step-io"), unit("editor-bits"), unit("helpers"), unit("provider-icons")];
  const { components } = model({
    units,
    areas: { workflow: { title: "Workflows", order: 1 } },
    docs: new Map([
      // Nothing is named Canvas; WorkflowCanvas carries the name, ahead of an
      // earlier-positioned internal type and an earlier helper component.
      ["/c/workflow/canvas.tsx", [raw("PickerOption", {}, { tags: { internal: "" } }), raw("PickerOptions"), raw("WorkflowCanvas", {}, { description: "The editor canvas." })]],
      // Case aside: StepIO is step-io.tsx's own component.
      ["/c/workflow/step-io.tsx", [raw("StatusChip"), raw("StepIO", {}, { description: "One step's input and output." })]],
      // No name match at all: the first export that is not @internal.
      ["/c/workflow/editor-bits.tsx", [raw("HiddenThing", {}, { tags: { internal: "" } }), raw("Toolbar", {}, { description: "A toolbar." })]],
      // Every export is @internal: no page.
      ["/c/workflow/helpers.tsx", [raw("HelperA", {}, { tags: { internal: "" } })]],
      // A plural file name matches its singular.
      ["/c/workflow/provider-icons.tsx", [raw("BraveIcon"), raw("ProviderIcon", {}, { description: "A provider's logo." })]],
    ]),
  });
  const bySlug = Object.fromEntries(components.map((c) => [c.slug, c]));
  assert.deepEqual(Object.keys(bySlug).sort(), ["canvas", "editor-bits", "provider-icons", "step-io"]);
  assert.deepEqual(bySlug["provider-icons"].importNames, ["ProviderIcon", "BraveIcon"]);
  assert.deepEqual([bySlug.canvas.name, bySlug.canvas.summary], ["WorkflowCanvas", "The editor canvas."]);
  assert.deepEqual(bySlug.canvas.importNames, ["WorkflowCanvas", "PickerOptions"]);
  assert.deepEqual([bySlug["step-io"].name, bySlug["step-io"].importNames], ["StepIO", ["StepIO", "StatusChip"]]);
  assert.deepEqual([bySlug["editor-bits"].name, bySlug["editor-bits"].importNames], ["Toolbar", ["Toolbar"]]);
});

test("omits an @internal primary export", () => {
  const { components } = model({
    docs: new Map([["/c/ui/atoms/button.tsx", [raw("Button", {}, { tags: { internal: "" } })]]]),
    units: [{ kind: "primitive", group: "atoms", area: null, slug: "button", id: "ui/atoms/button", files: ["/c/ui/atoms/button.tsx"], storyFiles: [] }],
  });
  assert.equal(components.length, 0);
});

const primitive = (group, slug) => ({ kind: "primitive", group, area: null, slug, id: `ui/${group}/${slug}`, files: [`/c/ui/${group}/${slug}.tsx`], storyFiles: [] });
const feature = (area, slug) => ({ kind: "feature", group: null, area, slug, id: `${area}/${slug}`, files: [`/c/${area}/${slug}.tsx`], storyFiles: [] });
const docsFor = (units) => new Map(units.map((u) => [u.files[0], [raw("Thing")]]));

test("prefixes a feature slug that is not unique with its tag's slug, and keeps primitives bare", () => {
  const units = [primitive("molecules", "menu"), feature("user-management", "menu"), feature("agent", "menu"), feature("chat", "picker")];
  const { components } = model({
    units,
    docs: docsFor(units),
    areas: { "user-management": { title: "Members and teams", slug: "team", order: 1 }, agent: { title: "Agents", order: 2 }, chat: { title: "Chat", order: 3 } },
  });
  // An area without a slug of its own uses its folder name.
  assert.deepEqual(components.map((c) => c.slug).sort(), ["agent-menu", "menu", "picker", "team-menu"]);
});

test("a tag's URL comes from its slug, so retitling a tag changes no URL", () => {
  const units = [feature("user-management", "menu"), primitive("molecules", "menu")];
  const slugs = (title) => {
    const { components, tags } = model({ units, docs: docsFor(units), areas: { "user-management": { title, slug: "members-and-teams", order: 1 } } });
    return [tags.map((t) => t.slug), components.map((c) => c.slug).sort()];
  };
  const expected = [["design-system", "members-and-teams"], ["members-and-teams-menu", "menu"]];
  assert.deepEqual(slugs("Members and teams"), expected);
  assert.deepEqual(slugs("People"), expected);
});

test("fails, naming the area, on a tag slug that is malformed, taken, or reserved", () => {
  const units = [feature("chat", "picker"), feature("runs", "list")];
  const run = (areas) => () => model({ units, docs: docsFor(units), areas });
  assert.throws(run({ chat: { title: "Chat", slug: "Chat Page" } }), /^Error: areas\.json: "chat" has the slug "Chat Page"/);
  assert.throws(run({ chat: { title: "Chat", slug: "work" }, runs: { title: "Runs", slug: "work" } }), /^Error: areas\.json: "runs" has the slug "work", which "chat" already uses/);
  assert.throws(run({ chat: { title: "Chat", slug: "design-system" } }), /^Error: areas\.json: "chat" has the slug "design-system", which is reserved/);
  assert.throws(run({ chat: { title: "Chat", slug: "all" } }), /which is reserved/);
});

test("fails, naming the file, when the preview harness would reject a story file's name", () => {
  for (const name of ["Chip.stories.tsx", "chip.v2.stories.tsx"]) {
    const units = [{ ...labUnit("chip"), storyFiles: [`/c/labs/${name}`] }];
    const run = (stories) => model({ units, areas: LABS, docs: new Map([["/c/labs/chip.tsx", [raw("Chip")]]]), stories });
    const escaped = name.replace(/\./g, "\\.");
    assert.throws(() => run(new Map([[`/c/labs/${name}`, { title: null, stories: [story("Default")] }]])), new RegExp(`^Error: labs/${escaped}: `));
    // A file whose stories the docs never show is never requested, so its name does not matter.
    assert.doesNotThrow(() => run(new Map([[`/c/labs/${name}`, { title: null, stories: [story("Default", { docs: false })] }]])));
  }
});

test("accepts exactly the story file ids the preview harness accepts", () => {
  const protocol = readFileSync(path.join(appRoot, ".storybook/embed/protocol.ts"), "utf8");
  const harness = /^const FILE = \/(.+)\/;$/m.exec(protocol)?.[1];
  assert.equal(STORY_FILE_ID.source, harness);
});

test("fails on a reserved slug or a collision that prefixing cannot fix", () => {
  const reserved = [primitive("atoms", "embed")];
  assert.throws(() => model({ units: reserved, docs: docsFor(reserved) }), /reserved/);
  const twins = [primitive("atoms", "card"), primitive("molecules", "card")];
  assert.throws(() => model({ units: twins, docs: docsFor(twins) }), /ui\/atoms\/card.*ui\/molecules\/card/);
});

test("collects SCREAMING_CASE consts as code identifiers", () => {
  assert.deepEqual(
    collectIdentifiers(["export const TABLE_ROW_FOCUS_CLASS = 'x';\nconst MAX = 1;\nlet A_B_C = 2;\n// NOT_A_DECL"]),
    ["A_B_C", "TABLE_ROW_FOCUS_CLASS"],
  );
});

test("a const read from the environment is not an identifier the leak check may allow", () => {
  const source = [
    'const API_BASE_URL = process.env.API_BASE_URL ?? "http://127.0.0.1:8000";',
    "export const PUBLIC_SITE_URL =",
    "  import.meta.env.VITE_SITE_URL;",
    'const SESSION_COOKIE_NAME: string = String(process.env.SESSION_COOKIE ?? "s");',
    "const ROW_HEIGHT_PX = 32;",
  ].join("\n");
  assert.deepEqual(collectIdentifiers([source]), ["ROW_HEIGHT_PX"]);
});

test("reads real props with docgen: variants kept, DOM attributes dropped", () => {
  const parser = createDocParser(path.join(appRoot, "tsconfig.json"));
  const button = path.join(appRoot, "app/components/ui/atoms/button.tsx");
  const docs = parser.parse([button], [button]).get(button);
  const names = docs.find((d) => d.displayName === "Button").props;
  assert.ok("variant" in names && "size" in names && "isLoading" in names);
  assert.ok(!("onClick" in names) && !("type" in names));
});

test("names a default-exported component after its declaration, with its props", () => {
  const parser = createDocParser(path.join(appRoot, "tsconfig.json"));
  const logomark = path.join(appRoot, "app/components/ui/atoms/logomark-echo.tsx");
  const docs = parser.parse([logomark], [logomark]).get(logomark);
  const doc = docs.find((d) => d.displayName === "LogomarkEcho");
  assert.ok(doc, "expected the default export under its declared name");
  assert.ok("height" in doc.props && "paused" in doc.props);
  assert.ok(!docs.some((d) => d.displayName === "logomarkecho"));
});

test("supplements a real zero-parameter component docgen alone would miss", () => {
  const parser = createDocParser(path.join(appRoot, "tsconfig.json"));
  const glyph = path.join(appRoot, "app/components/runs/workflow-glyph.tsx");
  const docs = parser.parse([glyph], [glyph]).get(glyph);
  const doc = docs.find((d) => d.displayName === "WorkflowGlyph");
  assert.ok(doc, "expected WorkflowGlyph to be supplemented from the AST");
  assert.deepEqual(doc.props, {});
});

test("names the file when docgen throws on it", () => {
  const root = tree({
    "fine.tsx": "export function Fine(props: { a: string }) { return <div>{props.a}</div>; }",
    "broken.tsx": "export function Broken(props: { a: string }) { return <div>{props.a}</div>; }",
  });
  const files = ["fine.tsx", "broken.tsx"].map((f) => path.join(root, f));
  // A resolver that throws stands in for docgen failing on one file.
  const parser = createDocParser(path.join(appRoot, "tsconfig.json"), {
    componentNameResolver: (exp, source) => {
      if (source.fileName.endsWith("broken.tsx")) throw new Error("unexpected node");
      return undefined;
    },
  });
  assert.throws(() => parser.parse(files, files), (error) => {
    assert.match(error.message, /broken\.tsx: docgen could not read this file: unexpected node$/);
    assert.doesNotMatch(error.message, /fine\.tsx/);
    return true;
  });
});

test("finds function, arrow, and memo/forwardRef component candidates, skips non-components", () => {
  const root = tree({
    "candidates.tsx": [
      "export function Banner() {",
      "  return <div>Banner</div>;",
      "}",
      "export const Chip = () => <span>Chip</span>;",
      "export const Wrapped = memo(function Wrapped() {",
      "  return <div>Wrapped</div>;",
      "});",
      'export const Colors = { primary: "blue" };',
      "/** @internal */",
      "export function Hidden() {",
      "  return <div>Hidden</div>;",
      "}",
      "export function Driver() {",
      "  useEffect(() => {}, []);",
      "  return null;",
      "}",
    ].join("\n"),
  });
  const file = path.join(root, "candidates.tsx");
  const parser = createDocParser(path.join(appRoot, "tsconfig.json"));
  const docs = parser.parse([file], [file]).get(file);
  const names = docs.map((d) => d.displayName);
  assert.ok(names.includes("Banner"), "expected a zero-parameter function declaration");
  assert.ok(names.includes("Chip"), "expected a zero-parameter arrow function");
  assert.ok(names.includes("Wrapped"), "expected a memo()-wrapped function");
  assert.ok(!names.includes("Colors"), "an object literal is not a component");
  assert.ok(!names.includes("Driver"), "a headless driver with no JSX in its body is not a component");
  const hidden = docs.find((d) => d.displayName === "Hidden");
  assert.ok(hidden);
  assert.equal(hidden.tags.internal, "");
});
