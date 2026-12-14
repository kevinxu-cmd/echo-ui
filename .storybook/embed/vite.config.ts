import { readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, "../..");
const publicDir = path.join(appRoot, "public");
// Where main.tsx's story index globs (`../../app/components/**/*.stories.tsx`).
const storiesDir = path.join(appRoot, "app/components");

// Previews render English only, so the CJK faces app.css declares are never
// requested; shipping them would add about 62 MB to every docs deploy.
const UNUSED_FONTS = [/^NotoSansTC/, /^LXGWWenKai/, /\.md$/];

/**
 * Vite copies the whole public dir so app.css's `/fonts/...` URLs resolve and
 * get the base prepended. A preview needs nothing else from it, so keep
 * `fonts/` minus the unused faces and drop the rest.
 */
function prunePublicCopy(): Plugin {
  let outDir = "";
  return {
    name: "echo-docs-embed:prune-public",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      for (const entry of readdirSync(publicDir)) {
        if (entry !== "fonts") rmSync(path.join(outDir, entry), { recursive: true, force: true });
      }
      const fonts = path.join(outDir, "fonts");
      for (const file of readdirSync(fonts)) {
        if (UNUSED_FONTS.some((pattern) => pattern.test(file))) rmSync(path.join(fonts, file));
      }
    },
  };
}

/**
 * The story index is an `import.meta.glob`, which Vite refreshes when its
 * watcher reports a matching file added or deleted. The watcher covers only
 * this root; outside it, Vite watches the files it has loaded, one by one, and
 * never their directories. So a story file added under app/components raised
 * no event, and the harness kept answering "There is no stories file named"
 * until something else reloaded main.tsx. Watching the directory itself makes
 * every add and delete refresh the index.
 */
function watchStories(): Plugin {
  return {
    name: "echo-docs-embed:watch-stories",
    apply: "serve",
    configureServer(server) {
      server.watcher.add(storiesDir);
    },
  };
}

// Deliberately not the app's vite.config.ts: its React Router plugin wires up
// SSR and route modules and cannot serve a plain page (the same reason
// .storybook/vite.config.ts exists). JSX goes through esbuild's automatic
// runtime, as the app's tsconfig sets.
export default defineConfig({
  root: here,
  // The docs site's base (DOCS_BASE, "/" unless deployed under a subpath) comes first.
  base: `${process.env.DOCS_BASE || "/"}components/embed/`,
  publicDir,
  esbuild: { jsx: "automatic" },
  plugins: [tsconfigPaths({ root: appRoot }), tailwindcss(), prunePublicCopy(), watchStories()],
  server: { port: 6007, strictPort: true },
  build: {
    // The docs site serves this directory; see docs/ `components:embed`.
    outDir: path.resolve(appRoot, "docs/public/components/embed"),
    emptyOutDir: true,
    // The entry carries React, the app's English copy, and the story index, and
    // the agent icon map carries every Lucide icon, since an agent names its
    // icon at runtime. Both load once per docs visit and stay cached, so the
    // default 500 kB warning would only flag sizes this harness needs.
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      onwarn(warning, warn) {
        // The harness is a client-only bundle, so a dependency's "use client"
        // directive means nothing here, and Rollup reports dropping each one.
        // Every other warning still comes through.
        if (warning.code === "MODULE_LEVEL_DIRECTIVE") return;
        warn(warning);
      },
    },
  },
});
