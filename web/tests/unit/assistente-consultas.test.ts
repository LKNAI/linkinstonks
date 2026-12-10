// Cada consulta do assistente, executada sobre os arquivos publicados (data/public e data/snapshots_site). Os
// valores esperados saem dos mesmos arquivos, para o teste não quebrar a cada atualização diária do ETL.
import { describe, expect, it } from "vitest";
import { CATALOGO, executar } from "@/lib/assistente/consultas";
import { linhasBdr } from "@/lib/assistente/consultas/depositaria-bdr";
import { executarPedido } from "@/lib/assistente/conversa";
import { paraTexto } from "@/lib/assistente/resposta";
import { IDS_CONSULTA, type Bloco, type Pedido, type Resposta } from "@/lib/assistente/tipos";
import { comRegistro, dadosDoDisco, falhandoEm } from "../assistente-dados";

const HOJE = "2026-12-10";
const ctx = { hoje: HOJE };

const rodar = async (pedido: Pedido) => {
  const { dados, lidos } = comRegistro();
  const r = await executar(pedido, dados, ctx);
  return { r, lidos };
};

const fato = (r: Resposta) => r.blocos.find((b): b is Extract<Bloco, { tipo: "fato" }> => b.tipo === "fato");
const pares = (r: Resposta) =>
  Object.fromEntries(
    r.blocos.flatMap((b) => (b.tipo === "pares" ? b.itens.map((p) => [p.chave, p.valor] as const) : [])),
  );

/** "pregoes/acoes/*.json" casa com "pregoes/acoes/2026-11.json". */
const casa = (padrao: string, caminho: string) =>
  new RegExp(`^${padrao.replace(/[.]/g, "\\.").replace(/\*/g, "[^/]+")}$`).test(caminho);

/** Um pedido de cada consulta (ao menos), com o que todos devem cumprir. */
const AMOSTRA: Pedido[] = [
  { id: "escriturador_companhia", params: { cvm: "9512" } },
  { id: "depositaria_bdr", params: { ticker: "AAPL34" } },
  { id: "historico_escrituradores", params: { cvm: "9512" } },
  { id: "ranking_instituicoes", params: { papel: "escriturador" } },
  { id: "ranking_instituicoes", params: { papel: "depositaria", instituicao: "Banco B3" } },
  { id: "lista_instituicao", params: { papel: "escriturador", instituicao: "BTG Pactual", segmento: "NM" } },
  {
    id: "lista_instituicao",
    params: { papel: "depositaria", instituicao: "Banco Bradesco", tipoBdr: "SPO" },
  },
  { id: "trocas_recentes", params: {} },
  { id: "trocas_recentes", params: { papel: "escriturador", ano: "2025" } },
  { id: "liquidez_companhia", params: { cvm: "4170", janela: "12m" } },
  { id: "negociacao_bdr", params: { ticker: "AAPL34" } },
  {
    id: "fatos_do_dia",
    params: { categoria: "acoes", tickers: ["PETR3", "PETR4"], cvm: "9512", nome: "PETROBRAS" },
  },
  {
    id: "fatos_do_dia",
    params: { categoria: "bdrs", tickers: ["AAPL34"], criterio: "maior_volume", mes: "2026-11" },
  },
  { id: "relatorio_mensal", params: { mes: "2026-11" } },
  { id: "posicao_mes_passado", params: { mes: "2025-03", papel: "escriturador", cvm: "9512" } },
  { id: "posicao_mes_passado", params: { mes: "2024-06", papel: "escriturador" } },
  { id: "posicao_mes_passado", params: { mes: "2025-01", papel: "depositaria", instituicao: "Banco B3" } },
  { id: "contagens", params: { dataset: "acoes", segmento: "NM" } },
  { id: "contagens", params: { dataset: "bdrs", tipoBdr: "DRE" } },
  { id: "atualizacao_fontes", params: {} },
  { id: "glossario", params: { termo: "escriturador" } },
  { id: "ficha_companhia", params: { cvm: "4170", campo: "cnpj" } },
  { id: "fora_do_escopo", params: { motivo: "tempo_real", cvm: "9512", nome: "PETROBRAS", ticker: "PETR4" } },
];

describe("contrato das consultas", () => {
  it("toda consulta do catálogo tem id, descrição e ao menos um pedido na amostra", () => {
    for (const id of IDS_CONSULTA) {
      expect(CATALOGO[id].id).toBe(id);
      expect(CATALOGO[id].descricao.length, id).toBeGreaterThan(20);
      expect(
        AMOSTRA.some((p) => p.id === id),
        id,
      ).toBe(true);
    }
  });

  it.each(AMOSTRA.map((p) => [`${p.id} ${JSON.stringify(p.params)}`, p] as const))(
    "%s",
    async (_, pedido) => {
      const { r, lidos } = await rodar(pedido);
      expect(r.consulta).toBe(pedido.id);
      expect(r.blocos.length).toBeGreaterThan(0);
      // Só lê o que declara (o carregamento por consulta depende disso) e nunca o arquivo completo de liquidez.
      const declarados = CATALOGO[pedido.id].arquivos(CATALOGO[pedido.id].params.parse(pedido.params));
      for (const a of lidos)
        expect(
          declarados.some((p) => casa(p, a)),
          `${a} não declarado`,
        ).toBe(true);
      expect([...lidos].some((a) => a.includes("acoes_liquidez.json"))).toBe(false);
      // Resposta com dado: tem a origem (fonte e data) e o "ver na tela", na mesma aba (caminho do próprio site).
      if (r.tipo === "resposta" && pedido.id !== "glossario") {
        expect(r.origem?.fontes.length, "origem").toBeGreaterThan(0);
        expect(r.origem?.data, "data de referência").toMatch(/^\d{4}-\d{2}(-\d{2})?$/);
        // Resposta em linguagem natural: uma frase completa, que abre o texto copiado.
        expect(r.frase, "frase").toMatch(/^[A-ZÀ-Ú0-9][^]*\.$/);
        expect(paraTexto(r).startsWith(r.frase!)).toBe(true);
      }
      if (r.verNaTela) expect(r.verNaTela.href).toMatch(/^\/[a-z]/);
      const texto = paraTexto(r);
      expect(texto).not.toMatch(/undefined|NaN|\bnull\b|\[object/);
    },
  );
});

describe("valores das respostas", () => {
  it("escriturador: o da B3 em acoes.json, com o anterior da CVM", async () => {
    const acoes = await dadosDoDisco.acoes();
    const petro = acoes.find((c) => c.codigo_cvm === "9512")!;
    const { r } = await rodar({ id: "escriturador_companhia", params: { cvm: "9512" } });
    expect(fato(r)?.valor).toBe(petro.escriturador_b3.on ?? petro.escriturador_b3.pn);
    expect(r.verNaTela?.href).toBe("/acoes/9512/");
    expect(r.entidade).toMatchObject({ tipo: "companhia", cvm: "9512" });
    if (petro.escriturador_cvm?.anterior) expect(paraTexto(r)).toContain(petro.escriturador_cvm.anterior);
    expect(r.frase).toContain(`escrituradas pelo ${fato(r)?.valor}`);
  });

  it("depositária: a do índice do assistente, igual à de bdrs.json", async () => {
    const doc = await dadosDoDisco.bdrs();
    const aapl = doc.bdrs.find((b) => b.ticker === "AAPL34")!;
    const { r } = await rodar({ id: "depositaria_bdr", params: { ticker: "AAPL34" } });
    expect(fato(r)?.valor).toBe(aapl.depositaria);
    expect(r.verNaTela?.href).toBe("/bdrs/AAPL34/");
  });

  it("o índice do assistente tem todos os BDRs de bdrs.json, com a mesma depositária", async () => {
    const doc = await dadosDoDisco.bdrs();
    const ind = linhasBdr(await dadosDoDisco.indice());
    expect(ind.length).toBe(doc.bdrs.length);
    const porTicker = new Map(ind.map((b) => [b.ticker, b.depositaria]));
    for (const b of doc.bdrs) expect(porTicker.get(b.ticker), b.ticker).toBe(b.depositaria);
  });

  it("histórico: uma linha por passagem do Formulário Cadastral", async () => {
    const hist = await dadosDoDisco.historico();
    const { r } = await rodar({ id: "historico_escrituradores", params: { cvm: "9512" } });
    const texto = paraTexto(r);
    for (const p of hist["9512"] ?? []) expect(texto).toContain(p.instituicao);
  });

  it("ranking de escrituradores: soma igual ao total de companhias com ticker", async () => {
    const acoes = await dadosDoDisco.acoes();
    const comTicker = acoes.filter((c) => c.tickers.length).length;
    const { r } = await rodar({ id: "ranking_instituicoes", params: { papel: "escriturador" } });
    const tabela = r.blocos.find((b) => b.tipo === "tabela");
    expect(tabela?.tipo).toBe("tabela");
    if (tabela?.tipo === "tabela") {
      expect(tabela.total).toBeGreaterThan(3);
      expect(paraTexto(r)).toContain(String(comTicker));
    }
  });

  it("posição de uma instituição: mesma conta que a tela de BDRs", async () => {
    const doc = await dadosDoDisco.bdrs();
    const n = doc.bdrs.filter((b) => b.depositaria === "Banco B3").length;
    const { r } = await rodar({
      id: "ranking_instituicoes",
      params: { papel: "depositaria", instituicao: "Banco B3" },
    });
    expect(fato(r)?.valor).toBe(`${n.toLocaleString("pt-BR")} BDRs`);
    expect(r.verNaTela?.href).toBe("/bdrs/?dep=Banco+B3");
  });

  it("lista de uma instituição: o filtro vai para o «ver na tela»", async () => {
    const { r } = await rodar({
      id: "lista_instituicao",
      params: { papel: "escriturador", instituicao: "BTG Pactual", segmento: "NM" },
    });
    expect(r.verNaTela?.href).toContain("/acoes/?");
    expect(r.verNaTela?.href).toContain("mkt=NM");
  });

  it("contagens: segue a regra da tela de Ações (só com código de negociação) e diz isso", async () => {
    const acoes = await dadosDoDisco.acoes();
    const nm = acoes.filter((c) => c.tickers.length && c.segmento === "NM").length;
    const { r } = await rodar({ id: "contagens", params: { dataset: "acoes", segmento: "NM" } });
    expect(fato(r)?.valor).toBe(`${nm} companhias`);
    expect(fato(r)?.complemento).toContain("código de negociação");
  });

  it("contagens de BDR por tipo: nome do tipo legível", async () => {
    const { r } = await rodar({ id: "contagens", params: { dataset: "bdrs", tipoBdr: "DRE" } });
    expect(fato(r)?.titulo).toBe("BDRs do tipo ETF");
  });

  it("liquidez: a janela pedida vem primeiro na tabela", async () => {
    const { r } = await rodar({ id: "liquidez_companhia", params: { cvm: "4170", janela: "12m" } });
    const tabela = r.blocos.find((b) => b.tipo === "tabela");
    expect(tabela?.tipo === "tabela" && tabela.linhas[0].celulas[0]).toBe("12 meses");
  });

  it("negociação de BDR: volume de 24 meses e último preço de bdrs.json", async () => {
    const doc = await dadosDoDisco.bdrs();
    const aapl = doc.bdrs.find((b) => b.ticker === "AAPL34")!;
    const { r } = await rodar({ id: "negociacao_bdr", params: { ticker: "AAPL34" } });
    expect(pares(r)["Último preço"]).toContain(aapl.ultimo_pregao.split("-").reverse().join("/"));
    expect(r.blocos.some((b) => b.tipo === "serie" && b.valores.length === doc.meses.length)).toBe(true);
  });

  it("fatos do dia: o último pregão publicado, do ticker com mais volume", async () => {
    const ind = await dadosDoDisco.pregoesIndice("acoes");
    const { r } = await rodar({
      id: "fatos_do_dia",
      params: { categoria: "acoes", tickers: ["PETR3", "PETR4"], cvm: "9512", nome: "PETROBRAS" },
    });
    expect(fato(r)?.titulo).toContain(ind.ultimo_pregao.split("-").reverse().join("/"));
    expect(r.verNaTela?.href).toBe("/acoes/9512/#pregoes");
  });

  it("fatos do dia: maior volume do mês mostra o volume", async () => {
    const { r } = await rodar({
      id: "fatos_do_dia",
      params: { categoria: "bdrs", tickers: ["AAPL34"], criterio: "maior_volume", mes: "2026-11" },
    });
    expect(fato(r)?.complemento).toBe("volume");
    expect(fato(r)?.valor).toMatch(/^R\$/);
  });

  it("fatos do dia: dia sem pregão e data futura viram «sem dado»", async () => {
    const sabado = await rodar({
      id: "fatos_do_dia",
      params: { categoria: "bdrs", tickers: ["AAPL34"], criterio: "data", data: "2026-12-05" },
    });
    expect(sabado.r.tipo).toBe("sem_dado");
    const futuro = await rodar({
      id: "fatos_do_dia",
      params: { categoria: "acoes", tickers: ["PETR4"], cvm: "9512", criterio: "data", data: "2027-01-04" },
    });
    expect(futuro.r.tipo).toBe("sem_dado");
  });

  it("relatório: mês fora da lista vira «sem dado» com os meses que existem", async () => {
    const { r } = await rodar({ id: "relatorio_mensal", params: { mes: "2019-01" } });
    expect(r.tipo).toBe("sem_dado");
  });

  it("posição de mês passado: mês sem posição guardada vira «sem dado»", async () => {
    const { r } = await rodar({
      id: "posicao_mes_passado",
      params: { mes: "2019-05", papel: "escriturador" },
    });
    expect(r.tipo).toBe("sem_dado");
  });

  it("posição de mês passado: o mês aparece no «ver na tela» (?em=)", async () => {
    const { r } = await rodar({
      id: "posicao_mes_passado",
      params: { mes: "2024-06", papel: "escriturador" },
    });
    expect(r.verNaTela?.href).toContain("em=2024-06");
  });

  it("ficha: CNPJ de acoes.json", async () => {
    const acoes = await dadosDoDisco.acoes();
    const { r } = await rodar({ id: "ficha_companhia", params: { cvm: "4170", campo: "cnpj" } });
    expect(fato(r)?.valor).toBe(acoes.find((c) => c.codigo_cvm === "4170")!.cnpj);
  });

  it("atualização: datas de meta.json", async () => {
    const meta = await dadosDoDisco.meta();
    const { r } = await rodar({ id: "atualizacao_fontes", params: {} });
    expect(r.verNaTela?.href).toBe("/status/");
    expect(Object.keys(meta.fontes).length).toBeGreaterThan(0);
  });

  it("glossário e fora do escopo não leem dados (salvo a data do último pregão)", async () => {
    expect((await rodar({ id: "glossario", params: { termo: "bdr" } })).lidos.size).toBe(0);
    expect((await rodar({ id: "fora_do_escopo", params: { motivo: "proventos" } })).lidos.size).toBe(0);
    const tr = await rodar({ id: "fora_do_escopo", params: { motivo: "tempo_real" } });
    expect([...tr.lidos]).toEqual(["meta.json"]);
    expect(tr.r.tipo).toBe("sem_dado");
  });

  it("companhia ou BDR inexistente: «sem dado», sem inventar", async () => {
    for (const p of [
      { id: "escriturador_companhia", params: { cvm: "999999" } },
      { id: "depositaria_bdr", params: { ticker: "ZZZZ34" } },
      { id: "negociacao_bdr", params: { ticker: "ZZZZ34" } },
    ] as Pedido[]) {
      const { r } = await rodar(p);
      expect(r.tipo, p.id).toBe("sem_dado");
    }
  });
});

describe("erro de carga", () => {
  it("diz qual dado não carregou e guarda o pedido para tentar de novo", async () => {
    const pedido: Pedido = { id: "escriturador_companhia", params: { cvm: "9512" } };
    const r = await executarPedido(pedido, falhandoEm("acoes"), ctx);
    expect(r.tipo).toBe("erro");
    expect(paraTexto(r)).toContain("Não foi possível carregar a lista de companhias.");
    expect(r.repetir).toEqual(pedido);
  });

  it("parâmetro inválido não vira resposta inventada", async () => {
    const r = await executarPedido({ id: "contagens", params: { dataset: "fundos" } }, dadosDoDisco, ctx);
    expect(r.tipo).toBe("erro");
  });
});
