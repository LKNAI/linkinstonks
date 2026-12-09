// Fatos do dia (ADR 0013): fórmulas de docs/metodologia.md, contrato com o ETL e a seção "Pregões".
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Pregoes } from "@/components/paineis/Pregoes";
import { formatVariacaoPct } from "@/lib/format";
import { fatosDoDia, serieDaJanela } from "@/lib/pregoes";
import { pregoesIndiceSchema, pregoesMesSchema, type PregoesMes } from "@/lib/schemas";
import { lerJson, schemaJson } from "../dados";

type Linha = PregoesMes["tickers"][string]["dias"][number];
const mes = (m: string, pregoes: string[], tickers: PregoesMes["tickers"]): PregoesMes => ({
  schema_version: "1.0",
  mes: m,
  fonte: "mensal",
  colunas: ["data", "abertura", "maxima", "minima", "fechamento", "volume", "negocios"],
  pregoes,
  tickers,
});
const dia = (d: string, a: number | null, mx: number | null, mn: number | null, f: number | null): Linha => [
  d,
  a,
  mx,
  mn,
  f,
  1000,
  10,
];

describe("serieDaJanela e fatosDoDia", () => {
  const meses = [
    mes("2026-06", ["2026-06-05", "2026-06-08", "2026-06-09"], {
      PETR4: {
        anterior: ["2026-05-29", 20],
        dias: [dia("2026-06-05", 20, 21, 19, 20), dia("2026-06-08", 12, 14, 11, 13)],
      },
    }),
    mes("2026-07", ["2026-07-01", "2026-07-02", "2026-07-03"], {
      PETR4: {
        anterior: ["2026-06-08", 13],
        dias: [dia("2026-07-01", null, null, null, null), dia("2026-07-03", 13, 13, 13, 13)],
      },
    }),
  ];
  const serie = serieDaJanela(meses, "PETR4", "2026-06-08");
  const fatos = serie ? fatosDoDia(serie, 0.4) : [];

  it("a build recorta a janela e guarda o fechamento anterior a ela", () => {
    expect(serie?.anterior).toEqual(["2026-06-05", 20]);
    expect(serie?.dias.map((d) => [d[0], d[7]])).toEqual([
      ["2026-06-08", 0],
      ["2026-07-01", 1],
      ["2026-07-03", 1],
    ]);
    expect(serieDaJanela(meses, "VALE3", "2026-06-08")).toBeNull();
  });

  it("as fórmulas da metodologia", () => {
    const f = fatos[0];
    expect(f.anterior).toEqual({ data: "2026-06-05", preco: 20 });
    expect(f.varAbertura).toBeCloseTo(-0.4);
    expect(f.varPregao).toBeCloseTo(13 / 12 - 1);
    expect(f.varDia).toBeCloseTo(13 / 20 - 1);
    expect(f.posicao).toBeCloseTo(2 / 3);
    expect(f.salto).toBe(true); // exatamente 40%: o selo vale a partir do limite
    expect(f.anteriorDistante).toBe(false);
  });

  it("dia só no fracionário não tem preço nem serve de fechamento anterior", () => {
    const [, frac, depois] = fatos;
    expect([frac.fechamento, frac.varDia, frac.posicao, frac.salto]).toEqual([null, null, null, false]);
    expect(depois.anterior).toEqual({ data: "2026-06-08", preco: 13 });
    expect(depois.anteriorDistante).toBe(true); // houve pregões do mercado entre 08/06 e 03/07
    expect(depois.posicao).toBeNull(); // máxima = mínima
    expect(depois.varDia).toBe(0);
  });
});

describe("formatVariacaoPct", () => {
  it("sinal tipográfico, uma casa e zero sem sinal", () => {
    expect(formatVariacaoPct(0.0123)).toBe("+1,2%");
    expect(formatVariacaoPct(-0.004)).toBe("−0,4%");
    expect(formatVariacaoPct(-0.0004)).toBe("0,0%");
    expect(formatVariacaoPct(0)).toBe("0,0%");
  });
});

describe("contrato dos fatos do dia", () => {
  for (const categoria of ["acoes", "bdrs"]) {
    it(`${categoria}: índice e meses publicados passam no zod`, () => {
      const indice = pregoesIndiceSchema.parse(
        lerJson("data", "public", "pregoes", categoria, "indice.json"),
      );
      for (const m of indice.meses)
        expect(() =>
          pregoesMesSchema.parse(lerJson("data", "public", "pregoes", categoria, `${m}.json`)),
        ).not.toThrow();
    });
  }

  it("zod e JSON Schema declaram os mesmos campos", () => {
    expect(Object.keys(pregoesIndiceSchema.shape).sort()).toEqual(
      Object.keys(schemaJson("pregoes_indice").properties).sort(),
    );
    const js = schemaJson("pregoes_mes");
    expect(Object.keys(pregoesMesSchema.shape).sort()).toEqual(Object.keys(js.properties).sort());
    const item = pregoesMesSchema.shape.tickers.def.valueType.shape;
    expect(Object.keys(item).sort()).toEqual(
      Object.keys(js.properties.tickers.additionalProperties.properties).sort(),
    );
  });
});

describe("seção Pregões", () => {
  const junho = (ticker: string, dias: Linha[], anterior: [string, number] | null) =>
    mes(
      "2026-06",
      dias.map((d) => d[0]),
      { [ticker]: { anterior, dias } },
    );
  const petr4 = serieDaJanela(
    [junho("PETR4", [dia("2026-06-08", 12, 14, 11, 13)], ["2026-06-05", 20])],
    "PETR4",
    "2026-06-01",
  );
  const petr3 = serieDaJanela(
    [junho("PETR3", [dia("2026-06-08", null, null, null, null)], null)],
    "PETR3",
    "2026-06-01",
  );
  const dados = {
    series: [petr4, petr3].filter((s) => s !== null),
    desde: "2026-06-01",
    ultimoPregao: "2026-06-08",
    limite: 0.4,
    paginaFonte: "https://www.b3.com.br/",
  };

  it("tabela com selo, seletor de ticker e nota sem compra e venda", () => {
    render(<Pregoes dados={dados} inicial="PETR4" cor="var(--accent)" />);
    const linha = within(screen.getByRole("table")).getAllByRole("row")[1];
    expect(linha.textContent).toContain("08/06/2026");
    expect(linha.textContent).toContain("sem ajuste");
    expect(linha.textContent).toContain("−40,0%");
    expect(screen.getByText(/não dizem quanto foi comprado ou vendido/)).toBeTruthy();
    expect(screen.getByRole("group", { name: /Use as setas/ })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "PETR3" }));
    expect(screen.getByRole("button", { name: "PETR3" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(screen.getByRole("table")).getAllByRole("row")[1].textContent).toContain("só fracionário");
  });

  it("um ticker só: sem seletor", () => {
    render(<Pregoes dados={{ ...dados, series: dados.series.slice(0, 1) }} cor="var(--accent)" />);
    expect(screen.queryByRole("button", { name: "PETR4" })).toBeNull();
  });

  it("mostra os 10 mais recentes e todos sob demanda", () => {
    const datas = Array.from({ length: 15 }, (_v, i) => `2026-06-${String(i + 1).padStart(2, "0")}`);
    const longa = serieDaJanela(
      [
        junho(
          "VALE3",
          datas.map((d) => dia(d, 10, 11, 9, 10)),
          null,
        ),
      ],
      "VALE3",
      "2026-06-01",
    );
    render(<Pregoes dados={{ ...dados, series: longa ? [longa] : [] }} cor="var(--accent)" />);
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(11);
    fireEvent.click(screen.getByRole("button", { name: "Mostrar os 15 pregões" }));
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(16);
    expect(within(screen.getByRole("table")).getAllByRole("row")[1].textContent).toContain("15/06/2026");
  });
});
