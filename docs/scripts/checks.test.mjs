import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { isEmbedOutput, scan } from "./checks.mjs";

const none = new Set();
const checks = fileURLToPath(new URL("./checks.mjs", import.meta.url));

test("page text is scanned for internal terms", () => {
  assert.deepEqual(scan("Runs on the Celery worker.", { secretsOnly: false, identifiers: none }).map((h) => h.match), ["Celery"]);
});

test("a constant declared in the app is not an env var", () => {
  const text = "rowMinWidthClass={TABLE_ROW_FOCUS_CLASS}";
  assert.equal(scan(text, { secretsOnly: false, identifiers: none }).length, 1);
  assert.equal(scan(text, { secretsOnly: false, identifiers: new Set(["TABLE_ROW_FOCUS_CLASS"]) }).length, 0);
});

test("an app identifier is exempt from the env-var rule only, never from an internal-term rule", () => {
  // Declaring a const with the name of an internal collection does not make
  // the collection's name public.
  const identifiers = new Set(["JOB_STATUS_LOG"]);
  assert.deepEqual(
    scan("Rows come from JOB_STATUS_LOG.", { secretsOnly: false, identifiers }).map((h) => h.why),
    ["internal collection name"],
  );
  assert.deepEqual(scan("Use VITE_API_URL here.", { secretsOnly: false, identifiers: none }), []);
});

test("preview bundles are scanned for secrets only", () => {
  const bundle = 'icons:{postgresql:"<path/>"},key:"sk-abcdefghijklmnopqrstuvwxyz"';
  assert.deepEqual(scan(bundle, { secretsOnly: true, identifiers: none }).map((h) => h.why), ["looks like an API key"]);
});

test("recognizes harness output by its place in the built site", () => {
  const dist = "/x/.vitepress/dist";
  assert.equal(isEmbedOutput(`${dist}/components/embed/assets/main-1.js`, dist), true);
  assert.equal(isEmbedOutput(`${dist}/components/button.html`, dist), false);
  // A checkout that happens to sit under a components/embed directory must
  // not turn its whole site into secrets-only scanning.
  const nested = "/work/components/embed/docs/.vitepress/dist";
  assert.equal(isEmbedOutput(`${nested}/components/button.html`, nested), false);
  // Extra targets outside the site, such as the spec, are always fully scanned.
  assert.equal(isEmbedOutput("/work/components/embed/openapi.json", nested), false);
});

test("importing the module does not run its command line", () => {
  // `node -e` leaves process.argv[1] undefined, which the guard must survive.
  const source = `const m = await import(${JSON.stringify(pathToFileURL(checks).href)}); console.log(typeof m.scan);`;
  const run = spawnSync(process.execPath, ["--input-type=module", "-e", source], { encoding: "utf8" });
  assert.equal(run.stderr, "");
  assert.equal(run.status, 0);
  assert.equal(run.stdout.trim(), "function");
});

test("the command line runs when started through a symlink", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "docs-checks-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const link = join(dir, "checks.mjs");
  symlinkSync(checks, link);
  const page = join(dir, "page.html");
  writeFileSync(page, "<p>Runs on the Celery worker.</p>\n");

  const run = spawnSync(process.execPath, [link, "leaks", page], { encoding: "utf8" });
  assert.equal(run.status, 1);
  // The built site may have findings of its own; this one proves the scan ran.
  assert.ok(run.stderr.includes(`LEAK  ${page}\n      matched "Celery"`), run.stderr);
});

/** The extra targets `npm run check:leaks` passes, read from package.json. */
function leakScriptTargets() {
  const { scripts } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const [node, script, mode, ...targets] = scripts["check:leaks"].split(/\s+/);
  assert.deepEqual([node, script, mode], ["node", "scripts/checks.mjs", "leaks"]);
  return targets;
}

test("the build's leak check scans generated data that only ships inside the theme bundle", (t) => {
  // A tag intro reaches the reader only through index.json, which the theme
  // bundle imports; the bundle is skipped as vendor code and the server render
  // never selects a tag, so the generated file itself has to be scanned.
  const dir = mkdtempSync(join(tmpdir(), "docs-generated-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, ".generated"));
  writeFileSync(join(dir, ".generated", "tokens.json"), "{}\n");
  writeFileSync(join(dir, ".generated", "icons.json"), '{"icons":[]}\n');
  writeFileSync(
    join(dir, ".generated", "index.json"),
    JSON.stringify({ tags: [{ slug: "runs", title: "Runs", intro: "Runs queue on the Celery worker." }] }),
  );

  const run = spawnSync(process.execPath, [checks, "leaks", ...leakScriptTargets()], { cwd: dir, encoding: "utf8" });
  assert.equal(run.status, 1);
  assert.ok(run.stderr.includes(`LEAK  .generated/index.json\n      matched "Celery"`), run.stderr);
});

test("a named leak-check target that does not exist fails the check instead of passing it", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "docs-missing-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = spawnSync(process.execPath, [checks, "leaks", "missing.json"], { cwd: dir, encoding: "utf8" });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /missing\.json does not exist/);
});
