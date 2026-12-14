// One page per component, design system and product alike.
// scripts/gen-components.mjs reads the app's source and renders each page's
// Markdown; this only hands it over.
import { readFileSync } from "node:fs";

// The import registers the file with VitePress, which re-runs paths() when the
// generator rewrites it. VitePress keeps this module cached for the whole dev
// session, though, and the imported copy with it, so paths() reads the file
// itself; otherwise a regenerated page would reload with its old content.
import tracked from "../../.generated/components.json" with { type: "json" };

const file = new URL("../../.generated/components.json", import.meta.url);

export default {
  paths() {
    const data = JSON.parse(readFileSync(file, "utf8"));
    return data.components.map((page) => ({
      params: { component: page.slug, title: page.title, page: page.params },
      content: page.markdown,
    }));
  },
};
