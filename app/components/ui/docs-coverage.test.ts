import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";
import { describe, expect, it } from "vitest";

// Every design-system primitive is published in the docs' Component Library,
// so each one needs a summary (the JSDoc on its main export) and at least one
// story the docs show. The docs generator (docs/scripts/lib/components.mjs)
// applies the same rules; this test gives the feedback in the app's own suite.

const UI = path.dirname(fileURLToPath(import.meta.url));
const GROUPS = ["atoms", "molecules", "organisms"];
const pascal = (slug: string) => slug.replace(/(^|-)([a-z0-9])/g, (_, __, c: string) => c.toUpperCase());
const isComponent = (name: string) => name.endsWith(".tsx") && !/\.(test|stories)\.tsx$/.test(name);

type Primitive = { slug: string; files: string[]; storyFiles: string[] };

function primitives(): Primitive[] {
  return GROUPS.flatMap((group) => {
    const dir = path.join(UI, group);
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry): Primitive[] => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!existsSync(path.join(full, "index.ts"))) return [];
        const names = readdirSync(full);
        return [{
          slug: entry.name,
          files: names.filter(isComponent).map((n) => path.join(full, n)),
          storyFiles: names.filter((n) => n.endsWith(".stories.tsx")).map((n) => path.join(full, n)),
        }];
      }
      if (!isComponent(entry.name)) return [];
      const story = full.replace(/\.tsx$/, ".stories.tsx");
      return [{ slug: entry.name.replace(/\.tsx$/, ""), files: [full], storyFiles: existsSync(story) ? [story] : [] }];
    });
  });
}

const parse = (file: string) =>
  ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const isExported = (node: ts.Node) =>
  ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

/** Exported PascalCase declarations with their JSDoc text, in source order. */
function exportsOf(file: string): { name: string; doc: string }[] {
  const out: { name: string; doc: string }[] = [];
  for (const statement of parse(file).statements) {
    if (!isExported(statement)) continue;
    const declarations = ts.isVariableStatement(statement)
      ? statement.declarationList.declarations
      : ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)
        ? [statement]
        : [];
    for (const declaration of declarations) {
      const name = declaration.name && ts.isIdentifier(declaration.name) ? declaration.name.text : "";
      if (!/^[A-Z]/.test(name) || /^[A-Z0-9_]+$/.test(name)) continue;
      const jsDoc = ts.getJSDocCommentsAndTags(declaration).filter(ts.isJSDoc).at(-1);
      out.push({ name, doc: (jsDoc && ts.getTextOfJSDocComment(jsDoc.comment)?.trim()) || "" });
    }
  }
  return out;
}

function docsVisibleStories(file: string): string[] {
  const text = readFileSync(file, "utf8");
  const metaHidden = /const meta = \{[\s\S]*?tags:\s*\[[^\]]*"!docs"/.test(text.split("export default")[0]);
  const visible: string[] = [];
  for (const statement of parse(file).statements) {
    if (!ts.isVariableStatement(statement) || !isExported(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      const source = declaration.getText();
      const hidden = /tags:\s*\[[^\]]*"!docs"/.test(source) || (metaHidden && !/tags:\s*\[[^\]]*"docs"/.test(source));
      if (!hidden && ts.isIdentifier(declaration.name)) visible.push(declaration.name.text);
    }
  }
  return visible;
}

describe("Component Library coverage", () => {
  for (const primitive of primitives()) {
    describe(primitive.slug, () => {
      it("has a summary on its main export", () => {
        const all = primitive.files.flatMap(exportsOf);
        const main = all.find((e) => e.name === pascal(primitive.slug)) ?? all[0];
        expect(main, "no exported component").toBeDefined();
        expect(main!.doc, `${main!.name} has no JSDoc summary`).not.toBe("");
      });

      it("has a story the docs show", () => {
        expect(primitive.storyFiles.flatMap(docsVisibleStories)).not.toHaveLength(0);
      });
    });
  }
});
