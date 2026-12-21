// Carrega src/timeline.ts (TypeScript) nos scripts Node, compilando com o esbuild do Remotion.
// Assim os scripts de revisão, SRT e sincronia usam exatamente os mesmos tempos das cenas.
import { build } from "esbuild";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export async function loadModule(entry) {
  // Dentro do projeto, para resolver os pacotes de node_modules
  const cache = join(ROOT, "node_modules/.cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(join(cache, "diagnos-ts-"));
  const outfile = join(dir, "mod.mjs");
  await build({
    entryPoints: [join(ROOT, entry)],
    bundle: true,
    format: "esm",
    platform: "node",
    outfile,
    external: ["remotion", "react", "react-dom"],
    logLevel: "silent",
  });
  try {
    return await import(pathToFileURL(outfile).href);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function loadTimeline(variant) {
  const mod = await loadModule("src/timeline.ts");
  return mod.makeTimeline(variant);
}
