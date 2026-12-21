// Roda o gerador REAL do relatório (src/lib/report) com os dados do lead fictício do vídeo.
// Uso, a partir da raiz do repositório:
//   REPORT_OUT_DIR=video/out/report npx vitest run --config video/scripts/report/vitest.config.mts
import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../..");

export default defineConfig({
  root,
  resolve: {
    alias: {
      "@": resolve(root, "src"),
      "server-only": resolve(root, "test/server-only.mjs"),
    },
  },
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
    include: ["video/scripts/report/*.sample.ts"],
  },
});
