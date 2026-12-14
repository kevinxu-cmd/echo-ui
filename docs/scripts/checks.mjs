// Docs build checks.
//   node scripts/checks.mjs leaks [paths]  - no internal terms or credentials in output

import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, extname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "..", ".vitepress", "dist");

// No trailing \b: must also catch `docling_tree` and `LiteLLMModelsResponse`,
// where the term is glued to an identifier and a word boundary never matches.
const FORBIDDEN = [
  { pattern: /\bewma\b/i, why: "alignment smoothing internals" },
  { pattern: /\bcelery/i, why: "task queue implementation detail" },
  { pattern: /\bredis/i, why: "message broker implementation detail" },
  { pattern: /\bqdrant/i, why: "vector store implementation detail" },
  { pattern: /\bprefork/i, why: "worker pool implementation detail" },
  { pattern: /sentence-transformers/i, why: "internal embedding model id" },
  { pattern: /\bmpnet/i, why: "internal embedding model id" },
  { pattern: /shibing624|text2vec/i, why: "internal embedding model id" },
  { pattern: /litellm/i, why: "inference proxy implementation detail" },
  { pattern: /\bmongo/i, why: "datastore implementation detail" },
  { pattern: /\bminio/i, why: "object store implementation detail" },
  { pattern: /\bpostgres/i, why: "datastore implementation detail" },
  { pattern: /\bpgvector/i, why: "retired embedding store detail" },
  { pattern: /tsvector/i, why: "Postgres full-text implementation detail" },
  { pattern: /docling/i, why: "document parser implementation detail" },
  { pattern: /libreoffice/i, why: "preview conversion implementation detail" },
  { pattern: /crawl4ai/i, why: "crawler implementation detail" },
  { pattern: /\bapache age\b/i, why: "graph store implementation detail" },
  { pattern: /exponentially[- ]weighted/i, why: "alignment smoothing internals" },
  { pattern: /user_alignment_score|llm_alignment_score/i, why: "per-signal alignment scores are internal" },
  { pattern: /smoothed (?:alignment|score|across)/i, why: "reveals alignment smoothing" },
  { pattern: /user_on_or_off_topic_streak|_streak_threshold/i, why: "alignment state-machine internals" },
  { pattern: /job_status_log/i, why: "internal collection name" },
  { pattern: /composio/i, why: "third-party tool vendor" },
  { pattern: /\blyzr/i, why: "third-party vendor name" },
  { pattern: /\bremix\b/i, why: "frontend framework detail" },
  { pattern: /\bfastapi\b/i, why: "backend framework detail" },
  { pattern: /\balembic\b/i, why: "migration tool detail" },
  { pattern: /\buvicorn\b/i, why: "app server detail" },
  { pattern: /\bboto3\b/i, why: "AWS SDK detail" },
  { pattern: /localhost:\d+/i, why: "local dev address" },
  { pattern: /\/admin\//i, why: "staff-only admin route" },
  // Not preceded by a dot, so `Node.DOCUMENT_POSITION_FOLLOWING` in a vendor
  // chunk does not match while a bare word in prose does. The only rule with
  // exemptions: a public VITE_ variable, or a constant the app's source
  // declares, is not an internal env var. No exemption reaches another rule.
  {
    pattern: /(?<![.\w])[A-Z][A-Z0-9]*(_[A-Z0-9]+){2,}\b/,
    why: "looks like an internal env var name",
    exempt: (match, identifiers) => /^VITE_[A-Z0-9_]+$/.test(match) || identifiers.has(match),
  },
];

const SECRETS = [
  { pattern: /\bsk-[A-Za-z0-9_-]{16,}/, why: "looks like an API key" },
  { pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, why: "private key block" },
  {
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
    why: "looks like a JWT",
  },
  { pattern: /\bAKIA[0-9A-Z]{16}\b/, why: "AWS access key id" },
  { pattern: /\bghp_[A-Za-z0-9]{20,}/, why: "GitHub token" },
  {
    pattern: /:\/\/[^/\s:@]+:[^/\s@]{6,}@/,
    why: "credentials embedded in a URL",
  },
];

// The preview harness's output is the app's own client code, which the app
// already serves publicly; internal-term rules would only trip on product
// strings such as connector icon keys. It is still scanned for credentials.
// Matched against the path inside the built site, so a checkout that happens
// to live under a components/embed directory is still scanned in full.
const EMBED = /^components[\\/]embed[\\/]/;
export const isEmbedOutput = (file, root = dist) => {
  const inside = relative(root, file);
  return !inside.startsWith(`..${sep}`) && EMBED.test(inside);
};

// SCREAMING_CASE names the app's source declares (written by
// scripts/gen-components.mjs), minus any read from the environment. Code
// samples legitimately contain them, and they exempt a name from the env-var
// rule only. Read when the check runs, so importing scan() touches no files.
const identifiersFile = join(here, "..", ".generated", "identifiers.json");
const readIdentifiers = () => new Set(existsSync(identifiersFile) ? JSON.parse(readFileSync(identifiersFile, "utf8")) : []);

/** Every forbidden or secret-looking match in one text. */
export function scan(text, { secretsOnly, identifiers }) {
  const hits = [];
  for (const { pattern, why, exempt } of secretsOnly ? SECRETS : [...FORBIDDEN, ...SECRETS]) {
    // Global clone: an exempt hit must skip only itself, not the rest of the text.
    const global = new RegExp(pattern.source, pattern.flags.replace("g", "") + "g");
    const seen = new Set();
    for (const hit of text.matchAll(global)) {
      if (exempt?.(hit[0], identifiers) || seen.has(hit[0])) continue;
      seen.add(hit[0]);
      hits.push({ match: hit[0], why, index: hit.index });
    }
  }
  return hits;
}

const SCANNED = new Set([".html", ".js", ".json", ".txt", ".css"]);

// Vendor chunks only - page content still reaches the scan via the HTML and the
// `*.md.*.js` chunks. Shiki's bundled grammars otherwise flood the heuristics.
const VENDOR = /\/(?:assets\/)?chunks\/(?!.*\.md\.)/;

function* walk(target) {
  if (!existsSync(target)) return;
  if (!statSync(target).isDirectory()) {
    yield target;
    return;
  }
  for (const name of readdirSync(target)) {
    const full = join(target, name);
    if (statSync(full).isDirectory()) yield* walk(full);
    else if (SCANNED.has(extname(full)) && !VENDOR.test(full)) yield full;
  }
}

// Besides the built site, the build names generated data that reaches readers
// only inside the theme bundle (tag intros in index.json, token notes, icon
// names), which the vendor rule above skips. A named target that is missing
// would pass unscanned, so it fails the check instead.
function checkLeaks(extra) {
  const missing = extra.filter((target) => !existsSync(target));
  if (missing.length) {
    for (const target of missing) console.error(`Leak check target ${target} does not exist.`);
    process.exit(1);
  }
  const targets = [dist, ...extra];
  const identifiers = readIdentifiers();

  let failures = 0;
  for (const target of targets) {
    for (const file of walk(target)) {
      const text = readFileSync(file, "utf8");
      for (const hit of scan(text, { secretsOnly: isEmbedOutput(file, dist), identifiers })) {
        const context = text.slice(Math.max(0, hit.index - 60), hit.index + 60).replace(/\s+/g, " ");
        const shown = file.startsWith(dist) ? file.slice(dist.length + 1) : file;
        console.error(`LEAK  ${shown}`);
        console.error(`      matched "${hit.match}" - ${hit.why}`);
        console.error(`      ...${context}...\n`);
        failures++;
      }
    }
  }

  if (failures > 0) {
    console.error(
      `Build blocked: ${failures} internal term(s) or credential(s) in output.`,
    );
    process.exit(1);
  }
  console.log(
    `Leak check passed: no internal terms or credentials in ${targets.length} target(s).`,
  );
}

// Run as a command only when this file is the entry point, including through a
// symlink (the entry's real path is what import.meta.url holds).
const entry = process.argv[1] && existsSync(process.argv[1]) ? pathToFileURL(realpathSync(process.argv[1])).href : null;
if (import.meta.url === entry) {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === "leaks") checkLeaks(rest);
  else {
    console.error("usage: checks.mjs leaks [extra paths]");
    process.exit(2);
  }
}
