import tsconfigPaths from "vite-tsconfig-paths";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./test/setup.ts"],
    // docs/ runs its own tests with node:test (`npm test` there).
    exclude: [...configDefaults.exclude, "docs/**"],
    // Has to sit above the 15s `asyncUtilTimeout` set in the setup file, or a
    // slow `findBy*` is killed by the test timeout before its own wait is up
    // and the failure points at the wrong thing. See the note there.
    testTimeout: 30000,
  },
});
