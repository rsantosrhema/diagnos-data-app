// Captura as telas reais do Diagnos para o vídeo, a partir do app rodando LOCALMENTE.
//
// Pré-requisitos: Supabase local em Docker e `npm run dev` na raiz (por padrão em
// http://localhost:3100, com NEXT_PUBLIC_APP_URL apontando para a mesma porta).
// Nunca aponte APP_URL para produção.
//
// O lead é fictício e criado pela própria landing. As respostas deixam o índice na
// faixa intermediária (Estruturado) com "Qualidade de Dados" claramente mais baixa.
// O link do portal (/r/[token]) é gravado direto no banco local, sem passar pelo /admin.
import { chromium } from "playwright";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const APP_URL = process.env.APP_URL ?? "http://localhost:3100";
const DB_CONTAINER = process.env.DB_CONTAINER ?? "supabase_db_diagnos-data-app";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "screens");

if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(APP_URL)) {
  throw new Error(`APP_URL precisa ser local, recebido: ${APP_URL}`);
}

const LEAD = {
  name: "Ana Souza",
  company: "Empresa Exemplo Ltda",
  email: process.env.LEAD_EMAIL ?? "ana.souza@exemplo.com",
  phone: "(11) 90000-0000",
  state: "São Paulo",
  city: "São Paulo",
  role: "Diretoria ou gerência de TI/Dados",
};

const PROFILE = {
  perfil_01: "Varejo",
  perfil_02: "201 a 1.000",
  perfil_03: "R$ 50 a 250 milhões",
};
const BUSINESS =
  "Rede de lojas de exemplo que vende utilidades domésticas para famílias, com loja física e venda online.";
const SITE = "www.exemplo.com.br";
// CNPJ fictício com dígitos verificadores válidos (exemplo clássico de documentação)
const CNPJ = "11222333000181";

// d01..d10 → nível. Índice = 2,82 (Estruturado); Qualidade de Dados (d04) = 1 é o ponto mais frágil.
const LEVELS = [3, 3, 4, 1, 3, 3, 3, 3, 2, 3];
const COMMERCIAL = "Entre R$ 250 mil e R$ 1 milhão";

mkdirSync(OUT, { recursive: true });

if (!/@exemplo\.com$/.test(LEAD.email)) throw new Error("o lead do vídeo precisa ser fictício (@exemplo.com)");
// Recomeça do zero: remove só o lead fictício de execuções anteriores (cascata no banco local)

function psql(sql) {
  return execFileSync(
    "docker",
    ["exec", DB_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-At", "-c", sql],
    { encoding: "utf8" },
  ).trim();
}

const settle = (page, ms = 900) => page.waitForTimeout(ms);

// manifest.json: para cada captura, o tamanho do viewport e as caixas (em px CSS, relativas
// ao viewport capturado) dos elementos que a narração cita. As cenas aproximam e destacam
// a partir desses dados, sem coordenadas mágicas.
const manifest = {};

async function boxOf(page, target) {
  const loc = typeof target === "string" ? page.locator(target).first() : target.first();
  const box = await loc.boundingBox();
  if (!box) throw new Error(`elemento sem caixa: ${target}`);
  return { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height) };
}

async function shot(page, name, { boxes = {}, ...opts } = {}) {
  const path = join(OUT, `${name}.png`);
  const entry = { file: `screens/${name}.png`, viewport: page.viewportSize(), boxes: {} };
  for (const [key, target] of Object.entries(boxes)) entry.boxes[key] = await boxOf(page, target);
  await page.screenshot({ path, ...opts });
  manifest[name] = entry;
  console.log("captured", path);
}

// Rola até o elemento ficar logo abaixo da barra fixa do topo
async function scrollToEl(page, target, offset = 150) {
  const loc = typeof target === "string" ? page.locator(target).first() : target.first();
  await loc.evaluate((el, off) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - off), offset);
  await settle(page, 700);
}

async function pickCombobox(page, id, text) {
  const input = page.locator(`#${id}`);
  await input.waitFor();
  await page.waitForFunction((sel) => !document.querySelector(sel)?.disabled, `#${id}`, { timeout: 20000 });
  await input.click();
  await input.fill(text);
  await page.locator('[role="option"]', { hasText: text }).first().click();
}

psql(`delete from public.leads where email = '${LEAD.email}'`);

const browser = await chromium.launch();

// ── Desktop: landing para o mockup de notebook ─────────────────────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(APP_URL, { waitUntil: "networkidle" });
  await settle(page, 3500);
  await shot(page, "landing-desktop", {
    boxes: {
      cta: page.getByRole("link", { name: /Fazer diagnóstico/ }).or(page.getByRole("button", { name: /Fazer diagnóstico/ })),
      brand: "header a[href='/']",
      tenMinutes: page.getByText("Menos de 10 minutos"),
      dimensions: page.getByText("10 dimensões DAMA-DMBOK"),
      form: page.getByText("Comece seu diagnóstico"),
    },
  });
  await ctx.close();
}

// ── Celular: landing, cadastro e questionário ──────────────────────────────
const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
});
const page = await mobile.newPage();
await page.goto(APP_URL, { waitUntil: "networkidle" });
await settle(page, 3500);
await shot(page, "landing-mobile-hero", {
  boxes: {
    brand: "header a[href='/']",
    title: "h1",
    tenMinutes: page.getByText("Menos de 10 minutos"),
    dimensions: page.getByText("10 dimensões DAMA-DMBOK"),
  },
});
await scrollToEl(page, page.getByText("Comece seu diagnóstico"), 140);
await shot(page, "landing-mobile-form", {
  boxes: { form: page.getByText("Comece seu diagnóstico"), name: "#name" },
});
// Botão no terço de cima, com o "Sem custo para começar" logo abaixo
await page.locator("form button[type=submit]").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 230));
await settle(page, 700);
await shot(page, "landing-mobile-cta", {
  boxes: { cta: "form button[type=submit]", noCost: page.getByText("Sem custo para começar") },
});
await page.evaluate(() => window.scrollTo(0, 0));

await page.fill("#name", LEAD.name);
await page.fill("#company", LEAD.company);
await pickCombobox(page, "state", LEAD.state);
try {
  await pickCombobox(page, "city", LEAD.city);
} catch {
  await page.fill("#city", LEAD.city);
}
await page.selectOption("#role", LEAD.role);
await page.fill("#email", LEAD.email);
await page.fill("#phone", LEAD.phone);
await page.locator("form button[type=submit]").scrollIntoViewIfNeeded();
await settle(page, 600);
await shot(page, "landing-mobile-form-filled", { boxes: { cta: "form button[type=submit]" } });

await Promise.all([page.waitForURL("**/diagnostico", { timeout: 30000 }), page.locator("form button[type=submit]").click()]);
await settle(page, 1500);

for (const [id, value] of Object.entries(PROFILE)) await page.selectOption(`#${id}`, value);
await page.fill("#businessDescription", BUSINESS);
await page.fill("#companySite", SITE);
await page.fill("#cnpj", CNPJ);
await page.locator("#cnpj").blur();
await page.evaluate(() => window.scrollTo(0, 0));
await settle(page, 400);
await shot(page, "diagnostico-mobile-info");

const next = () => page.getByRole("button", { name: /Próxima/ }).click();
await next();

for (let i = 0; i < LEVELS.length; i++) {
  await settle(page, 700);
  const questionBoxes = () => ({
    question: "h1, h2",
    options: page.locator(".rd-option").nth(0),
    optionsLast: page.locator(".rd-option").nth(4),
  });
  if (i === 3) await shot(page, "diagnostico-mobile-qualidade", { boxes: questionBoxes() });
  await page.locator(".rd-option").nth(LEVELS[i] - 1).click();
  await settle(page, 350);
  if (i === 3) await shot(page, "diagnostico-mobile-qualidade-selected", { boxes: questionBoxes() });
  await next();
}

await settle(page, 500);
await page.locator(".rd-option", { hasText: COMMERCIAL }).click();
await next();
await settle(page, 500);
await page.locator('input[type="checkbox"]').check();
await page.getByRole("button", { name: /Enviar diagnóstico/ }).click();
await page.getByText("Concluído").first().waitFor({ timeout: 30000 });
await settle(page, 1200);
await shot(page, "diagnostico-mobile-done");

const leadId = psql(`select id from public.leads where email = '${LEAD.email}' order by created_at desc limit 1`);
if (!leadId) throw new Error("lead fictício não encontrado no banco local");

// ── Portal /r/[token] ──────────────────────────────────────────────────────
const token = randomBytes(32).toString("base64url");
const hash = createHash("sha256").update(token).digest("hex");
psql(
  `insert into public.share_tokens (lead_id, token_hash, expires_at) values ('${leadId}', '${hash}', now() + interval '90 days')`,
);
const portalUrl = `${APP_URL}/r/${token}`;

await page.goto(portalUrl, { waitUntil: "networkidle" });
await settle(page, 3000);
await shot(page, "portal-mobile-top", {
  boxes: { company: "h1", weakest: page.getByText("Maior lacuna").locator("..") },
});
await scrollToEl(page, page.getByText("Índice de Maturidade Rhema"), 130);
await shot(page, "portal-mobile-index", {
  boxes: { index: page.getByText("Índice de Maturidade Rhema").locator(".."), band: page.getByText("Estruturado").first() },
});
await scrollToEl(page, page.getByText("Nível por dimensão"), 150);
await shot(page, "portal-mobile-bars", {
  boxes: { chart: '[data-testid="maturity-chart"]', risk: ".is-risk", heading: page.getByText("Nível por dimensão") },
});
await mobile.close();

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const desk = await ctx.newPage();
  await desk.goto(portalUrl, { waitUntil: "networkidle" });
  await settle(desk, 3000);
  await shot(desk, "portal-desktop-top", {
    boxes: { company: "h1", weakest: desk.getByText("Maior lacuna").locator(".."), band: desk.getByText("Estruturado").first() },
  });
  await ctx.close();
}

await browser.close();
writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(JSON.stringify({ leadId, portal: "/r/<token>" }));
