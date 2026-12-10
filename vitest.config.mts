import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["{app,components,lib,scripts,seed}/**/*.test.{ts,tsx}"],
  },
});
