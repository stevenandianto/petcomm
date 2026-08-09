import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  // No @vitejs/plugin-react: it exists for Fast Refresh, which tests do not use, and
  // its ESM-only build fights vitest's config loader. esbuild handles the TSX.
  esbuild: {
    // tsconfig.json sets jsx: "preserve" for Next's own compiler, which leaves esbuild
    // defaulting to the classic runtime and every render failing with
    // "React is not defined". The automatic runtime injects the import itself.
    jsx: "automatic",
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    globals: true,
    // Tests live next to what they test.
    include: ["src/**/*.test.{ts,tsx}"],
  },
  resolve: {
    alias: {
      // Mirrors the "@/*" path in tsconfig.json.
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
