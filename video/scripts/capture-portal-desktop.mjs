// Captura o relatório público (/r/[token]) do lead fictício em desktop, para a demo no MacBook.
// Pré-requisitos: análise fictícia (python3 scripts/seed-market-demo.py), app local (`NEXT_PUBLIC_APP_URL=http://localhost:3100 npx next dev -p 3100` na raiz),
// Supabase local e um token válido do lead fictício (o capture-screens.mjs cria um; ou passe PORTAL_TOKEN).
// Saída: public/screens/portal-desk-full.png (página inteira, 1440 px CSS a 2x) e a entrada
// "portal-desk-full" no manifest.json, com as caixas (px CSS, relativas ao topo da página) dos elementos citados.
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const APP_URL = process.env.APP_URL ?? "http://localhost:3100";
const TOKEN = process.env.PORTAL_TOKEN;
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(APP_URL)) throw new Error(`APP_URL precisa ser local: ${APP_URL}`);
if (!TOKEN) throw new Error("defina PORTAL_TOKEN (token do portal do lead fictício, banco local)");
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "screens");

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage();
await page.goto(`${APP_URL}/r/${TOKEN}`, { waitUntil: "networkidle", timeout: 120000 });
await page.waitForTimeout(3500);
const company = await page.locator("h1").first().textContent();
if (!/Exemplo/.test(company ?? "")) throw new Error(`o portal não é do lead fictício: ${company}`);
// a página vai até a seção de concorrentes e insights (análise de mercado fictícia: scripts/seed-market-demo.py) e para antes
// da "Nota metodológica"
const cut = await page.locator('section[aria-label="Nota metodológica"]').first().evaluate((e) => e.getBoundingClientRect().top + scrollY - 40);
const box = async (loc) => {
  const b = await loc.first().evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, w: r.width, h: r.height }; });
  return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.round(v)]));
};
const boxes = {
  header: await box(page.locator("header")),
  company: await box(page.locator("h1")),
  kpis: await box(page.getByText("Maior lacuna").locator("../..")),
  weakest: await box(page.getByText("Maior lacuna").locator("..")),
  indexCard: await box(page.getByText("Índice de Maturidade Rhema").locator("xpath=ancestor::section[1]")),
  band: await box(page.getByRole("heading", { name: "Estruturado" })),
  score: await box(page.getByText("2,8 de 5")),
  plan: await box(page.getByRole("heading", { name: "Como subir de estágio" }).locator("..")),
  radar: await box(page.getByRole("heading", { name: "Radar de maturidade" }).locator("xpath=ancestor::*[self::section or self::div][2]")),
  bars: await box(page.locator('[data-testid="maturity-chart"]')),
  risk: await box(page.locator(".is-risk")),
  answers: await box(page.getByRole("heading", { name: "Respostas do diagnóstico" }).locator("xpath=ancestor::section[1]")),
  competitors: await box(page.locator('section[aria-label="Concorrentes"]')),
  diretos: await box(page.locator('section[aria-label="Concorrentes diretos"]')),
  referencias: await box(page.locator('section[aria-label="Referências de mercado"]')),
  insights: await box(page.locator('section[aria-label="Insights"]')),
};
const height = Math.round(cut);
await page.screenshot({ path: join(OUT, "portal-desk-full.png"), fullPage: true, clip: { x: 0, y: 0, width: 1440, height } });
const manifestFile = join(OUT, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
manifest["portal-desk-full"] = { file: "screens/portal-desk-full.png", viewport: { width: 1440, height: 900 }, page: { width: 1440, height }, boxes };
writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
console.log(JSON.stringify(manifest["portal-desk-full"], null, 1));
await browser.close();
