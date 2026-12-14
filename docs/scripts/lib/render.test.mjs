import assert from "node:assert/strict";
import { test } from "node:test";

import { createMarkdownRenderer } from "vitepress";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";

import { escapeProse, firstSentence, renderComponent } from "./render.mjs";

const md = await createMarkdownRenderer(process.cwd());

async function renderPage(markdown, params) {
  const app = createSSRApp({ template: `<div>${md.render(markdown)}</div>` });
  app.config.globalProperties.$params = params;
  app.config.warnHandler = (message) => {
    throw new Error(message);
  };
  for (const name of ["ComponentTag", "StoryPreview", "StoryCode", "PropsTable"]) {
    app.component(name, {
      props: ["tag", "file", "story", "name", "minHeight", "rows", "title"],
      template: `<div data-stub="${name}" :data-name="name">{{ tag ? tag.title : "" }}<slot /></div>`,
    });
  }
  return renderToString(app);
}

const PAGE = {
  slug: "button",
  title: "Button",
  tag: { slug: "design-system", title: "Design system" },
  name: "Button",
  importPath: "~/components/ui/atoms/button",
  importNames: ["Button"],
  summary: "The primary action, never a `{{ label }}` placeholder.",
  guidance: "Use one per view, not <Button> twice.\n\n```tsx\n<Button>{\"{{x}}\"}</Button>\n```",
  exports: [{ name: "Button", description: null, props: [{ name: "variant", type: '"primary"', required: false, defaultValue: null, description: null }] }],
  stories: [{ exportName: "Variants", name: "Variants", description: "Mix {{ a }} and <b>b</b>.", code: "<Button />", minHeight: 200, file: "ui/atoms/button" }],
};

const params = { page: { tag: PAGE.tag, exports: PAGE.exports } };

test("prose with markup and mustaches renders literally", async () => {
  const html = await renderPage(renderComponent(PAGE), params);
  assert.match(html, /\{\{ label \}\}/);
  assert.match(html, /not &lt;Button&gt; twice/);
  assert.match(html, /Mix \{\{ a \}\} and &lt;b&gt;b&lt;\/b&gt;\./);
});

test("a component page has title, tag, import, examples, and props", async () => {
  const markdown = renderComponent(PAGE);
  assert.match(markdown, /^# Button\n\n<ComponentTag :tag="\$params\.page\.tag" \/>/);
  assert.match(markdown, /import \{ Button \} from "~\/components\/ui\/atoms\/button";/);
  assert.match(markdown, /## Examples\n\n### Variants/);
  assert.match(markdown, /<StoryPreview file="ui\/atoms\/button" story="Variants" name="Variants" :min-height="200" \/>/);
  assert.match(markdown, /<PropsTable :rows="\$params\.page\.exports\[0\]\.props" \/>/);
  assert.match(await renderPage(markdown, params), /Design system/);
});

test("a preview carries the story's display name, which survives any characters", async () => {
  const story = { ...PAGE.stories[0], exportName: "WithIcons", name: 'With "icons" & <b>{{ x }}</b>' };
  const markdown = renderComponent({ ...PAGE, stories: [story] });
  assert.match(markdown, /story="WithIcons" name="With &quot;icons&quot; &amp; &lt;b&gt;\{\{ x \}\}&lt;\/b&gt;"/);
  const html = await renderPage(markdown, params);
  assert.match(html, /data-stub="StoryPreview" data-name="With &quot;icons&quot; &amp; &lt;b&gt;\{\{ x \}\}&lt;\/b&gt;"/);
});

test("a component without stories has no Examples section", () => {
  const markdown = renderComponent({ ...PAGE, stories: [] });
  assert.doesNotMatch(markdown, /## Examples/);
  assert.match(markdown, /## Props/);
});

test("parts get their own props table", () => {
  const markdown = renderComponent({
    ...PAGE,
    importNames: ["Menu", "MenuItem"],
    exports: [
      { name: "Menu", description: null, props: [] },
      { name: "MenuItem", description: "One row.", props: [] },
    ],
  });
  assert.match(markdown, /import \{ Menu, MenuItem \} from/);
  assert.match(markdown, /### MenuItem\n\n<div v-pre>\n\nOne row\.\n\n<\/div>\n\n<PropsTable :rows="\$params\.page\.exports\[1\]\.props" \/>/);
});

test("a default export is imported by its default binding", () => {
  const logomark = { ...PAGE, importPath: "~/components/ui/atoms/logomark-echo", defaultImport: "LogomarkEcho" };
  assert.match(
    renderComponent({ ...logomark, importNames: ["LogomarkEchoStatic"] }),
    /\n```tsx\nimport LogomarkEcho, \{ LogomarkEchoStatic \} from "~\/components\/ui\/atoms\/logomark-echo";\n```\n/,
  );
  assert.match(
    renderComponent({ ...logomark, importNames: [] }),
    /\n```tsx\nimport LogomarkEcho from "~\/components\/ui\/atoms\/logomark-echo";\n```\n/,
  );
});

test("escapeProse leaves fenced code alone", () => {
  const out = escapeProse("a <b>\n\n```html\n<b>{{ x }}</b>\n```");
  assert.match(out, /a &lt;b&gt;/);
  assert.match(out, /```html\n<b>\{\{ x \}\}<\/b>\n```/);
});

test("a card summary is the first whole sentence, not cut at an abbreviation or inside parentheses", () => {
  assert.equal(
    firstSentence("Static ghost block; size it with `className` (e.g. `h-4 w-24`). Renders nothing else."),
    "Static ghost block; size it with `className` (e.g. `h-4 w-24`).",
  );
  assert.equal(firstSentence("Opens a file, e.g. a PDF. Then shows it."), "Opens a file, e.g. a PDF.");
  assert.equal(firstSentence("Lists rows, i.e. runs vs. drafts, etc. in one table."), "Lists rows, i.e. runs vs. drafts, etc. in one table.");
  assert.equal(firstSentence("Selection checkbox (one per row. Header too). Second sentence."), "Selection checkbox (one per row. Header too).");
  assert.equal(firstSentence("Spans\ntwo lines. Second."), "Spans\ntwo lines.");
  assert.equal(firstSentence("Is it ready? Yes."), "Is it ready?");
  assert.equal(firstSentence("Uses the 0.5px hairline."), "Uses the 0.5px hairline.");
  assert.equal(firstSentence("No closing punctuation"), "No closing punctuation");
  assert.equal(firstSentence(null), null);
});
