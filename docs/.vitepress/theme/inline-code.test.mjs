import assert from "node:assert/strict";
import { test } from "node:test";

import { createMarkdownRenderer } from "vitepress";

import { isShortCode, shortInlineCode } from "./inline-code.mjs";

const md = await createMarkdownRenderer(process.cwd());
md.use(shortInlineCode);

const render = (text, relativePath) => md.render(text, { relativePath });

test("short inline code on a Component Library page never breaks inside itself", () => {
  const html = render("The heading steps, `text-h1` to `text-h7`, set a weight.", "components/foundations/typography.md");
  assert.match(html, /<code class="no-break">text-h1<\/code> to <code class="no-break">text-h7<\/code>/);
  // Generated component pages are under the same path.
  assert.match(render("Pass `aria-label`.", "components/button.md"), /<code class="no-break">aria-label<\/code>/);
});

test("long inline code may still wrap, and other sections are unchanged", () => {
  const long = "`markColor=\"var(--text-primary)\"`";
  assert.match(render(long, "components/logomark-echo.md"), /<code>markColor=/);
  assert.match(render("Run `npm run dev`.", "manual/getting-started/create-account.md"), /<code>npm run dev<\/code>/);
});

test("short means up to 24 characters", () => {
  assert.equal(isShortCode("x".repeat(24)), true);
  assert.equal(isShortCode("x".repeat(25)), false);
});
