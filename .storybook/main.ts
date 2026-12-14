import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
  stories: ["../app/components/**/*.stories.@(ts|tsx)"],
  addons: ["@storybook/addon-a11y"],
  framework: {
    name: "@storybook/react-vite",
    options: {
      // See .storybook/vite.config.ts for why we override the discovered config.
      builder: { viteConfigPath: ".storybook/vite.config.ts" },
    },
  },
  async viteFinal(viteConfig) {
    const { default: tsconfigPaths } = await import("vite-tsconfig-paths");
    const { default: tailwindcss } = await import("@tailwindcss/vite");
    viteConfig.plugins = [...(viteConfig.plugins ?? []), tsconfigPaths(), tailwindcss()];
    return viteConfig;
  },
};

export default config;
