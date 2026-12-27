import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

const alias = { "@": resolve(import.meta.dirname, "src") };

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: { name: "unit", include: ["tests/unit/**/*.test.ts"], environment: "node" },
      },
      {
        resolve: { alias },
        test: {
          name: "db",
          include: ["tests/db/**/*.test.ts"],
          environment: "node",
          hookTimeout: 60_000,
        },
      },
      {
        // Calls the real AI provider: needs a key and costs credits, so it runs only on request.
        resolve: { alias },
        test: {
          name: "eval",
          include: process.env.RUN_AI_EVAL ? ["tests/eval/**/*.test.ts"] : [],
          environment: "node",
          testTimeout: 90_000,
          maxConcurrency: 3,
        },
      },
    ],
  },
});
