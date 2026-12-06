import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: { include: ["tests/**/*.test.ts"], testTimeout: 60000, hookTimeout: 120000, fileParallelism: false, env: { PGLITE_DIR: "memory://", UPLOAD_DIR: ".data/test-uploads", NODE_ENV: "test", AI_DISABLED: "1" } },
});
