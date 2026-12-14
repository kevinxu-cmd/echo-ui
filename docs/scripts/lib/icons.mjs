// The Lucide icons the app imports, with their SVG, read from the app's own
// installed lucide-react so glyphs always match the version the app ships.
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";

const IMPORT = /import\s*\{([^}]*)\}\s*from\s*["']lucide-react["']/g;
// `import * as Lucide from "lucide-react"`, then `Lucide.Settings` in the file.
// A type-only namespace import names types, not icons.
const NAMESPACE = /import\s+\*\s+as\s+([A-Za-z_$][\w$]*)\s+from\s*["']lucide-react["']/g;
const NOT_ICONS = new Set(["LucideIcon", "LucideProps", "IconNode"]);

const escape = (name) => name.replace(/\$/g, "\\$");

/** The members a file reads off a namespace: `Name.Member` and `Name["Member"]`. */
function namespaceMembers(text, namespace) {
  const id = escape(namespace);
  const access = new RegExp(`(?<![\\w$.])${id}\\s*(?:\\.\\s*([A-Za-z_$][\\w$]*)|\\[\\s*(["'])([A-Za-z_$][\\w$]*)\\2\\s*\\])`, "g");
  return [...text.matchAll(access)].map((m) => m[1] ?? m[3]);
}

export function collectIconImports(sources) {
  const uses = new Map();
  const use = (name, file) => {
    if (!/^[A-Z][A-Za-z0-9]*$/.test(name) || NOT_ICONS.has(name)) return;
    if (!uses.has(name)) uses.set(name, new Set());
    uses.get(name).add(file);
  };
  for (const { file, text } of sources) {
    for (const match of text.matchAll(IMPORT)) {
      for (const raw of match[1].split(",")) {
        const part = raw.trim();
        if (!part || part.startsWith("type ")) continue;
        use(part.split(/\s+as\s+/)[0].trim(), file);
      }
    }
    for (const [, namespace] of text.matchAll(NAMESPACE)) {
      for (const name of namespaceMembers(text, namespace)) use(name, file);
    }
  }
  return uses;
}

const EXPORT_LINE = /^export \{([^}]*)\} from '\.\/icons\/([\w-]+)\.js';$/gm;

/** Every exported name (canonical and alias) to its icon file's basename. */
export function readLucideIndex(esmDir) {
  const text = readFileSync(path.join(esmDir, "lucide-react.js"), "utf8");
  const index = new Map();
  for (const [, names, file] of text.matchAll(EXPORT_LINE)) {
    for (const part of names.split(",")) {
      const alias = part.trim().replace(/^default as /, "");
      if (alias) index.set(alias, file);
    }
  }
  return index;
}

/**
 * Evaluates the icon module's `__iconNode` literal in an empty context.
 * Importing the module would pull in React through createLucideIcon, which
 * Node cannot load as ESM named exports.
 */
export function readIconNode(esmDir, iconFile) {
  const text = readFileSync(path.join(esmDir, "icons", `${iconFile}.js`), "utf8");
  const literal = /const __iconNode = (\[[\s\S]*?\]);/.exec(text)?.[1];
  if (!literal) throw new Error(`lucide-react icon ${iconFile} has no __iconNode`);
  const result = vm.runInNewContext(`(${literal})`, {}, { timeout: 100 });
  return JSON.parse(JSON.stringify(result));
}

const attr = (value) => String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;");

export function iconNodeToSvg(node) {
  const children = node
    .map(([tag, attrs]) => {
      const list = Object.entries(attrs)
        .filter(([key]) => key !== "key")
        .map(([key, value]) => `${key}="${attr(value)}"`)
        .join(" ");
      return `<${tag} ${list}/>`;
    })
    .join("");
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    `stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${children}</svg>`
  );
}

const pascal = (kebab) => kebab.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());

export function buildIcons({ sources, lucideEsmDir }) {
  const uses = collectIconImports(sources);
  const index = readLucideIndex(lucideEsmDir);
  const byFile = new Map();
  const unknown = [];
  for (const [name, files] of uses) {
    const iconFile = index.get(name);
    if (!iconFile) {
      unknown.push(name);
      continue;
    }
    if (!byFile.has(iconFile)) byFile.set(iconFile, { names: new Set(), files: new Set() });
    const entry = byFile.get(iconFile);
    entry.names.add(name);
    for (const file of files) entry.files.add(file);
  }
  const icons = [...byFile].map(([iconFile, entry]) => {
    const name = pascal(iconFile);
    return {
      name,
      aliases: [...entry.names].filter((n) => n !== name).sort(),
      count: entry.files.size,
      svg: iconNodeToSvg(readIconNode(lucideEsmDir, iconFile)),
    };
  });
  icons.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { icons, unknown: unknown.sort() };
}
