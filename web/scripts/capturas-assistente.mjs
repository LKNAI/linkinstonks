// Capturas do assistente de perguntas sobre o build estático (web/out), em 1440, 1024 e 390 px.
// Uso: pnpm build && node scripts/capturas-assistente.mjs antes|depois [pasta-de-saida]
//   antes:  a página de Ações sem o painel (referência para comparar o cabeçalho);
//   depois: o painel nos estados vazio, carregando, resposta, desambiguação, "não entendi" e erro de carga.
import { chromium } from "@playwright/test";
import { createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..", "out");
const modo = process.argv[2] ?? "depois";
const saida = process.argv[3] ?? join(aqui, "..", "..", "docs", "capturas", "assistente");
mkdirSync(saida, { recursive: true });

const tipos = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
  ".svg": "image/svg+xml",
};
const servidor = createServer((req, res) => {
  const url = new URL(req.url, "http://x").pathname;
  let arq = normalize(join(raiz, decodeURIComponent(url)));
  if (existsSync(arq) && statSync(arq).isDirectory()) arq = join(arq, "index.html");
  if (!existsSync(arq)) arq = join(raiz, "404.html");
  res.writeHead(arq.endsWith("404.html") ? 404 : 200, {
    "content-type": tipos[extname(arq)] ?? "application/octet-stream",
  });
  createReadStream(arq).pipe(res);
}).listen(0);
const base = `http://127.0.0.1:${servidor.address().port}`;

const telas = [
  ["1440", { width: 1440, height: 900 }],
  ["1024", { width: 1024, height: 768 }],
  ["390", { width: 390, height: 844 }],
];

/** [nome, pergunta, preparar a página antes de perguntar, rota (padrão /acoes/)] */
const ESTADOS = [
  ["vazio", null, null],
  // Carregando e erro: o assistente.json só é baixado quando a consulta pede (acoes.json já veio com a página).
  [
    "carregando",
    "Qual a depositária do AAPL34?",
    (p) => p.route("**/data/assistente.json", () => new Promise(() => {})), // nunca responde
  ],
  ["resposta", "Quem escritura PETR4?", null],
  ["desambiguacao", "Quantas companhias o Bradesco escritura?", null],
  ["contexto", "quem escritura esta empresa?", null, "/acoes/4170/"],
  ["mes-passado", "Ranking de escrituradores", null, "/acoes/?em=2026-10"],
  ["nao-entendi", "quem escritura a Eletrobras", null],
  [
    "erro",
    "Qual a depositária do AAPL34?",
    (p) => p.route("**/data/assistente.json", (r) => r.fulfill({ status: 500 })),
  ],
];

const navegador = await chromium.launch();
let erros = 0;
for (const [tela, viewport] of telas) {
  if (modo === "antes") {
    const ctx = await navegador.newContext({ viewport, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    await p.goto(`${base}/acoes/`, { waitUntil: "networkidle" });
    await p.screenshot({ path: join(saida, `antes-acoes-${tela}.png`) });
    await ctx.close();
    continue;
  }
  for (const [nome, pergunta, preparar, rota = "/acoes/"] of ESTADOS) {
    const ctx = await navegador.newContext({ viewport, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => {
      erros++;
      console.error(`${tela} ${nome}: ${e.message}`);
    });
    await p.goto(`${base}${rota}`, { waitUntil: "networkidle" });
    await p.getByRole("button", { name: /Perguntar/ }).click();
    const campo = p.getByRole("textbox", { name: "Pergunte sobre os dados" });
    await campo.waitFor();
    if (preparar) await preparar(p);
    if (pergunta) {
      await campo.fill(pergunta);
      await campo.press("Enter");
      if (nome === "carregando") await p.locator(".assist-carregando").waitFor();
      else await p.locator(".assist-resposta").last().waitFor();
    }
    await p.waitForTimeout(300);
    await p.screenshot({ path: join(saida, `${nome}-${tela}.png`) });
    await ctx.close();
  }
}
await navegador.close();
servidor.close();
console.log(`capturas (${modo}) em ${saida}`);
if (erros) process.exit(1);
