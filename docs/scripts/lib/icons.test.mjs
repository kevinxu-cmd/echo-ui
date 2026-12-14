import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { buildIcons, collectIconImports, iconNodeToSvg, readIconNode, readLucideIndex } from "./icons.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const realLucide = path.join(here, "../../../node_modules/lucide-react/dist/esm");

function fakeLucide() {
  const dir = mkdtempSync(path.join(tmpdir(), "lucide-"));
  mkdirSync(path.join(dir, "icons"));
  writeFileSync(
    path.join(dir, "lucide-react.js"),
    [
      "export { default as ArrowRight, default as ArrowRightIcon, default as LucideArrowRight } from './icons/arrow-right.js';",
      "export { default as Plus, default as PlusIcon, default as LucidePlus } from './icons/plus.js';",
    ].join("\n"),
  );
  writeFileSync(
    path.join(dir, "icons", "arrow-right.js"),
    'const __iconNode = [\n  ["path", { d: "M5 12h14", key: "1ays0h" }],\n  ["path", { d: "m12 5 7 7-7 7", key: "xquz4c" }]\n];\n',
  );
  writeFileSync(path.join(dir, "icons", "plus.js"), 'const __iconNode = [["path", { d: "M5 12h14", key: "a" }]];\n');
  return dir;
}

test("collects lucide imports, ignoring types and following aliases", () => {
  const uses = collectIconImports([
    { file: "a.tsx", text: 'import { ArrowRight, type LucideIcon, Plus as PlusGlyph } from "lucide-react";' },
    { file: "b.tsx", text: "import { ArrowRight } from 'lucide-react';" },
  ]);
  assert.deepEqual([...uses.keys()].sort(), ["ArrowRight", "Plus"]);
  assert.deepEqual([...uses.get("ArrowRight")].sort(), ["a.tsx", "b.tsx"]);
});

test("collects icons used through a namespace import", () => {
  const uses = collectIconImports([
    {
      file: "a.tsx",
      text: [
        'import * as Lucide from "lucide-react";',
        "const icon: Lucide.LucideIcon = Lucide.Settings;",
        'const out = <Lucide.LogOut />, home = Lucide["House"], twice = Lucide.Settings;',
        // Not the namespace: a longer name, and a member of something else.
        "LucideX.Shield; other.Lucide.Code; Lucide.icons;",
      ].join("\n"),
    },
    { file: "b.tsx", text: "import * as Icons from 'lucide-react';\nIcons.Settings; Icons.X;" },
    // No namespace import here, so Lucide.User names nothing from lucide-react.
    { file: "c.tsx", text: 'import { Plus } from "lucide-react";\nLucide.User;' },
    { file: "d.tsx", text: 'import type * as Types from "lucide-react";\ntype P = Types.LucideProps; Types.Link;' },
  ]);
  assert.deepEqual([...uses.keys()].sort(), ["House", "LogOut", "Plus", "Settings", "X"]);
  assert.deepEqual([...uses.get("Settings")].sort(), ["a.tsx", "b.tsx"]);
});

test("maps every export alias to its icon file", () => {
  const index = readLucideIndex(fakeLucide());
  assert.equal(index.get("ArrowRightIcon"), "arrow-right");
  assert.equal(index.get("LucidePlus"), "plus");
});

test("reads an icon node without importing the module", () => {
  assert.deepEqual(readIconNode(fakeLucide(), "arrow-right"), [
    ["path", { d: "M5 12h14", key: "1ays0h" }],
    ["path", { d: "m12 5 7 7-7 7", key: "xquz4c" }],
  ]);
});

test("renders an icon node as a stroked SVG without React keys", () => {
  const svg = iconNodeToSvg([["circle", { cx: "12", cy: "12", r: "10", key: "x" }]]);
  assert.match(svg, /^<svg [^>]*viewBox="0 0 24 24"[^>]*stroke-width="2"/);
  assert.match(svg, /<circle cx="12" cy="12" r="10"\/>/);
  assert.doesNotMatch(svg, /key=/);
});

test("merges aliases of one icon and counts files once", () => {
  const { icons, unknown } = buildIcons({
    sources: [
      { file: "a.tsx", text: 'import { ArrowRight } from "lucide-react";' },
      { file: "b.tsx", text: 'import { ArrowRightIcon, Missing } from "lucide-react";' },
    ],
    lucideEsmDir: fakeLucide(),
  });
  assert.deepEqual(icons.map((i) => [i.name, i.aliases, i.count]), [["ArrowRight", ["ArrowRightIcon"], 2]]);
  assert.deepEqual(unknown, ["Missing"]);
});

test("reads the app's installed lucide-react", () => {
  const index = readLucideIndex(realLucide);
  assert.equal(index.get("ArrowRight"), "arrow-right");
  assert.ok(readIconNode(realLucide, "arrow-right").length > 0);
});
