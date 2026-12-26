// Reconhecimento de entidades (companhia, BDR, instituição), filtros e expressões de tempo do assistente, e a
// gravação da conversa em sessionStorage.
import { describe, expect, it } from "vitest";
import {
  CHAVE_CONVERSA,
  CONVERSA_VAZIA,
  gravarConversa,
  lerConversa,
  MAX_MENSAGENS,
} from "@/lib/assistente/conversa";
import {
  entidadeDaRota,
  extrair,
  extrairFiltros,
  mesDaTela,
  nomeAnteriorUsado,
} from "@/lib/assistente/entidades";
import { corrigirIntencoes } from "@/lib/assistente/intencoes";
import { extrairTempo, normalizar } from "@/lib/assistente/texto";
import { reconhecedor } from "../assistente-dados";

const HOJE = "2026-12-10";
const ex = (p: string) => extrair(p, reconhecedor(), HOJE);
const ents = (p: string) => {
  const e = ex(p);
  return {
    companhia: e.companhia?.alvos.map((a) => (a.ent.tipo === "companhia" ? a.ent.cvm : "")),
    bdr: e.bdr?.alvos.map((a) => (a.ent.tipo === "bdr" ? a.ent.ticker : "")),
    instituicao: e.instituicao?.alvos.map((a) => a.ent.nome),
  };
};

describe("expressões de tempo", () => {
  it.each([
    ["em março de 2025", { mes: "2025-03" }],
    ["em mar/25", { mes: "2025-03" }],
    ["jan/2025", { mes: "2025-01" }],
    ["2024-06", { mes: "2024-06" }],
    ["03/2025", { mes: "2025-03" }],
    ["em novembro", { mes: "2026-11" }],
    ["em dezembro", { mes: "2026-12" }],
    ["no mês passado", { mes: "2026-11" }],
    ["neste mês", { mes: "2026-12" }],
    ["em 05/12", { data: "2026-12-05" }],
    ["em 20/12", { data: "2025-12-20" }],
    ["em 01/12/2026", { data: "2026-12-01" }],
    ["em 2026-12-01", { data: "2026-12-01" }],
    ["em 2020", { ano: "2020" }],
    ["nos últimos 12 meses", { janela: "12m" }],
    ["em 3 meses", { janela: "3m" }],
    ["no último ano", { janela: "12m" }],
    ["no semestre", { janela: "6m" }],
    ["ontem", { ultimoPregao: true }],
    ["no último pregão", { ultimoPregao: true }],
  ])("«%s»", (texto, tempo) => {
    expect(extrairTempo(texto, HOJE).tempo).toEqual(tempo);
  });

  it("CNPJ não vira mês nem data", () => {
    const { tempo, resto } = extrairTempo("escriturador CNPJ 33.000.167/0001-01", HOJE);
    expect(tempo).toEqual({});
    expect(resto).toContain("33000167000101");
  });
});

describe("entidades", () => {
  it("ticker de ação, com a companhia e o ticker pedido", () => {
    const e = ex("quem escritura petr4");
    expect(e.companhia?.nivel).toBe(0);
    expect(e.companhia?.alvos[0].ent).toMatchObject({ tipo: "companhia", cvm: "9512", ticker: "PETR4" });
  });

  it("ticker de BDR", () => expect(ents("depositária do AAPL34").bdr).toEqual(["AAPL34"]));
  it("CNPJ com e sem pontuação", () => {
    expect(ents("CNPJ 33.000.167/0001-01").companhia).toEqual(["9512"]);
    expect(ents("CNPJ 33000167000101").companhia).toEqual(["9512"]);
  });
  it("código CVM só com a palavra CVM", () => {
    expect(ents("cvm 9512").companhia).toEqual(["9512"]);
    expect(ents("9512").companhia).toBeUndefined();
  });
  it("nome com acento, caixa e erro de digitação", () => {
    for (const p of ["Petrobrás", "PETROBRAS", "petrobras", "pretobras", "petrobas"])
      expect(ents(`escriturador da ${p}`).companhia, p).toEqual(["9512"]);
  });
  it("nome de BDR pelo emissor", () => expect(ents("BDR da Microsoft").bdr).toEqual(["MSFT34"]));
  it("instituição por alias e nome curto", () => {
    expect(ents("ranking do BTG").instituicao).toEqual(["BTG Pactual"]);
    expect(ents("quantas o Banco do Brasil escritura").instituicao).toEqual(["Banco do Brasil"]);
  });
  it("«Itaú» sozinho: duas instituições (vira desambiguação)", () => {
    expect(ents("quantas o itaú escritura").instituicao).toEqual(
      expect.arrayContaining(["Itaú Corretora", "Itaú Unibanco"]),
    );
  });
  it("ticker desconhecido fica registrado", () =>
    expect(ex("quem escritura XPTO3").tickerDesconhecido).toBe("XPTO3"));

  it("aproximação exige a mesma primeira letra: Eletrobras não é Petrobras", () => {
    // Eletrobras é nome anterior da AXIA ENERGIA (FCA); nunca a Petrobras por aproximação.
    expect(ents("escriturador da eletrobras").companhia).toEqual(["2437"]);
  });
  it("começo de palavra exige 4 letras: «bom dia» não é BOMBRIL", () => {
    expect(ents("bom dia").companhia).toBeUndefined();
  });
  it("filtros não viram nome: «presença alta» não é ALFA HOLDING", () => {
    expect(ents("quantas companhias têm presença alta").companhia).toBeUndefined();
  });
  it("«vale a pena» não é a Vale", () => expect(ents("vale a pena investir").companhia).toBeUndefined());
  it("palavra genérica sozinha não é instituição: «qual banco»", () => {
    expect(ents("qual banco escritura a vale").instituicao).toBeUndefined();
  });
  it("nome de instituição que também é companhia: fica a outra companhia da pergunta", () => {
    expect(ents("desde quando o Bradesco escritura a Vale").companhia).toEqual(["4170"]);
  });
});

describe("filtros", () => {
  const f = (t: string) => extrairFiltros(` ${normalizar(t)} `);
  it.each([
    ["no Novo Mercado", { segmento: "NM" }],
    ["no nível 2", { segmento: "N2" }],
    ["no Bovespa Mais", { segmento: "MP" }],
    ["com presença baixa", { liquidez: "presenca_baixa" }],
    ["sem negócios", { liquidez: "sem_negocios" }],
    ["sem ticker", { semTicker: true }],
    ["não têm código de negociação", { semTicker: true }],
    ["BDRs não patrocinados", { tipoBdr: "DRN" }],
    ["BDRs patrocinados", { tipoBdr: "SPO" }],
    ["BDRs de ETF", { tipoBdr: "DRE" }],
    ["com divergência", { divergente: true }],
  ])("«%s»", (t, esperado) => expect(f(t)).toEqual(esperado));
});

describe("correção das palavras de intenção", () => {
  it.each([
    ["escritorador da embraer", "escriturador da embraer"],
    ["depositaira do AAPL34", "depositaria do AAPL34"],
    ["historco da vale", "historico da vale"],
    ["liquidz da vale", "liquidz da vale"], // curta demais (< 8 letras): fica como está
    ["escriturador da vale", "escriturador da vale"],
  ])("«%s» → «%s»", (antes, depois) => expect(corrigirIntencoes(antes)).toBe(depois));
});

describe("conversa em sessionStorage", () => {
  const armazenamento = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
      m,
    };
  };

  it("grava e lê a conversa; conversa vazia apaga a chave", () => {
    const s = armazenamento();
    const c = {
      ...CONVERSA_VAZIA,
      mensagens: [{ id: 1, autor: "pessoa" as const, texto: "oi" }],
      proximo: 2,
    };
    gravarConversa(s, c);
    expect(lerConversa(s)).toEqual(c);
    gravarConversa(s, CONVERSA_VAZIA);
    expect(s.m.has(CHAVE_CONVERSA)).toBe(false);
  });

  it("guarda só as últimas mensagens", () => {
    const s = armazenamento();
    const mensagens = Array.from({ length: MAX_MENSAGENS + 10 }, (_, i) => ({
      id: i + 1,
      autor: "pessoa" as const,
      texto: String(i),
    }));
    gravarConversa(s, { ...CONVERSA_VAZIA, mensagens, proximo: mensagens.length + 1 });
    expect(lerConversa(s).mensagens).toHaveLength(MAX_MENSAGENS);
  });

  it("conteúdo inválido ou sem armazenamento: conversa vazia, sem erro", () => {
    const s = armazenamento();
    s.setItem(CHAVE_CONVERSA, "{quebrado");
    expect(lerConversa(s)).toEqual(CONVERSA_VAZIA);
    expect(lerConversa(null)).toEqual(CONVERSA_VAZIA);
    expect(() =>
      gravarConversa(
        {
          setItem: () => {
            throw new Error("cota");
          },
          removeItem: () => {},
        },
        { ...CONVERSA_VAZIA, mensagens: [{ id: 1, autor: "pessoa", texto: "x" }] },
      ),
    ).not.toThrow();
  });
});

describe("contexto da página", () => {
  it.each([
    ["/acoes/4170/", { tipo: "companhia", cvm: "4170" }],
    ["/acoes/4170", { tipo: "companhia", cvm: "4170" }],
    ["/bdrs/AAPL34/", { tipo: "bdr", ticker: "AAPL34" }],
    ["/bdrs/mapa/", null],
    ["/acoes/liquidez/", null],
    ["/acoes/", null],
    ["/acoes/99999999/", null],
  ])("%s", (rota, esperado) => {
    const e = entidadeDaRota(rota, reconhecedor());
    if (esperado === null) expect(e).toBeNull();
    else expect(e).toEqual(expect.objectContaining(esperado));
  });

  it.each([
    ["?em=2026-10", "2026-10"],
    ["?q=x&em=2025-01", "2025-01"],
    ["?em=2026-13", null],
    ["?em=outubro", null],
    ["", null],
  ])("mês da tela em %s", (busca, esperado) => expect(mesDaTela(busca)).toBe(esperado));
});

describe("nomes anteriores (FCA) e apelidos", () => {
  it("acha a companhia pelo nome anterior e diz qual foi", () => {
    const e = ex("quem escritura a Eletrobras?");
    expect(ents("quem escritura a Eletrobras?").companhia).toEqual(["2437"]);
    expect(nomeAnteriorUsado(e.companhia!)).toMatch(/ELETROBRAS/);
  });
  it("pelo nome de hoje, sem aviso de nome anterior", () => {
    expect(nomeAnteriorUsado(ex("quem escritura a Axia Energia?").companhia!)).toBeNull();
  });
  it("acha pelo apelido da lista curada, sem aviso", () => {
    const e = ex("quem escritura a Panvel?");
    expect(ents("quem escritura a Panvel?").companhia).toEqual(["9342"]);
    expect(nomeAnteriorUsado(e.companhia!)).toBeNull();
  });
  it("palavra comum de nome anterior não traz a companhia: «via» não é a Casas Bahia (VIA VAREJO)", () => {
    expect(ents("quais BDRs via Itaú?").companhia ?? []).not.toContain("6505");
    expect(ents("quem escritura a Via Varejo?").companhia).toEqual(["6505"]);
  });
});
