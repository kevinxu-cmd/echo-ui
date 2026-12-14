// Which components exist, what their props are, and how they become pages.
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import docgen from "react-docgen-typescript";
import ts from "typescript";

import { ownSpelling } from "./spelling.mjs";

export const RESERVED_SLUGS = new Set(["foundations", "embed"]);
export const DESIGN_SYSTEM = { slug: "design-system", title: "Design system" };
const GROUPS = ["atoms", "molecules", "organisms"];

export const pascal = (slug) => slug.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());

/** A file or directory name as a sentence-case title: "api-keys-panel" is "API keys panel". */
export const titleFromSlug = (slug) => {
  const words = slug
    .split("-")
    .map((word) => ownSpelling(word) ?? word)
    .join(" ");
  return words[0].toUpperCase() + words.slice(1);
};
const kebab = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const isComponentFile = (name) => name.endsWith(".tsx") && !/\.(test|stories)\.tsx$/.test(name);
const isStoryFile = (name) => name.endsWith(".stories.tsx");

function entries(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
}

function walk(dir) {
  return entries(dir).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

export function discoverUnits(componentsDir) {
  const id = (file) => path.relative(componentsDir, file).replace(/\.tsx$/, "").split(path.sep).join("/");
  const sibling = (file) => {
    const story = file.replace(/\.tsx$/, ".stories.tsx");
    return existsSync(story) ? [story] : [];
  };
  const units = [];

  for (const group of GROUPS) {
    const dir = path.join(componentsDir, "ui", group);
    for (const entry of entries(dir)) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!existsSync(path.join(full, "index.ts"))) continue;
        const files = walk(full);
        units.push({
          kind: "primitive", group, area: null, slug: entry.name, id: id(full),
          files: files.filter((f) => isComponentFile(path.basename(f))),
          // The component's own stories (data-table/data-table.stories.tsx) lead,
          // so its page opens on it and its card shows it, not one of its parts.
          storyFiles: files
            .filter((f) => isStoryFile(path.basename(f)))
            .sort((a, b) => Number(path.basename(b) === `${entry.name}.stories.tsx`) - Number(path.basename(a) === `${entry.name}.stories.tsx`)),
        });
      } else if (isComponentFile(entry.name)) {
        units.push({
          kind: "primitive", group, area: null, slug: entry.name.replace(/\.tsx$/, ""), id: id(full),
          files: [full], storyFiles: sibling(full),
        });
      }
    }
  }

  for (const entry of entries(componentsDir)) {
    if (entry.name === "ui") continue;
    const full = path.join(componentsDir, entry.name);
    const area = entry.isDirectory() ? entry.name : "other";
    const files = entry.isDirectory() ? walk(full) : [full];
    for (const file of files.filter((f) => isComponentFile(path.basename(f)))) {
      units.push({
        kind: "feature", group: null, area, slug: path.basename(file, ".tsx"), id: id(file),
        files: [file], storyFiles: sibling(file),
      });
    }
  }
  return units;
}

function typeText(type) {
  if (!type) return "unknown";
  if (type.name === "enum" && Array.isArray(type.value)) return type.value.map((v) => v.value).join(" | ");
  return type.raw ?? type.name;
}

function exportPosition(text, name) {
  const declared = new RegExp(`export\\s+(?:default\\s+)?(?:const|let|function|class)\\s+${name}\\b`).exec(text);
  if (declared) return declared.index;
  const anywhere = new RegExp(`\\b${name}\\b`).exec(text);
  return anywhere ? anywhere.index : Number.MAX_SAFE_INTEGER;
}

/**
 * The local name a module exports as its default: `export default function
 * Name`, `export default class Name`, `export default Name`, or
 * `export { Name as default }`. Null when it has none, or an anonymous one.
 */
export function defaultExportOf(text) {
  if (!/\bdefault\b/.test(text)) return null;
  const sourceFile = ts.createSourceFile("module.tsx", text, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
  for (const statement of sourceFile.statements) {
    const modifiers = ts.canHaveModifiers(statement) ? ts.getModifiers(statement) ?? [] : [];
    const isDefault = modifiers.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword) && hasExportModifier(statement);
    if (isDefault && (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement))) return statement.name?.text ?? null;
    if (ts.isExportAssignment(statement) && !statement.isExportEquals && ts.isIdentifier(statement.expression)) {
      return statement.expression.text;
    }
    if (ts.isExportDeclaration(statement) && !statement.moduleSpecifier && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      const element = statement.exportClause.elements.find((e) => e.name.text === "default");
      if (element) return (element.propertyName ?? element.name).text;
    }
  }
  return null;
}

export function toExportDocs(text, rawDocs) {
  const defaultName = defaultExportOf(text);
  return rawDocs
    .filter((doc) => /^[A-Z]/.test(doc.displayName ?? "") && !/^[A-Z0-9_]+$/.test(doc.displayName))
    .map((doc) => ({
      name: doc.displayName,
      description: doc.description?.trim() || null,
      internal: Object.hasOwn(doc.tags ?? {}, "internal"),
      isDefault: doc.displayName === defaultName,
      position: exportPosition(text, doc.displayName),
      props: Object.values(doc.props ?? {})
        .map((prop) => ({
          name: prop.name,
          type: typeText(prop.type),
          required: Boolean(prop.required),
          defaultValue: prop.defaultValue?.value == null ? null : String(prop.defaultValue.value),
          description: prop.description?.trim() || null,
        }))
        .sort((a, b) => Number(b.required) - Number(a.required) || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.position - b.position);
}

export function splitDescription(text) {
  const blocks = (text ?? "").trim().split(/\n\s*\n/).filter(Boolean);
  if (!blocks.length) return { summary: null, guidance: null };
  return {
    summary: blocks[0].replace(/\s*\n\s*/g, " ").trim(),
    guidance: blocks.slice(1).join("\n\n").trim() || null,
  };
}

/**
 * Docgen names a default export after its file ("logomarkecho"), which the
 * PascalCase filter then drops, leaving only the AST supplement's prop-less
 * entry. A default-exported function or class has a real name; use it.
 */
function defaultExportName(exp) {
  if (exp.getName() !== "default") return undefined;
  const declaration = exp.valueDeclaration ?? exp.declarations?.[0];
  if (declaration && (ts.isFunctionDeclaration(declaration) || ts.isClassDeclaration(declaration))) {
    return declaration.name?.text;
  }
  return undefined;
}

const PARSER_OPTIONS = {
  savePropValueAsString: true,
  componentNameResolver: defaultExportName,
  shouldExtractLiteralValuesFromEnum: true,
  shouldRemoveUndefinedFromOptional: true,
  // Inherited DOM props would bury the handful that are the component's own
  // contract. cva variant props have no parent, so they stay.
  propFilter: (prop) =>
    !prop.parent || (!prop.parent.fileName.includes("node_modules") && !prop.parent.name.startsWith("HTML")),
};

const isComponentName = (name) => /^[A-Z]/.test(name ?? "") && !/^[A-Z0-9_]+$/.test(name ?? "");

function unwrapExpression(node) {
  while (node && (ts.isSatisfiesExpression(node) || ts.isAsExpression(node) || ts.isParenthesizedExpression(node))) {
    node = node.expression;
  }
  return node;
}

const calleeName = (expr) => {
  if (ts.isIdentifier(expr)) return expr.text;
  if (ts.isPropertyAccessExpression(expr) && ts.isIdentifier(expr.name)) return expr.name.text;
  return null;
};

/** An arrow function, a function expression, or a `memo`/`forwardRef` (incl. `React.` prefixed) call around one. */
function isComponentValue(node) {
  node = unwrapExpression(node);
  if (!node) return false;
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return true;
  if (ts.isCallExpression(node)) return ["memo", "forwardRef"].includes(calleeName(node.expression));
  return false;
}

/** True if any JsxElement, JsxSelfClosingElement, or JsxFragment appears anywhere inside `node`. */
function containsJsx(node) {
  if (!node) return false;
  const visit = (n) =>
    ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n) ? true : ts.forEachChild(n, visit);
  return Boolean(visit(node));
}

/** The inline arrow function or function expression a `memo`/`forwardRef` call wraps, if any. */
function wrappedFunction(call) {
  return call.arguments
    .map((arg) => unwrapExpression(arg))
    .find((arg) => arg && (ts.isArrowFunction(arg) || ts.isFunctionExpression(arg)));
}

/**
 * R14: docgen already tells real components apart from headless hooks by
 * having rendered output to describe. The AST scan has no such signal on its
 * own, so it looks for JSX in the function's body instead - a driver that
 * only runs effects and returns null stays excluded, the way it would if
 * docgen had been able to see it at all.
 */
function hasJsxBody(node) {
  if (ts.isFunctionDeclaration(node)) return containsJsx(node.body);
  if (ts.isVariableDeclaration(node)) {
    const value = unwrapExpression(node.initializer);
    if (!value) return false;
    if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) return containsJsx(value.body);
    if (ts.isCallExpression(value)) {
      const wrapped = wrappedFunction(value);
      return wrapped ? containsJsx(wrapped.body) : false;
    }
  }
  return false;
}

const hasExportModifier = (node) => node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ?? false;

function findLocalDeclaration(sourceFile, name) {
  for (const statement of sourceFile.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name?.text === name) return statement;
    if (ts.isVariableStatement(statement)) {
      for (const decl of statement.declarationList.declarations) {
        if (ts.isIdentifier(decl.name) && decl.name.text === name && decl.initializer && isComponentValue(decl.initializer)) {
          return decl;
        }
      }
    }
  }
  return null;
}

/**
 * Every exported function component a plain AST scan can find: a function
 * declaration, a const initialized to an arrow function, a function
 * expression, or a `memo`/`forwardRef` call, and a re-export of any of those
 * (`export { Name }` or `export default Name`). Keyed by the name the file
 * exports it under. Only a candidate whose body actually renders JSX
 * (`hasJsxBody`) is kept - see R14.
 */
function componentDeclarations(sourceFile) {
  const declarations = new Map();
  for (const statement of sourceFile.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name && hasExportModifier(statement)) {
      if (hasJsxBody(statement)) declarations.set(statement.name.text, statement);
    } else if (ts.isVariableStatement(statement) && hasExportModifier(statement)) {
      for (const decl of statement.declarationList.declarations) {
        if (ts.isIdentifier(decl.name) && decl.initializer && isComponentValue(decl.initializer) && hasJsxBody(decl)) {
          declarations.set(decl.name.text, decl);
        }
      }
    } else if (
      ts.isExportDeclaration(statement) &&
      !statement.moduleSpecifier &&
      statement.exportClause &&
      ts.isNamedExports(statement.exportClause)
    ) {
      for (const element of statement.exportClause.elements) {
        const decl = findLocalDeclaration(sourceFile, (element.propertyName ?? element.name).text);
        if (decl && hasJsxBody(decl)) declarations.set(element.name.text, decl);
      }
    } else if (ts.isExportAssignment(statement) && !statement.isExportEquals && ts.isIdentifier(statement.expression)) {
      const decl = findLocalDeclaration(sourceFile, statement.expression.text);
      if (decl && hasJsxBody(decl)) declarations.set(statement.expression.text, decl);
    }
  }
  return declarations;
}

function jsDocOf(node) {
  const docs = ts.getJSDocCommentsAndTags(node).filter(ts.isJSDoc);
  return docs[docs.length - 1] ?? null;
}

const jsDocDescription = (node) => ts.getTextOfJSDocComment(jsDocOf(node)?.comment)?.trim() ?? "";

function jsDocTags(node) {
  const tags = {};
  for (const tag of ts.getJSDocTags(node)) tags[tag.tagName.text] = ts.getTextOfJSDocComment(tag.comment)?.trim() ?? "";
  return tags;
}

/**
 * Docgen only recognizes a function as a component when it has a props
 * parameter, so a component declared with zero parameters (a headless driver
 * as much as a real, zero-prop UI component) never comes back from it. This
 * fills in the gap from the same program's AST: same shape as a docgen doc,
 * `props: {}`, so toExportDocs handles it exactly like a docgen result.
 */
function supplementDoc(name, node, filePath) {
  return { displayName: name, filePath, description: jsDocDescription(node), tags: jsDocTags(node), props: {} };
}

/**
 * One TypeScript program for every component, reused across watch-mode
 * passes: a caching compiler host keeps unchanged source files (including the
 * lib and node_modules declarations, the bulk of the work) between programs.
 * Files are read one at a time, so a file docgen cannot read is named in the
 * error (tests replace docgen options through `overrides` to cause one).
 */
export function createDocParser(tsconfigPath, overrides = {}) {
  const { config } = ts.readConfigFile(tsconfigPath, ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, path.dirname(tsconfigPath));
  const host = ts.createCompilerHost(options);
  const cache = new Map();
  const read = host.getSourceFile.bind(host);
  host.getSourceFile = (fileName, languageVersion, onError, shouldCreate) => {
    let mtimeMs = -1;
    try {
      mtimeMs = statSync(fileName).mtimeMs;
    } catch {}
    const hit = cache.get(fileName);
    if (hit && hit.mtimeMs === mtimeMs && !shouldCreate) return hit.sourceFile;
    const sourceFile = read(fileName, languageVersion, onError, shouldCreate);
    if (sourceFile) cache.set(fileName, { mtimeMs, sourceFile });
    return sourceFile;
  };
  const parser = docgen.withCompilerOptions(options, { ...PARSER_OPTIONS, ...overrides });
  const appRoot = path.dirname(tsconfigPath);
  const shown = (file) => {
    const inside = path.relative(appRoot, file);
    return inside.startsWith("..") ? file : inside.split(path.sep).join("/");
  };
  let program;
  return {
    parse(files, rootFiles) {
      program = ts.createProgram(rootFiles, options, host, program);
      const byFile = new Map(files.map((f) => [path.resolve(f), []]));
      for (const file of files) {
        const resolved = path.resolve(file);
        const found = byFile.get(resolved);
        try {
          for (const doc of parser.parseWithProgramProvider([file], () => program)) {
            byFile.get(path.resolve(doc.filePath))?.push(doc);
          }
          const sourceFile = program.getSourceFile(file);
          if (!sourceFile) continue;
          const seen = new Set(found.map((doc) => doc.displayName));
          for (const [name, node] of componentDeclarations(sourceFile)) {
            if (seen.has(name) || !isComponentName(name)) continue;
            found.push(supplementDoc(name, node, resolved));
          }
        } catch (error) {
          throw new Error(`${shown(resolved)}: docgen could not read this file: ${error.message}`, { cause: error });
        }
      }
      return byFile;
    },
  };
}

/**
 * The export a page leads with, whose summary is the page's: the one named
 * after its file (case aside, so step-io.tsx leads with StepIO), else the
 * first whose name contains the file's name (canvas.tsx leads with
 * WorkflowCanvas), else the first in source order that is not @internal. A
 * plural file name also matches its singular (tool-provider-icons.tsx leads
 * with ToolProviderIcon). An @internal export named after its file still
 * leads, which keeps the whole page out of the docs.
 */
function primaryExport(all, slug) {
  const name = pascal(slug).toLowerCase();
  const names = [name, name.replace(/s$/, "")];
  const lower = (e) => e.name.toLowerCase();
  return (
    all.find((e) => lower(e) === name) ??
    all.find((e) => !e.internal && names.some((n) => lower(e).includes(n))) ??
    all.find((e) => !e.internal) ??
    all[0]
  );
}

const isHookName = (name) => /^use[A-Z0-9]/.test(name ?? "");

/**
 * True when one of the file's exports, other than a hook, renders JSX: the
 * sign that it holds a component the parser could not read. A module of
 * constants, helpers, contexts, or hooks renders nothing of its own (a hook
 * returning column cells or dialogs is still a hook), so it is skipped without
 * a warning (R29).
 */
export function exportsRendering(text, fileName = "file.tsx") {
  const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  for (const statement of sourceFile.statements) {
    if (ts.isFunctionDeclaration(statement) && hasExportModifier(statement)) {
      if (!isHookName(statement.name?.text) && containsJsx(statement.body)) return true;
    } else if (ts.isVariableStatement(statement) && hasExportModifier(statement)) {
      for (const decl of statement.declarationList.declarations) {
        const name = ts.isIdentifier(decl.name) ? decl.name.text : "";
        if (!isHookName(name) && containsJsx(decl.initializer)) return true;
      }
    } else if (ts.isClassDeclaration(statement) && hasExportModifier(statement)) {
      if (containsJsx(statement)) return true;
    } else if (ts.isExportAssignment(statement)) {
      if (containsJsx(statement.expression)) return true;
      if (ts.isIdentifier(statement.expression)) {
        const local = findLocalDeclaration(sourceFile, statement.expression.text);
        if (local && !isHookName(statement.expression.text) && containsJsx(local)) return true;
      }
    } else if (ts.isExportDeclaration(statement) && !statement.moduleSpecifier && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      for (const element of statement.exportClause.elements) {
        const localName = (element.propertyName ?? element.name).text;
        const local = findLocalDeclaration(sourceFile, localName);
        if (local && !isHookName(localName) && containsJsx(local)) return true;
      }
    }
  }
  return false;
}

const storyId = (componentsDir, file) =>
  path.relative(componentsDir, file).replace(/\.stories\.tsx$/, "").split(path.sep).join("/");

/**
 * The story file ids the preview harness accepts (FILE in
 * .storybook/embed/protocol.ts; a test keeps the two identical): lowercase
 * path segments, no dots. A page must never point at a file it would refuse.
 */
export const STORY_FILE_ID = /^[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*$/;

const TAG_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// "all" is the Overview's unfiltered view.
const RESERVED_TAG_SLUGS = new Set([DESIGN_SYSTEM.slug, "all"]);

/**
 * Each area's tag slug: its own `slug` in areas.json, else its folder name.
 * Never derived from the title, so retitling a tag keeps its `?tag=` links and
 * the prefixed page slugs that use it. Fails on a slug that is malformed,
 * reserved, or shared by two areas.
 */
function areaSlugs(areas, dirs) {
  const slugs = new Map();
  const owners = new Map();
  for (const dir of new Set([...Object.keys(areas), ...dirs])) {
    const slug = areas[dir]?.slug ?? kebab(dir);
    const fail = (why) => {
      throw new Error(`areas.json: "${dir}" has the slug "${slug}", ${why}`);
    };
    if (!TAG_SLUG.test(slug)) fail("but a slug is lowercase words joined by hyphens");
    if (RESERVED_TAG_SLUGS.has(slug)) fail("which is reserved");
    if (owners.has(slug)) fail(`which "${owners.get(slug)}" already uses`);
    owners.set(slug, dir);
    slugs.set(dir, slug);
  }
  return slugs;
}

export function buildModel({ units, docs, texts, stories, areas, componentsDir }) {
  const warnings = [];
  const coverage = { noSummary: [], noStory: [], noIntro: [] };
  const entries = [];
  const slugOf = areaSlugs(areas, units.filter((u) => u.kind === "feature").map((u) => u.area));
  const tagOf = (unit) => {
    if (unit.kind === "primitive") return DESIGN_SYSTEM;
    return { slug: slugOf.get(unit.area), title: areas[unit.area]?.title ?? titleFromSlug(unit.area) };
  };

  for (const unit of units) {
    const all = unit.files.flatMap((file) => toExportDocs(texts.get(file) ?? "", docs.get(file) ?? []));
    const primary = primaryExport(all, unit.slug);
    if (!primary) {
      if (unit.files.some((file) => exportsRendering(texts.get(file) ?? "", file))) {
        warnings.push(`${unit.id}: no component export could be read, so it has no entry`);
      }
      continue;
    }
    if (primary.internal) continue;
    const shown = [primary, ...all.filter((e) => e !== primary && !e.internal)];
    const { summary, guidance } = splitDescription(primary.description);
    const storyEntries = unit.storyFiles.flatMap((file) => {
      const visible = (stories.get(file)?.stories ?? []).filter((s) => s.docs);
      const id = storyId(componentsDir, file);
      if (visible.length && !STORY_FILE_ID.test(id)) {
        throw new Error(
          `${path.relative(componentsDir, file).split(path.sep).join("/")}: the preview harness only loads story files ` +
            "named in lowercase letters, digits, hyphens, and underscores; rename the file",
        );
      }
      return visible.map(({ exportName, name, description, code, minHeight }) => ({ exportName, name, description, code, minHeight, file: id }));
    });
    if (unit.kind === "feature") {
      if (areas[unit.area]?.exclude) continue;
      if (!summary) coverage.noSummary.push(unit.id);
      if (!storyEntries.length) coverage.noStory.push(unit.id);
    }

    entries.push({
      id: unit.id,
      kind: unit.kind,
      baseSlug: unit.slug,
      area: unit.area,
      title: titleFromSlug(unit.slug),
      tag: tagOf(unit),
      name: primary.name,
      importPath: `~/components/${unit.id}`,
      // A default export is imported by its own binding, ahead of the braces.
      defaultImport: shown.find((e) => e.isDefault)?.name ?? null,
      importNames: shown.filter((e) => !e.isDefault).map((e) => e.name),
      summary,
      guidance,
      exports: shown.map(({ name, description, props, isDefault }) => ({ name, description, props, isDefault })),
      stories: storyEntries,
      // The card shows the page's first example. A fixed height does not rule
      // a story out: it reserves room for a popover the reader can open, and
      // thumbnails hide portals. The rule for authors is that a docs-visible
      // story does not open a popover on mount (it would pull the reader's
      // focus into its preview), so its resting state is what the card shows.
      thumbnail: storyEntries[0] ?? null,
    });
  }

  // Primitives own the bare slug. A feature keeps its bare slug only when no
  // other component shares it; otherwise its tag disambiguates.
  const baseCount = new Map();
  for (const e of entries) baseCount.set(e.baseSlug, (baseCount.get(e.baseSlug) ?? 0) + 1);
  const owners = new Map();
  const components = entries.map(({ baseSlug, area, ...entry }) => {
    const slug = entry.kind === "primitive" || baseCount.get(baseSlug) === 1 ? baseSlug : `${entry.tag.slug}-${baseSlug}`;
    if (RESERVED_SLUGS.has(slug)) throw new Error(`${entry.id}: the page slug "${slug}" is reserved; rename the file`);
    if (owners.has(slug)) throw new Error(`${owners.get(slug)} and ${entry.id} both resolve to /components/${slug}`);
    owners.set(slug, entry.id);
    return { ...entry, slug };
  });
  components.sort((a, b) => a.title.localeCompare(b.title) || a.tag.title.localeCompare(b.tag.title));

  const counts = new Map();
  for (const c of components) counts.set(c.tag.slug, (counts.get(c.tag.slug) ?? 0) + 1);
  const areaTags = [...new Set(entries.filter((e) => e.kind === "feature").map((e) => e.area))].map((dir) => {
    const meta = areas[dir];
    if (!meta) warnings.push(`area "${dir}" is not in areas.json, so its tag is titled from its folder name`);
    if (!meta?.intro) coverage.noIntro.push(dir);
    const title = meta?.title ?? titleFromSlug(dir);
    return { slug: slugOf.get(dir), title, intro: meta?.intro ?? null, order: meta?.order ?? Number.MAX_SAFE_INTEGER };
  });
  areaTags.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  const tags = [{ ...DESIGN_SYSTEM, intro: null, order: 0 }, ...areaTags]
    .filter((t) => counts.has(t.slug))
    .map((t) => ({ ...t, count: counts.get(t.slug) }));

  return { components, tags, warnings, coverage };
}

const DECLARED = /\b(?:const|let|var)\s+([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)\b/g;
const READS_ENV = /\b(?:process\.env|import\.meta\.env)\b/;

/** The variables in one file whose initializer reads `process.env` or `import.meta.env`. */
function envDeclarations(text) {
  const names = new Set();
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && READS_ENV.test(node.initializer.getText())) {
      names.add(node.name.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile("source.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return names;
}

/**
 * Constants declared in the app's source, which the leak check lets through
 * its env-var rule: a name the source declares is code, not configuration.
 * A name initialized from `process.env` or `import.meta.env` anywhere is
 * configuration by definition, so it is left out and stays subject to the rule.
 */
export function collectIdentifiers(texts) {
  const declared = new Set();
  const fromEnv = new Set();
  for (const text of texts) {
    for (const [, name] of text.matchAll(DECLARED)) declared.add(name);
    // Only the few files that read the environment need a real parse.
    if (READS_ENV.test(text)) for (const name of envDeclarations(text)) fromEnv.add(name);
  }
  return [...declared].filter((name) => !fromEnv.has(name)).sort();
}
