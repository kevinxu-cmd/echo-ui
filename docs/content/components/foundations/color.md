---
outline: [2, 2]
---

# Color

Echo UI's colors are CSS custom properties, defined once and read everywhere with `var()`.
Switching between light and dark mode swaps the values behind the same names, so components never check the theme themselves.

Use the semantic tokens, such as `--bg-primary` or `--text-secondary`, instead of raw color values.
A semantic token keeps its meaning in both themes, while a raw value is only right in one of them.

Each swatch follows this site's theme toggle and lists both of its values.

<TokenSwatches />
