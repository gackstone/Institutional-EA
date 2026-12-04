import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { fileURLToPath } from "node:url";

const configDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  // Resolve Vite's env files next to this app, even when Vercel invokes the
  // workspace build from the monorepo root.
  envDir: configDir,
  plugins: [react()],
  resolve: {
    alias: {
      "@institutional-ea/cloud-contract": path.resolve(
        configDir,
        "../../packages/cloud-contract/src/index.ts"
      ),
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
