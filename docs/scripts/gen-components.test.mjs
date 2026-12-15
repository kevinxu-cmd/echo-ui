import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { createDocParser } from "./lib/components.mjs";
import { generate, readStories } from "./gen-components.mjs";

const docsRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appRoot = path.join(docsRoot, "..");
const outDir = path.join(docsRoot, ".generated");
const parser = createDocParser(path.join(appRoot, "tsconfig.json"));

test("generates the library from the real app", { timeout: 300_000 }, async () => {
  await generate({ appRoot, docsRoot, parser });
  const data = JSON.parse(readFileSync(path.join(outDir, "components.json"), "utf8"));

  const button = data.components.find((c) => c.slug === "button");
  assert.ok(button, "Button has a page");
  assert.deepEqual(button.params.tag, { slug: "design-system", title: "Design system" });
  assert.match(button.markdown, /<StoryPreview file="ui\/atoms\/button"/);
  assert.ok(button.params.exports[0].props.some((p) => p.name === "variant"));

  // LogomarkEcho is the file's default export; the page's import line must compile.
  const logomark = data.components.find((c) => c.slug === "logomark-echo");
  assert.match(logomark.markdown, /import LogomarkEcho, \{ LogomarkEchoStatic \} from "~\/components\/ui\/atoms\/logomark-echo";/);

  const sidebar = JSON.parse(readFileSync(path.join(outDir, "sidebar.json"), "utf8"));
  assert.ok(sidebar.components.some((item) => item.link === "/components/button"));

  const index = JSON.parse(readFileSync(path.join(outDir, "index.json"), "utf8"));
  assert.equal(index.components.length, data.components.length, "every page has a card");
  assert.ok(index.tags.length > 1, "Design system plus product tags");
  const bare = index.components.filter((c) => !c.thumbnail).map((c) => c.slug);
  assert.deepEqual(bare, [], "every component has a docs-visible story for its card");

  // Most of the app's icons come in through `import * as Lucide`.
  const icons = JSON.parse(readFileSync(path.join(outDir, "icons.json"), "utf8")).icons;
  const iconNames = new Set(icons.map((icon) => icon.name));
  for (const name of ["Settings2", "KeyRound", "UserMinus", "User", "Link", "Code", "Shield"]) {
    assert.ok(iconNames.has(name), `the Icons page lists ${name}`);
  }

  for (const file of readdirSync(outDir)) {
    const text = readFileSync(path.join(outDir, file), "utf8");
    assert.doesNotMatch(text, /apps\/remix-app|\bremix\b/i, `${file} names the app's source location`);
    assert.doesNotMatch(text, /generatedAt/, `${file} carries a timestamp`);
  }

  const second = await generate({ appRoot, docsRoot, parser });
  assert.deepEqual(second.written, [], "an unchanged app rewrites nothing");
});

/** Wraps a real parser, recording each call's `files` argument, and delegates. */
function recordingParser(real) {
  const calls = [];
  return {
    calls,
    parse(files, rootFiles) {
      calls.push([...files]);
      return real.parse(files, rootFiles);
    },
  };
}

test("watch-mode re-parsing: what `changed` does to the parse set", { timeout: 300_000 }, async () => {
  const componentsDir = path.join(appRoot, "app", "components");
  const buttonFile = path.join(componentsDir, "ui", "atoms", "button.tsx");
  const cssFile = path.join(appRoot, "app", "app.css");
  const deletedFile = path.join(componentsDir, "ui", "atoms", "no-longer-exists.tsx");

  const recorder = recordingParser(parser);

  await generate({ appRoot, docsRoot, parser: recorder });
  assert.ok(recorder.calls[0].length > 1, "the first pass parses more than one file");
  assert.ok(recorder.calls[0].includes(buttonFile), "the full pass includes button.tsx");
  const fullCount = recorder.calls[0].length;

  await generate({ appRoot, docsRoot, parser: recorder, changed: new Set([buttonFile]) });
  assert.deepEqual(recorder.calls[1], [buttonFile], "a known, already-cached component file re-parses alone");

  await generate({ appRoot, docsRoot, parser: recorder, changed: new Set([cssFile]) });
  assert.equal(recorder.calls[2].length, fullCount, "a non-component change (app.css) re-parses everything");

  // R15: an empty `changed` set is "unknown change", not "nothing changed" -
  // fs.watch can deliver a null filename and still schedule a pass, so an
  // empty set must fall back to a full re-parse rather than parsing nothing.
  await generate({ appRoot, docsRoot, parser: recorder, changed: new Set() });
  assert.equal(recorder.calls[3].length, fullCount, "an empty changed set re-parses everything");

  await generate({ appRoot, docsRoot, parser: recorder, changed: new Set([deletedFile]) });
  assert.equal(recorder.calls[4].length, fullCount, "a changed file that is not a current component re-parses everything");
  const componentsText = readFileSync(path.join(outDir, "components.json"), "utf8");
  assert.ok(!componentsText.includes(deletedFile), "the made-up deleted path never reaches generated output");

  // Leave .generated/ exactly as a normal full run would: one more ordinary
  // pass, then confirm that pass changed nothing further.
  await generate({ appRoot, docsRoot, parser });
  const settled = await generate({ appRoot, docsRoot, parser });
  assert.deepEqual(settled.written, [], "a final normal pass is idempotent");
});

test("names the story file the story parser throws on", () => {
  const files = ["ui/atoms/a.stories.tsx", "ui/atoms/b.stories.tsx"].map((f) => path.join(appRoot, "app", "components", f));
  const texts = new Map(files.map((f) => [f, "export default {};"]));
  const parse = (text, file) => {
    if (file.endsWith("b.stories.tsx")) throw new Error("unexpected token");
    return { title: null, stories: [] };
  };
  assert.throws(() => readStories(files, texts, appRoot, parse), /^Error: app\/components\/ui\/atoms\/b\.stories\.tsx: the story file could not be read: unexpected token$/);
  assert.equal(readStories(files.slice(0, 1), texts, appRoot, parse).size, 1);
});
