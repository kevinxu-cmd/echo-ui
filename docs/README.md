# Echo UI Component Library

The Component Library site: design tokens, icons, and every component in this repository, each shown running in a live preview, with the code for every example and a props table read from its source.
VitePress site; the build is static HTML.

## Structure

| Path | Purpose |
|------|---------|
| `content/components/**` | Hand-written Overview and Foundations, plus page templates that render `.generated/` |
| `content/index.md` | Redirects the site root to the Component Library |
| `scripts/gen-components.mjs` | Reads the repository's components, stories, tokens, and icons into `.generated/` |
| `scripts/lib/` | The generator's parts: components, stories, tokens, icons, and page rendering, each with its tests |
| `scripts/dev.mjs` | `npm run dev`: runs the generator in watch mode, the preview harness, and VitePress together |
| `scripts/checks.mjs` | Build check: no internal terms or credentials reach the output |
| `.generated/` | The generator's output; gitignored, recreated by `npm run dev` and `npm run build` |
| `.vitepress/config.ts` | Site config; the component sidebar is generated |
| `.vitepress/theme/` | Theme, design tokens, and the Vue components the generated pages use |
| `public/` | Logos and the favicon; `public/components/embed/` is the preview harness's build output (with the fonts), also gitignored |

## Local

```bash
(cd .. && npm ci)   # the generator reads the components and their packages from the repository root
npm ci
npm run dev         # http://localhost:5173 with hot reload, including component previews
npm run build       # generate, build, and leak-check exactly what ships
npm run preview     # serve the built site
npm test            # generator, dev runner, check, and theme helper tests
```

## Deploy

CI deploys the site to GitHub Pages on every push to `main`, with Storybook built into its `storybook/` folder.
Pages serves a project site under `/<repo>/`, so CI sets two variables for the build:

| Variable | Effect |
|----------|--------|
| `DOCS_BASE` | The path the site is served under, such as `/echo-ui/`; defaults to `/` |
| `DOCS_STORYBOOK` | When set, the nav links to the Storybook deployed beside the site |

## The Component Library is generated

Every page under `/components/` except the Overview and Foundations is built from the repository's components on each build, so nothing here needs editing when a component changes.

- A component's summary and usage guidance come from the JSDoc comment on its export; each prop's description comes from the prop's JSDoc.
- Examples are the component's Storybook stories.
  A story's JSDoc becomes the paragraph above its example; tag a story `!docs` to keep it out of the docs.
- A menu, select, dialog, or other popover renders outside the frame the preview measures, so a story a reader can open one in needs `parameters: { docs: { story: { height: 264 } } }`, set to where the open popover ends plus 24 pixels.
- Keep a story that opens a popover on mount out of the docs with `!docs`: a menu closes again as soon as the preview loses focus.
  Show the closed trigger with a height instead, so the reader opens it.
- A preview takes no focus until the reader clicks or types in it, and an Overview card never does, so a story that moves focus on mount (a sheet, a dialog, an autofocused field) can stay in the docs.
- An Overview card previews the component's first docs-visible story, so put the example that best represents the component first.
  Every component needs one: the generator's test fails on a component without a card preview.
- Every component is tagged with the product page it belongs to (from its folder, through `content/components/areas.json`), or "Design system" for the shared `ui/` components.
- `@internal` on a component's JSDoc keeps it off the site.
  `"exclude": true` in `content/components/areas.json` does the same for a whole product area.
- Tag titles, slugs, intros, and the Overview's chip order live in `content/components/areas.json`.
  A tag's `slug` is its URL (`/components/?tag=audit-logs`) and prefixes a feature page whose name another component already has (`members-and-teams-menu`), so a title can change without breaking links; without a `slug`, the area's folder name is used.
- Previews run in iframes served by a harness at the repository root (`.storybook/embed/`), built into `public/components/embed/`.
- The leak check scans every generated page, and the generated data that ships only inside the theme's bundle (`.generated/index.json`, `tokens.json`, and `icons.json`), which holds the tag intros.
  It scans the preview harness's bundles for credentials only, because they are the components' own client code.
