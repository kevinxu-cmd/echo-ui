// Generates the Component Library tab's data from the app's source.
//
//   node scripts/gen-components.mjs           one pass (build)
//   node scripts/gen-components.mjs --watch   one pass, then regenerate on change (dev)
//
// Writes gitignored files into .generated/, each only when its content
// changed, so an unrelated pass never reloads or restarts the dev server.
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, watch, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { buildModel, collectIdentifiers, createDocParser, discoverUnits } from "./lib/components.mjs";
import { buildIcons } from "./lib/icons.mjs";
import { firstSentence, renderComponent } from "./lib/render.mjs";
import { parseStoryFile } from "./lib/stories.mjs";
import { buildTokens, extractFontFaces } from "./lib/tokens.mjs";

function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : sources(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

// Written to a temporary file and renamed into place, so a reader (the dev
// server, the leak check, a test running alongside) never sees half a file.
function writeIfChanged(file, content) {
  const text = typeof content === "string" ? content : `${JSON.stringify(content, null, 2)}\n`;
  if (existsSync(file) && readFileSync(file, "utf8") === text) return false;
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, text);
  renameSync(temporary, file);
  return true;
}

// Raw docgen output per file, kept between watch-mode passes.
const docCache = new Map();

/** Every story file parsed, keyed by path; a file the parser throws on is named in the error. */
export function readStories(files, texts, appRoot, parse = parseStoryFile) {
  const stories = new Map();
  for (const file of files) {
    try {
      stories.set(file, parse(texts.get(file) ?? readFileSync(file, "utf8"), file));
    } catch (error) {
      const shown = path.relative(appRoot, file).split(path.sep).join("/");
      throw new Error(`${shown}: the story file could not be read: ${error.message}`, { cause: error });
    }
  }
  return stories;
}

export async function generate({ appRoot, docsRoot, parser, changed = null }) {
  const appDir = path.join(appRoot, "app");
  const componentsDir = path.join(appDir, "components");
  const lucideEsmDir = path.join(appRoot, "node_modules", "lucide-react", "dist", "esm");
  const outDir = path.join(docsRoot, ".generated");
  if (!existsSync(lucideEsmDir)) {
    throw new Error("The app's packages are not installed: run `npm ci` at the repository root first (see docs/README.md).");
  }
  mkdirSync(outDir, { recursive: true });

  const css = readFileSync(path.join(appDir, "app.css"), "utf8");
  const allSources = sources(appDir);
  const texts = new Map(allSources.map((file) => [file, readFileSync(file, "utf8")]));
  const units = discoverUnits(componentsDir);
  const componentFiles = [...new Set(units.flatMap((u) => u.files))];

  // A changed component file re-parses alone; any other change (a shared
  // type, a deleted file, or an unknown change - null/undefined/empty, which
  // fs.watch can deliver when it has no filename to report) re-parses
  // everything, since props can depend on it.
  const onlyComponents = Boolean(
    changed && changed.size > 0 && [...changed].every((f) => componentFiles.includes(f) && docCache.has(f)),
  );
  const toParse = onlyComponents ? [...changed] : componentFiles;
  for (const [file, docs] of parser.parse(toParse, componentFiles)) docCache.set(file, docs);
  for (const file of docCache.keys()) if (!componentFiles.includes(file)) docCache.delete(file);

  const stories = readStories(units.flatMap((u) => u.storyFiles), texts, appRoot);

  const areasFile = path.join(docsRoot, "content", "components", "areas.json");
  const areas = existsSync(areasFile) ? JSON.parse(readFileSync(areasFile, "utf8")) : {};
  const model = buildModel({ units, docs: docCache, texts, stories, areas, componentsDir });

  const tokens = buildTokens(css);
  const icons = buildIcons({
    sources: allSources.filter((f) => !/\.(test|stories)\.tsx?$/.test(f)).map((file) => ({ file, text: texts.get(file) })),
    lucideEsmDir,
  });

  const components = {
    components: model.components.map((page) => ({
      slug: page.slug,
      title: page.title,
      markdown: renderComponent(page),
      params: { tag: page.tag, exports: page.exports.map(({ name, props }) => ({ name, props })) },
    })),
  };

  // Two components can share a title ("Menu" in the design system and in
  // Team); in the one A-to-Z list the tag tells them apart.
  const titleCount = new Map();
  for (const c of model.components) titleCount.set(c.title, (titleCount.get(c.title) ?? 0) + 1);
  const sidebar = {
    components: model.components.map((c) => ({
      text: titleCount.get(c.title) > 1 ? `${c.title} (${c.tag.title})` : c.title,
      link: `/components/${c.slug}`,
    })),
  };

  const index = {
    tags: model.tags,
    components: model.components.map((c) => ({
      slug: c.slug,
      title: c.title,
      link: `/components/${c.slug}`,
      tag: c.tag,
      summary: firstSentence(c.summary),
      examples: c.stories.length,
      thumbnail: c.thumbnail && { file: c.thumbnail.file, story: c.thumbnail.exportName },
    })),
    counts: {
      components: model.components.length,
      withStories: model.components.filter((c) => c.stories.length).length,
      icons: icons.icons.length,
    },
  };

  const outputs = {
    "components.json": components,
    "sidebar.json": sidebar,
    "index.json": index,
    "tokens.json": tokens,
    "icons.json": { icons: icons.icons },
    "fonts.css": `/* The app's Latin faces, served by the preview harness. */\n${extractFontFaces(css, "/components/embed/fonts/")}\n`,
    "identifiers.json": collectIdentifiers([...texts.values()]),
  };
  const written = Object.entries(outputs)
    .filter(([file, content]) => writeIfChanged(path.join(outDir, file), content))
    .map(([file]) => file);

  const warnings = [...model.warnings, ...icons.unknown.map((name) => `lucide-react has no icon named ${name}`)];
  return { written, warnings, coverage: model.coverage, counts: index.counts };
}

function report({ written, warnings, coverage, counts }) {
  console.log(
    `components: ${counts.components} components (${counts.withStories} with stories), ${counts.icons} icons; ` +
      `${written.length ? `wrote ${written.join(", ")}` : "no changes"}`,
  );
  for (const warning of warnings) console.warn(`  warning: ${warning}`);
  const list = (ids) => (ids.length > 6 ? `${ids.slice(0, 6).join(", ")} and ${ids.length - 6} more` : ids.join(", "));
  if (coverage.noIntro.length) console.log(`  tags without an intro: ${list(coverage.noIntro)}`);
  if (coverage.noSummary.length) console.log(`  feature components without a summary (${coverage.noSummary.length}): ${list(coverage.noSummary)}`);
  if (coverage.noStory.length) console.log(`  feature components without a story (${coverage.noStory.length}): ${list(coverage.noStory)}`);
}

async function main() {
  const docsRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const appRoot = path.join(docsRoot, "..");
  const parser = createDocParser(path.join(appRoot, "tsconfig.json"));
  report(await generate({ appRoot, docsRoot, parser }));
  if (!process.argv.includes("--watch")) return;

  const pending = new Set();
  let timer = null;
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    const changed = new Set(pending);
    pending.clear();
    try {
      report(await generate({ appRoot, docsRoot, parser, changed }));
    } catch (error) {
      console.error(`components: ${error.message}`);
    }
    running = false;
    if (pending.size) run();
  };
  const queue = (base) => (_, name) => {
    if (name) pending.add(path.resolve(base, name));
    clearTimeout(timer);
    timer = setTimeout(run, 150);
  };
  // A single file is watched through its folder: an editor that saves by
  // writing a new file and renaming it over the old one ends a watch on the
  // file itself after that first save, so later edits went unnoticed.
  const watchFile = (file) => {
    const dir = path.dirname(file);
    const onChange = queue(dir);
    watch(dir, (event, name) => {
      if (name === path.basename(file)) onChange(event, name);
    });
  };
  const componentsDir = path.join(appRoot, "app", "components");
  watch(componentsDir, { recursive: true }, queue(componentsDir));
  watchFile(path.join(appRoot, "app", "app.css"));
  const areas = path.join(docsRoot, "content", "components", "areas.json");
  if (existsSync(areas)) watchFile(areas);
  console.log("components: watching for changes");
}

// Run as a command only when this file is the entry point, including through a
// symlink (the entry's real path is what import.meta.url holds).
const entry = process.argv[1] && existsSync(process.argv[1]) ? pathToFileURL(realpathSync(process.argv[1])).href : null;
if (import.meta.url === entry) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
