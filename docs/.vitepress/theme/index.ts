import DefaultTheme from "vitepress/theme";
import "../../.generated/fonts.css";
import ComponentGrid from "./components/ComponentGrid.vue";
import ComponentTag from "./components/ComponentTag.vue";
import IconGrid from "./components/IconGrid.vue";
import PropsTable from "./components/PropsTable.vue";
import StoryCode from "./components/StoryCode.vue";
import StoryPreview from "./components/StoryPreview.vue";
import TokenSwatches from "./components/TokenSwatches.vue";
import TokenTable from "./components/TokenTable.vue";
import TypeScale from "./components/TypeScale.vue";
import "./custom.css";
import { useRevealActiveSidebarItem } from "./reveal-sidebar";

export default {
  extends: DefaultTheme,
  setup() {
    useRevealActiveSidebarItem();
  },
  enhanceApp(ctx) {
    // Component Library building blocks, used by the generated page Markdown.
    const components = { ComponentGrid, ComponentTag, IconGrid, PropsTable, StoryCode, StoryPreview, TokenSwatches, TokenTable, TypeScale };
    for (const [name, component] of Object.entries(components)) ctx.app.component(name, component);
  },
};
