// Assistente de perguntas no build estático: abrir, perguntar, origem da resposta, "ver na tela", troca de rota
// com a conversa preservada, celular a 390 px e acessibilidade (axe, WCAG 2.2 AA, zero violações).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const painel = (page: Page) => page.getByRole("dialog", { name: "Assistente" });
const campo = (page: Page) => page.getByRole("textbox", { name: "Pergunte sobre os dados" });

async function perguntar(page: Page, texto: string) {
  const antes = await page.locator(".assist-resposta").count();
  await campo(page).fill(texto);
  await campo(page).press("Enter");
  await expect(page.locator(".assist-resposta")).toHaveCount(antes + 1);
  return page.locator(".assist-resposta").last();
}

async function semViolacoes(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(TAGS).include(".assist").analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual(
    [],
  );
}

test("abre pelo botão, sugere perguntas e fecha com Esc devolvendo o foco", async ({ page }) => {
  await page.goto("/acoes/");
  const botao = page.getByRole("button", { name: /Perguntar/ });
  await botao.click();
  await expect(painel(page)).toBeVisible();
  await expect(botao).toHaveAttribute("aria-expanded", "true");
  await expect(campo(page)).toBeFocused();
  await expect(page.getByRole("list", { name: "Perguntas sugeridas" }).getByRole("button")).not.toHaveCount(
    0,
  );
  await page.keyboard.press("Escape");
  await expect(painel(page)).toBeHidden();
  await expect(botao).toBeFocused();
});

test("Alt+P abre o painel e põe o foco no campo", async ({ page }) => {
  await page.goto("/");
  await page.locator("body").click({ position: { x: 5, y: 300 } });
  await page.keyboard.press("Alt+KeyP");
  await expect(campo(page)).toBeFocused();
});

test("responde com fonte, data e «ver na tela»; o painel segue aberto com a conversa", async ({ page }) => {
  await page.goto("/acoes/");
  await page.getByRole("button", { name: /Perguntar/ }).click();
  const r = await perguntar(page, "Quem escritura PETR4?");
  // A resposta abre com a frase; a ficha fica em "Ver detalhes", fechada.
  await expect(r.locator(".assist-frase")).toContainText(/PETROBRAS .* tem as ações escrituradas pel[oa] /);
  await expect(r.locator(".assist-fato-titulo")).toBeHidden();
  await r.getByText("Ver detalhes").click();
  await expect(r.locator(".assist-fato-titulo")).toContainText("PETROBRAS");
  await expect(r.locator(".assist-origem")).toContainText(/Fonte: B3 .* dados de \d{2}\/\d{2}\/\d{4}/);
  await semViolacoes(page);

  // A página de detalhe recarrega por inteiro: o painel reabre sozinho, com a conversa, e o foco não é roubado.
  await r.getByRole("link", { name: "Ver a companhia" }).click();
  await expect(page).toHaveURL(/\/acoes\/9512\/$/);
  await expect(painel(page)).toBeVisible();
  await expect(page.locator(".assist-pergunta").first()).toHaveText("Quem escritura PETR4?");
  await expect(campo(page)).not.toBeFocused();

  // Troca de aba pelo menu: a conversa continua.
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "BDRs" }).click();
  await expect(page).toHaveURL(/\/bdrs\/$/);
  await expect(page.locator(".assist-pergunta").first()).toHaveText("Quem escritura PETR4?");

  // Nova conversa limpa tudo.
  await page.getByRole("button", { name: "Nova conversa" }).click();
  await expect(page.locator(".assist-pergunta")).toHaveCount(0);
});

test("desambiguação: a opção escolhida vira resposta", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Perguntar/ }).click();
  const r = await perguntar(page, "Quantas companhias o Bradesco escritura?");
  await expect(r.getByRole("group", { name: "Qual destas instituições?" })).toBeVisible();
  await semViolacoes(page);
  await r.getByRole("button", { name: "Banco Bradesco" }).click();
  await expect(page.locator(".assist-resposta").last().locator(".assist-frase")).toContainText("companhias");
});

test("«não entendi» oferece a busca com o termo", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Perguntar/ }).click();
  const r = await perguntar(page, "quem escritura a Boticário");
  await r.getByRole("button", { name: "Buscar «boticario»" }).click();
  await expect(page.getByRole("combobox")).toHaveValue("boticario");
});

test("nome anterior (FCA): responde pela companhia de hoje e avisa", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Perguntar/ }).click();
  const r = await perguntar(page, "quem escritura a Eletrobras");
  await expect(r).toContainText("é um nome anterior (FCA da CVM). Hoje: AXIA ENERGIA.");
});

test("erro de carga: diz o que falhou e tenta de novo", async ({ page }) => {
  let falhar = true;
  await page.route("**/data/assistente.json", (r) => (falhar ? r.fulfill({ status: 500 }) : r.continue()));
  await page.goto("/");
  await page.getByRole("button", { name: /Perguntar/ }).click();
  const r = await perguntar(page, "Qual a depositária do AAPL34?");
  await expect(r).toContainText("Não foi possível carregar o índice do assistente.");
  falhar = false;
  await r.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.locator(".assist-resposta").last().locator(".assist-frase")).toContainText("AAPL34");
});

test("na página da companhia, «esta empresa» é ela; copiar e estrela na resposta", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/acoes/4170/");
  await page.getByRole("button", { name: /Perguntar/ }).click();
  await expect(
    painel(page).getByRole("button", { name: "Quem é o escriturador desta empresa?" }),
  ).toBeVisible();
  const r = await perguntar(page, "quem escritura esta empresa?");
  await expect(r.locator(".assist-frase")).toContainText("VALE");

  await r.getByRole("button", { name: "Copiar" }).click();
  await expect(r.getByRole("button", { name: "Copiado" })).toBeVisible();
  const copiado = await page.evaluate(() => navigator.clipboard.readText());
  expect(copiado).toContain("VALE");
  expect(copiado).toMatch(/Fonte: .*\d{2}\/\d{2}\/\d{4}/);

  const estrela = r.getByRole("button", { name: /Acompanhar VALE/ });
  await estrela.click();
  await expect(r.getByRole("button", { name: /Na sua lista/ })).toHaveAttribute("aria-pressed", "true");
  await semViolacoes(page);
});

test("com «Ver como em» num mês passado, a posição perguntada é a desse mês", async ({ page }) => {
  await page.goto("/acoes/?em=2026-10");
  await page.getByRole("button", { name: /Perguntar/ }).click();
  const r = await perguntar(page, "Ranking de escrituradores");
  await expect(r.locator(".assist-aviso").first()).toHaveText(
    "Posição de out/26, o mês aberto em «Ver como em».",
  );
  await expect(r.getByRole("link", { name: "Ver Ações em out/26" })).toBeVisible();
});

test("Shift+Enter quebra a linha e Enter envia", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Perguntar/ }).click();
  await campo(page).fill("Quem escritura");
  await campo(page).press("Shift+Enter");
  await campo(page).pressSequentially("PETR4?");
  await expect(campo(page)).toHaveValue("Quem escritura\nPETR4?");
  await expect(page.locator(".assist-resposta")).toHaveCount(0);
  await campo(page).press("Enter");
  await expect(page.locator(".assist-resposta .assist-frase")).toContainText("PETROBRAS");
});

test.describe("1024 px", () => {
  test.use({ viewport: { width: 1024, height: 768 } });

  test("sobre a página, não modal, sem violações", async ({ page }) => {
    await page.goto("/acoes/");
    await page.getByRole("button", { name: /Perguntar/ }).click();
    await expect(painel(page)).toHaveAttribute("aria-modal", "false");
    await perguntar(page, "Quantas companhias o Bradesco escritura?");
    await expect(page.locator(".assist-opcao").first()).toContainText(/\d+ companhias?/);
    await semViolacoes(page);
  });
});

test.describe("celular, 390 px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("sheet de tela cheia, modal, com o foco preso dentro", async ({ page }) => {
    await page.goto("/acoes/");
    await page.getByRole("button", { name: /Perguntar/ }).click();
    const p = painel(page);
    await expect(p).toHaveAttribute("aria-modal", "true");
    expect((await p.boundingBox())?.width).toBeCloseTo(390, 0);
    await perguntar(page, "Qual a depositária do AAPL34?");
    await semViolacoes(page);
    // Do último elemento (Enviar, desabilitado com o campo vazio: o último focável é o campo) volta ao primeiro.
    await campo(page).focus();
    await page.keyboard.press("Tab");
    await expect(p.getByRole("button", { name: "Nova conversa" })).toBeFocused();
    // A página atrás não rola horizontalmente.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

test.describe("1440 px", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("o painel empurra a página em vez de cobri-la", async ({ page }) => {
    await page.goto("/acoes/");
    await page.getByRole("button", { name: /Perguntar/ }).click();
    await expect(painel(page)).toHaveAttribute("aria-modal", "false");
    const conteudo = await page.locator("main").boundingBox();
    const lateral = await painel(page).boundingBox();
    expect(conteudo!.x + conteudo!.width).toBeLessThanOrEqual(lateral!.x + 1);
  });
});
