import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const dev = fileURLToPath(new URL("./dev.mjs", import.meta.url));

/**
 * Runs the real dev.mjs in a scratch directory whose generator, `npm` (the
 * harness), and `npx` (VitePress) are stand-ins that record what happened.
 */
function runDev(t, { generator, vitepress }) {
  const dir = mkdtempSync(join(tmpdir(), "docs-dev-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "scripts"));
  mkdirSync(join(dir, "bin"));
  writeFileSync(join(dir, "scripts", "gen-components.mjs"), `import { writeFileSync } from "node:fs";\nwriteFileSync("gen.pid", String(process.pid));\n${generator}`);
  const fake = (name, body) => {
    const file = join(dir, "bin", name);
    writeFileSync(file, `#!/usr/bin/env node\nconst { writeFileSync } = require("node:fs");\n${body}`);
    chmodSync(file, 0o755);
  };
  fake("npm", 'writeFileSync("harness.pid", String(process.pid));\nsetInterval(() => {}, 1000);');
  fake("npx", `writeFileSync("vitepress.pid", String(process.pid));\n${vitepress}`);

  const run = spawnSync(process.execPath, [dev], {
    cwd: dir,
    encoding: "utf8",
    timeout: 10_000,
    env: { ...process.env, PATH: `${join(dir, "bin")}${delimiter}${process.env.PATH}` },
  });
  const pid = (name) => (existsSync(join(dir, name)) ? Number(readFileSync(join(dir, name), "utf8")) : null);
  return { run, pid };
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

const settle = () => spawnSync(process.execPath, ["-e", "setTimeout(() => {}, 300)"]);

test("stops with the generator's exit code when it fails before its first pass", (t) => {
  const { run, pid } = runDev(t, { generator: "process.exit(3);", vitepress: "setInterval(() => {}, 1000);" });
  assert.equal(run.status, 3);
  assert.equal(pid("harness.pid"), null, "the harness never started");
  assert.equal(pid("vitepress.pid"), null, "VitePress never started");
});

test("starts the servers after the ready line, even split across chunks, and stops everything when one exits", (t) => {
  const { run, pid } = runDev(t, {
    generator: [
      'process.stdout.write("components: watch");',
      'setTimeout(() => process.stdout.write("ing for changes\\n"), 100);',
      "setInterval(() => {}, 1000);",
    ].join("\n"),
    // VitePress quitting on its own must not leave the other two running.
    vitepress: "setTimeout(() => process.exit(0), 300);",
  });
  assert.equal(run.status, 0, run.stderr);
  assert.ok(pid("harness.pid"), "the harness started");
  assert.ok(pid("vitepress.pid"), "VitePress started");
  assert.ok(pid("gen.pid"), "the generator started");
  settle();
  assert.equal(alive(pid("harness.pid")), false, "the harness was stopped");
  assert.equal(alive(pid("gen.pid")), false, "the generator was stopped");
});

test("a child killed by a signal still stops the rest, with a failure code", (t) => {
  const { run, pid } = runDev(t, {
    generator: 'console.log("components: watching for changes");\nsetInterval(() => {}, 1000);',
    vitepress: 'setTimeout(() => process.kill(process.pid, "SIGKILL"), 300);',
  });
  assert.equal(run.status, 1);
  // Without these, "stopped" below would also pass for a process that never ran.
  assert.ok(pid("harness.pid"), "the harness started");
  assert.ok(pid("gen.pid"), "the generator started");
  settle();
  assert.equal(alive(pid("harness.pid")), false, "the harness was stopped");
  assert.equal(alive(pid("gen.pid")), false, "the generator was stopped");
});
