import { defineConfig } from "vitepress";
import { fileURLToPath, URL } from "node:url";
import componentSidebar from "../.generated/sidebar.json" with { type: "json" };
import { shortInlineCode } from "./theme/inline-code.mjs";

// Hand-written pages; everything else in the tab comes from sidebar.json.
const foundationsSidebar = [
  { text: "Color", link: "/components/foundations/color" },
  { text: "Typography", link: "/components/foundations/typography" },
  { text: "Spacing", link: "/components/foundations/spacing" },
  { text: "Shape and elevation", link: "/components/foundations/shape-and-elevation" },
  { text: "Motion", link: "/components/foundations/motion" },
  { text: "Icons", link: "/components/foundations/icons" },
];

/**
 * The generator writes .generated/ outside the Vite root, where the dev
 * server does not look. Watching it lets a regenerated page reload in place.
 */
function watchGenerated() {
  return {
    name: "echo-docs:watch-generated",
    configureServer(server: { watcher: { add: (path: string) => void } }) {
      server.watcher.add(fileURLToPath(new URL("../.generated", import.meta.url)));
    },
  };
}

export default defineConfig({
  title: "Echo UI",
  // GitHub Pages serves the site under /echo-ui/; DOCS_BASE says so at build time.
  base: process.env.DOCS_BASE || "/",
  description: "Echo UI, an open-source design system: tokens, components, and live examples.",
  srcDir: "content",
  cleanUrls: true,

  markdown: {
    // Short inline code on Component Library pages stays on one line.
    config: (md) => md.use(shortInlineCode),
  },

  head: [
    ["link", { rel: "icon", type: "image/x-icon", href: "/favicon.ico" }],
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:title", content: "Echo UI" }],
    ["meta", { property: "og:description", content: "Echo UI, an open-source design system: tokens, components, and live examples." }],
  ],

  // VitePress roots Vite at srcDir, whose default public dir holds no images.
  vite: {
    publicDir: fileURLToPath(new URL("../public", import.meta.url)),
    plugins: [watchGenerated()],
    server: {
      // Component previews come from the harness dev server in development
      // (scripts/dev.mjs starts it) and from the built copy in public/ otherwise.
      // The trailing slash keeps a component page such as /components/embed-card local.
      proxy: { "/components/embed/": { target: "http://localhost:6007", ws: true } },
    },
    build: {
      // The largest syntax-highlighting grammars are chunks of their own that
      // load only when a code sample needs them; not a size worth a warning.
      chunkSizeWarningLimit: 3000,
    },
  },

  themeConfig: {
    logo: { light: "/echo-mark-light.svg", dark: "/echo-mark-dark.svg", alt: "" },
    siteTitle: "Echo UI",

    nav: [
      { text: "Component Library", link: "/components/", activeMatch: "^/components/" },
      // A separate app, deployed beside the site: `target` makes this a full page load, not a route.
      ...(process.env.DOCS_STORYBOOK ? [{ text: "Storybook", link: "/storybook/", target: "_self" }] : []),
    ],

    sidebar: {
      "/components/": [
        { text: "Component Library", items: [{ text: "Overview", link: "/components/" }] },
        { text: "Foundations", collapsed: false, items: foundationsSidebar },
        { text: "Components", collapsed: false, items: componentSidebar.components },
      ],
    },
  },
});
