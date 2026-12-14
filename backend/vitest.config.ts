import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["tests/setup.ts"],
    include: ["tests/**/*.test.ts"],
    // One shared test database - keep files sequential.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 20_000
  }
});
