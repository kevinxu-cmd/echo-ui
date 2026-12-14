# Self-hosted fonts

Every font ships from this directory; nothing loads from Google Fonts or other CDNs.
`@font-face` declarations live at the top of `app/app.css`.

| File | Family | Used by | Source | License |
| --- | --- | --- | --- | --- |
| `neue-regrade-variable.ttf` | Neue Regrade | Headings (`--font-heading`) | Displaay Type Foundry | Commercial, so not in this repository; add a licensed copy here to use it |
| `plus-jakarta-sans-semibold.woff2` | Plus Jakarta Sans | Heading fallback (`--font-heading`) | Google Fonts | OFL 1.1 |
| `dm-sans-variable.woff2` | DM Sans | Body, the English default (`--font-body`) | Google Fonts (variable, wght 100-1000) | OFL 1.1 |
| `geist-variable.woff2` | Geist | Body, English opt-in via Settings > Appearance (`:root[data-font="geist"]`) | `geist` npm package v1.7.2 (Vercel) | OFL 1.1 |
| `NotoSansTC-Variable.woff2` | Noto Sans TC | Body, the zh-TW default (`:root[lang="zh-TW"]`), and the CJK fallback of the zh-TW heading stack | Google Fonts (variable, wght 100-900) | OFL 1.1 |
| `LXGWWenKai-Regular.woff2` | LXGW WenKai | Body regular text (weights 400-450), zh-TW opt-in (`:root[lang="zh-TW"][data-font="lxgw-wenkai"]`) | lxgw/LxgwWenKai | OFL 1.1 |
| `LXGWWenKai-Medium.woff2` | LXGW WenKai | Medium, semibold and bold text (weights 500-700) under the same opt-in | lxgw/LxgwWenKai | OFL 1.1 |
| `roboto-mono-regular.woff2` | Roboto Mono | Mono (`--font-mono`) | Google Fonts | Apache 2.0 |

## Body font choice

The body font is user-selectable, and each locale offers its own set: DM Sans or Geist for English, Noto Sans TC or LXGW WenKai for zh-TW.
`app/utils/font.ts` maps each choice to its file, and `app/utils/font.test.ts` checks every entry against the `@font-face` rules in `app/app.css`, so a renamed file or a weight range that stops covering 450 fails the suite.

## Weights

The Echo weight tokens are 450 regular, 500 medium and 550 semibold/bold.
A variable body font renders them as true instances, so any new body option should ship a `wght` axis covering at least 450-550.
A body font with static files (LXGW WenKai) must declare its regular file with a weight range that reaches 450, or CSS font matching resolves 450 upward to the medium file.

## Formats

Web-served files are woff2; only Neue Regrade is still TrueType, because its commercial license has not been checked for format conversion.
A woff2 is made from a TrueType source with `uvx --with brotli --from fonttools fonttools ttLib.woff2 compress -o <name>.woff2 <name>.ttf`.
