// Reads a Storybook CSF file with the TypeScript compiler API. Stories are
// parsed, never executed: the generator runs in Node, the stories need a DOM.
import ts from "typescript";

import { ownSpelling } from "./spelling.mjs";

/** A story's export name as a sentence-case heading: "KpiRow" is "KPI row". */
export function sentenceCase(exportName) {
  const words = exportName
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(" ");
  return words
    .map((word, i) => {
      const own = ownSpelling(word);
      if (own) return own;
      if (i === 0) return word[0].toUpperCase() + word.slice(1);
      return word.length > 1 && word === word.toUpperCase() ? word : word.toLowerCase();
    })
    .join(" ");
}

function unwrap(node) {
  while (
    node &&
    (ts.isSatisfiesExpression(node) ||
      ts.isAsExpression(node) ||
      ts.isParenthesizedExpression(node) ||
      ts.isTypeAssertionExpression(node))
  ) {
    node = node.expression;
  }
  return node;
}

const nameOf = (member) =>
  member.name && (ts.isIdentifier(member.name) || ts.isStringLiteral(member.name) || ts.isNumericLiteral(member.name))
    ? member.name.text
    : null;

/**
 * An object literal's own properties, with any `...X` spread of a same-file
 * `const X` (itself an object literal, resolved the same way, recursively)
 * merged in first so a later same-name property overrides it. `resolved` is
 * false when a spread's source could not be traced this way (an imported
 * name, a call, a member expression, or a self-reference cycle), or when a
 * property's name cannot be read (`[KEY]: ...`); callers that need to
 * synthesize code treat the whole object as untrustworthy then, even though
 * whatever did resolve is still returned in `properties`.
 * A shorthand property (`{ items }`) is the identifier it names, exactly as
 * `{ items: items }` would be; a method (`onClick() {}`) or accessor
 * (`get title() {}`) is its own declaration.
 */
function effectiveProperties(node, sourceFile, seen = new Set()) {
  node = unwrap(node);
  if (!node) return { properties: new Map(), resolved: true };
  if (ts.isIdentifier(node)) {
    if (seen.has(node.text)) return { properties: new Map(), resolved: false };
    const init = findConst(sourceFile, node.text);
    if (init == null) return { properties: new Map(), resolved: false };
    return effectiveProperties(init, sourceFile, new Set(seen).add(node.text));
  }
  if (!ts.isObjectLiteralExpression(node)) return { properties: new Map(), resolved: false };
  const properties = new Map();
  let resolved = true;
  for (const prop of node.properties) {
    if (ts.isSpreadAssignment(prop)) {
      const spread = effectiveProperties(prop.expression, sourceFile, seen);
      if (!spread.resolved) resolved = false;
      for (const [name, value] of spread.properties) properties.set(name, value);
    } else {
      const name = nameOf(prop);
      if (name === null) {
        resolved = false;
        continue;
      }
      if (ts.isPropertyAssignment(prop)) properties.set(name, unwrap(prop.initializer));
      else if (ts.isShorthandPropertyAssignment(prop)) properties.set(name, prop.name);
      else if (ts.isMethodDeclaration(prop) || ts.isGetOrSetAccessorDeclaration(prop)) properties.set(name, prop);
    }
  }
  return { properties, resolved };
}

/** A property's effective value (spreads resolved); a method (`render() {}`) or accessor returns its declaration. */
function member(object, name, sourceFile) {
  if (!object) return null;
  return effectiveProperties(object, sourceFile).properties.get(name) ?? null;
}

const path = (object, sourceFile, ...names) => names.reduce((node, name) => member(node, name, sourceFile), object);

/**
 * The value a same-file `const` identifier names, or a property of a same-file
 * object (`Content.render`, another story's render), followed through any
 * chain of them, so `{ tags }` reads `const tags = [...]` as Storybook itself
 * does. Any other node is returned unwrapped. Null when a name cannot be
 * traced this way: an import, a parameter, or a cycle.
 */
function constValue(node, sourceFile, seen = new Set()) {
  node = unwrap(node);
  if (!node || seen.has(node)) return null;
  seen.add(node);
  if (ts.isIdentifier(node)) {
    const init = findConst(sourceFile, node.text);
    return init == null ? null : constValue(init, sourceFile, seen);
  }
  if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.name)) {
    const object = constValue(node.expression, sourceFile, seen);
    const value = object && ts.isObjectLiteralExpression(object) ? member(object, node.name.text, sourceFile) : null;
    return value && constValue(value, sourceFile, seen);
  }
  return node;
}

function strings(node, sourceFile) {
  node = constValue(node, sourceFile);
  if (!node || !ts.isArrayLiteralExpression(node)) return [];
  return node.elements.filter(ts.isStringLiteralLike).map((e) => e.text);
}

function stringValue(node, sourceFile) {
  node = constValue(node, sourceFile);
  return node && ts.isStringLiteralLike(node) ? node.text : null;
}

function findConst(sourceFile, name) {
  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const d of statement.declarationList.declarations) {
      if (ts.isIdentifier(d.name) && d.name.text === name) return unwrap(d.initializer);
    }
  }
  return null;
}

function findMeta(sourceFile) {
  const assignment = sourceFile.statements.find((s) => ts.isExportAssignment(s) && !s.isExportEquals);
  let expression = assignment ? unwrap(assignment.expression) : null;
  if (expression && ts.isIdentifier(expression)) expression = findConst(sourceFile, expression.text);
  return expression && ts.isObjectLiteralExpression(expression) ? expression : null;
}

function jsDoc(node) {
  const docs = ts.getJSDocCommentsAndTags(node).filter(ts.isJSDoc);
  const doc = docs[docs.length - 1];
  const text = doc ? ts.getTextOfJSDocComment(doc.comment)?.trim() : null;
  return text || null;
}

function dedent(text) {
  const lines = text.replace(/^\n+|\s+$/g, "").split("\n");
  const indents = lines.slice(1).filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length);
  const cut = indents.length ? Math.min(...indents) : 0;
  return [lines[0].trimStart(), ...lines.slice(1).map((l) => l.slice(cut))].join("\n");
}

function functionCode(fn, sourceFile) {
  const body = fn.body;
  if (!body) return null;
  if (ts.isBlock(body)) {
    const inner = sourceFile.text.slice(body.getStart(sourceFile) + 1, body.getEnd() - 1);
    return dedent(inner);
  }
  return dedent(unwrap(body).getText(sourceFile));
}

const isFunction = (node) =>
  node && (ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isMethodDeclaration(node));

/** An object's effective `[name, valueNode]` pairs, spreads resolved (see `effectiveProperties`). */
function argEntries(object, sourceFile) {
  if (!object) return { entries: [], resolved: true };
  const { properties, resolved } = effectiveProperties(object, sourceFile);
  return { entries: [...properties], resolved };
}

const INDENT = "  ";
// About what the docs' code block shows without scrolling sideways.
const LINE_WIDTH = 80;

const isJsx = (node) => ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node);

/** The number of spaces that start the source line `position` is on. */
function indentAt(sourceFile, position) {
  const { line } = sourceFile.getLineAndCharacterOfPosition(position);
  return /^ */.exec(sourceFile.text.slice(sourceFile.getPositionOfLineAndCharacter(line, 0)))[0].length;
}

/** Where each string or template literal in `node` starts and ends: a line break inside one is part of its value. */
function literalSpans(node, sourceFile) {
  const spans = [];
  const visit = (child) => {
    if (ts.isStringLiteral(child) || ts.isNoSubstitutionTemplateLiteral(child) || ts.isTemplateExpression(child)) {
      spans.push([child.getStart(sourceFile), child.getEnd()]);
    } else {
      ts.forEachChild(child, visit);
    }
  };
  visit(node);
  return spans;
}

/**
 * The source from `from` to `to` with its lines after the first moved so a
 * line indented `base` sits at `indent`, each keeping its depth relative to
 * that line, as if it had been written in place. A line that starts inside
 * one of `spans` (string and template literals) belongs to that literal's
 * value, so it stays exactly as written.
 */
function reindentRange(sourceFile, from, to, base, indent, spans) {
  let lineStart = from;
  return sourceFile.text
    .slice(from, to)
    .split("\n")
    .map((line, i) => {
      const at = lineStart;
      lineStart += line.length + 1;
      if (i === 0 || spans.some(([start, end]) => at > start && at < end)) return line;
      if (!line.trim()) return "";
      const depth = /^ */.exec(line)[0].length;
      return indent + " ".repeat(Math.max(0, depth - base)) + line.slice(depth);
    })
    .join("\n");
}

/** A value's source, re-indented so the line it starts on sits at `indent` (see `reindentRange`). */
function reindent(node, sourceFile, indent) {
  const start = node.getStart(sourceFile);
  const base = indentAt(sourceFile, start);
  return reindentRange(sourceFile, start, node.getEnd(), base, indent, literalSpans(node, sourceFile));
}

/**
 * True when an arrow function behaves exactly as this method-shorthand arg
 * (`onClick(event) { ... }`) does: it is not a generator, and nothing in it
 * reads the `this`, `arguments`, `super`, or `new.target` a method binds and
 * an arrow does not. Type parameters rule it out too: in a .tsx file, `<T>(`
 * reads as a JSX tag.
 */
function isArrowable(method) {
  if (method.asteriskToken || method.typeParameters || !method.body) return false;
  let binds = false;
  const visit = (node) => {
    if (
      node.kind === ts.SyntaxKind.ThisKeyword ||
      node.kind === ts.SyntaxKind.SuperKeyword ||
      (ts.isMetaProperty(node) && node.keywordToken === ts.SyntaxKind.NewKeyword) ||
      (ts.isIdentifier(node) && (node.text === "arguments" || node.text === "this"))
    ) {
      binds = true;
    } else if (!binds) {
      ts.forEachChild(node, visit);
    }
  };
  method.parameters.forEach(visit);
  visit(method.body);
  return !binds;
}

/** A method-shorthand arg as the arrow function it behaves as (see `isArrowable`), laid out like `reindent`. */
function arrow(method, sourceFile, indent) {
  const start = method.getStart(sourceFile);
  const base = indentAt(sourceFile, start);
  const spans = literalSpans(method, sourceFile);
  const bodyStart = method.body.getStart(sourceFile);
  const head = reindentRange(sourceFile, method.name.getEnd(), bodyStart, base, indent, spans).trim();
  const body = reindentRange(sourceFile, bodyStart, method.body.getEnd(), base, indent, spans);
  const isAsync = method.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword);
  return `${isAsync ? "async " : ""}${head} => ${body}`;
}

/** A value written as the expression it is, laid out like `reindent`. */
const expression = (node, sourceFile, indent) =>
  ts.isMethodDeclaration(node) ? arrow(node, sourceFile, indent) : reindent(node, sourceFile, indent);

// What a JSX attribute's name can be, without the namespaced `a:b` form React refuses.
const JSX_NAME = /^[A-Za-z_$][\w$-]*$/;

/**
 * True when synthesized JSX shows this arg as Storybook passes it: its name
 * is one an attribute can have, and its value is an expression (a literal, a
 * name, a member access, a call, anything else written in place) or a method
 * an arrow function can stand in for. A getter or setter is neither.
 */
function isPrintable(name, node) {
  if (!JSX_NAME.test(name)) return false;
  if (ts.isMethodDeclaration(node)) return isArrowable(node);
  return !ts.isGetOrSetAccessorDeclaration(node);
}

// JSX reads a quoted attribute verbatim, except that it decodes character
// references (`&amp;`); text children are also trimmed at line breaks and
// cannot hold `{`, `}`, `<`, or `>`. A string that would change or not parse
// is written as an expression instead.
const REFERENCE = /&(#?\w+);/;
const isPlainAttribute = (value) => !/["\n]/.test(value) && !REFERENCE.test(value);
const isPlainText = (value) => value !== "" && value === value.trim() && !/[{}<>\n]/.test(value) && !REFERENCE.test(value);

/** One attribute, laid out for its own line in a broken opening tag. */
function attribute(name, node, sourceFile) {
  if (ts.isStringLiteralLike(node) && isPlainAttribute(node.text)) return `${name}="${node.text}"`;
  if (node.kind === ts.SyntaxKind.TrueKeyword) return name;
  // Multi-line JSX sits on lines of its own between the braces; any other
  // value opens right after `{` and closes its last line with `}`.
  if (isJsx(node) && node.getText(sourceFile).includes("\n")) {
    const inner = INDENT.repeat(2);
    return `${name}={\n${inner}${reindent(node, sourceFile, inner)}\n${INDENT}}`;
  }
  return `${name}={${expression(node, sourceFile, INDENT)}}`;
}

/** The children, laid out for their own line inside the element. */
function childrenOf(node, sourceFile) {
  if (ts.isStringLiteralLike(node) && isPlainText(node.text)) return node.text;
  const value = expression(node, sourceFile, INDENT);
  return isJsx(node) ? value : `{${value}}`;
}

/**
 * The JSX a reader would write for these args, formatted by hand: on one line
 * when it fits; else with the children on lines of their own; and when the
 * opening tag does not fit either, or a value spans lines, one attribute per
 * line.
 */
function synthesize(component, args, sourceFile) {
  const attributes = [];
  let children = null;
  for (const [name, raw] of args) {
    const node = unwrap(raw);
    if (name === "children") children = childrenOf(node, sourceFile);
    else attributes.push(attribute(name, node, sourceFile));
  }
  const opening = `<${component}${attributes.map((a) => ` ${a}`).join("")}`;
  const oneLine = children === null ? `${opening} />` : `${opening}>${children}</${component}>`;
  if (!oneLine.includes("\n") && oneLine.length <= LINE_WIDTH) return oneLine;
  if (children === null) return `<${component}${attributes.map((a) => `\n${INDENT}${a}`).join("")}\n/>`;
  const open =
    !opening.includes("\n") && opening.length + 1 <= LINE_WIDTH
      ? `${opening}>`
      : `<${component}${attributes.map((a) => `\n${INDENT}${a}`).join("")}\n>`;
  return `${open}\n${INDENT}${children}\n</${component}>`;
}

function heightOf(node, sourceFile) {
  node = constValue(node, sourceFile);
  if (!node) return null;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isStringLiteralLike(node)) {
    const px = /^(\d+)(px)?$/.exec(node.text.trim());
    return px ? Number(px[1]) : null;
  }
  return null;
}

/** `!docs` hides, `docs` shows again; later tags win, story tags after meta tags. */
function isDocsVisible(tags) {
  let visible = true;
  for (const tag of tags) {
    if (tag === "!docs") visible = false;
    else if (tag === "docs") visible = true;
  }
  return visible;
}

export function parseStoryFile(text, fileName) {
  const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const meta = findMeta(sourceFile);
  const componentNode = member(meta, "component", sourceFile);
  const component = componentNode && ts.isIdentifier(componentNode) ? componentNode.text : null;
  const metaTags = strings(member(meta, "tags", sourceFile), sourceFile);
  const metaArgsResult = argEntries(member(meta, "args", sourceFile), sourceFile);
  const metaHeight = heightOf(path(meta, sourceFile, "parameters", "docs", "story", "height"), sourceFile);
  const metaRender = member(meta, "render", sourceFile);
  const excluded = new Set(strings(member(meta, "excludeStories", sourceFile), sourceFile));

  const stories = [];
  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    if (!statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name)) continue;
      const exportName = declaration.name.text;
      if (exportName === "__namedExportsOrder" || excluded.has(exportName)) continue;
      const init = unwrap(declaration.initializer);
      const object = init && ts.isObjectLiteralExpression(init) ? init : null;
      // Resolves any `...` spread in the story object itself, so a story
      // built by spreading another same-file story inherits its render,
      // args, name, tags, and parameters (later properties still override).
      const storyProps = object ? effectiveProperties(object, sourceFile) : { properties: new Map(), resolved: true };

      let code = null;
      if (storyProps.resolved) {
        // CSF3: a story with no render of its own, after resolving spreads, uses the meta's.
        const renderNode = isFunction(init) ? init : storyProps.properties.get("render") ?? metaRender;
        if (renderNode) {
          // A render this parser cannot read (an import, a call) keeps the
          // story source below: JSX from the args would not be what it renders.
          const render = constValue(renderNode, sourceFile);
          if (isFunction(render)) code = functionCode(render, sourceFile);
        } else if (component) {
          const storyArgs = argEntries(storyProps.properties.get("args") ?? null, sourceFile);
          if (metaArgsResult.resolved && storyArgs.resolved) {
            const merged = new Map(metaArgsResult.entries);
            for (const [name, node] of storyArgs.entries) merged.set(name, node);
            const args = [...merged];
            if (args.every(([name, node]) => isPrintable(name, node))) code = synthesize(component, args, sourceFile);
          }
        }
      }
      if (code === null) code = statement.getText(sourceFile);

      const tags = strings(storyProps.properties.get("tags") ?? null, sourceFile);
      const heightNode = path(object, sourceFile, "parameters", "docs", "story", "height");
      stories.push({
        exportName,
        name: stringValue(storyProps.properties.get("name") ?? null, sourceFile) ?? sentenceCase(exportName),
        description: jsDoc(declaration),
        docs: isDocsVisible([...metaTags, ...tags]),
        code,
        minHeight: heightOf(heightNode, sourceFile) ?? metaHeight,
      });
    }
  }
  return { title: stringValue(member(meta, "title", sourceFile), sourceFile), stories };
}
