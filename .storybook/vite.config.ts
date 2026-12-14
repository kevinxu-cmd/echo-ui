import { defineConfig } from "vite";

// Storybook-only Vite config. Intentionally empty.
//
// @storybook/builder-vite auto-discovers the project's vite.config.ts when no
// explicit `viteConfigPath` is given. The app's config registers the React
// Router framework plugin (`reactRouter()`), which wires up SSR + route virtual
// modules and is incompatible with Storybook's own entry/build. Pointing the
// builder at this empty file (via `framework.options.builder.viteConfigPath` in
// main.ts) prevents that plugin from loading. The plugins Storybook genuinely
// needs - Tailwind v4 and the `~/*` path alias - are added in main.ts
// `viteFinal`, and React support is provided by the @storybook/react-vite preset.
export default defineConfig({});
