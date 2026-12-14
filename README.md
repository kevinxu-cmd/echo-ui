# Echo UI

Echo UI is an open-source design system and component library: the design tokens, the shared components, the product components built from them, a Storybook workbench, and a generated Component Library site.
Every component comes from a production AI-agent app, so each one is the component that app renders, not a mock-up.
In the components' copy, that app is called Echo.

Browse it live: the [Component Library](https://kevinxu-cmd.github.io/echo-ui/components/) and [Storybook](https://kevinxu-cmd.github.io/echo-ui/storybook/).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/component-library-dark.png">
  <img alt="The Component Library filtered to its design-system components, each card showing a live preview: avatar, avatar group, badge, button, button group, callout, card, and card watermark" src=".github/assets/component-library-light.png">
</picture>

## What's inside

| Path | Purpose |
|------|---------|
| `app/app.css` | Design tokens (color, type, spacing, radius, elevation, motion) and font faces, in light and dark themes |
| `app/components/ui/` | Design-system components in atomic tiers: `atoms/`, `molecules/`, and `organisms/` |
| `app/components/*/` | Product components (chat, agents, workflows, runs, datarooms, audit logs, and more) |
| `app/lib/`, `app/utils/`, `app/hooks/` | The helpers those components import |
| `.storybook/` | Storybook config, plus the preview harness (`embed/`) the Component Library frames |
| `docs/` | The Component Library site, generated from the components and their stories (see [`docs/README.md`](docs/README.md)) |
| `eslint-rules/` | House lint rules that keep color, type size, and letter spacing on tokens |
| `public/` | Self-hosted fonts and the English and Traditional Chinese copy the components render |

## Get started

Use Node 22 (see `.nvmrc`).

```bash
npm ci
npm run storybook         # http://localhost:6006
npm test                  # component tests (Vitest)
npm run typecheck
npm run lint
npm run build-storybook   # static Storybook in storybook-static/
```

The Component Library site has its own packages:

```bash
cd docs
npm ci
npm run dev               # http://localhost:5173, with live previews
npm run build             # generate, build, and leak-check the site
npm test
```

## Working with stories

- Import from the repository with the `~/` alias, which maps to `app/`.
- Story titles sort under Foundations, Atoms, Molecules, Organisms, Templates, and Features.
- Every story renders inside one memory router and the i18n provider; a story that mounts its own router sets `parameters: { router: false }`.
- The toolbar switches the theme (light or dark) and the locale (English or Traditional Chinese).
- The Component Library reads each component's JSDoc and stories, so documenting a component means writing its JSDoc and a story; `docs/README.md` covers the details.

## Type-only stand-ins

A few components read types from that app's server code.
`app/root.ts`, `app/routes/`, and the `app/lib/*.server.ts` modules here are type-only stand-ins that declare just those types; nothing imports a value from them.

## Fonts

The heading font, Neue Regrade, is commercially licensed, so it is not in this repository.
Headings fall back to Plus Jakarta Sans, and the browser logs a 404 for `fonts/neue-regrade-variable.ttf`.
If you hold a license, put the file at `public/fonts/neue-regrade-variable.ttf`; it is gitignored.
The other fonts are open source; `public/fonts/README.md` lists each one with its license.

## Fixtures

People, companies, email addresses, and shipments in stories and tests are fictional.

## License

Echo UI is released under the [MIT License](LICENSE).
The fonts in `public/fonts/` keep their own licenses: the SIL Open Font License 1.1, and Apache 2.0 for Roboto Mono.
`public/fonts/README.md` lists each font with its license.
