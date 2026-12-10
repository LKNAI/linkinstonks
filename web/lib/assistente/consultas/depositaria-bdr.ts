import * as z from "zod/mini";
import { formatDinheiro } from "@/lib/format";
import { grupoDoTipo, TIPO_GRUPO_NOME } from "@/lib/palette";
import type { Bdr, Meta } from "@/lib/schemas";
import { inst } from "../frase";
import { nova, origemDe } from "../resposta";
import type { Bloco, IndiceAssistente, Origem } from "../tipos";
import { bdrNaoEncontrado, definir, hrefBdr, nomeTipoBdr } from "./comum";

/** Fonte da depositária (campo `fonte_depositaria`) → id em meta.json, quando é uma fonte coletada. */
const FONTE_META: Record<string, string> = {
  "API B3 (GetDetail)": "b3_bdr_api",
  "Banco B3 (finservices)": "b3_finservices",
};

export function origemDaDepositaria(meta: Meta, fonte: string): Origem {
  const id = FONTE_META[fonte];
  if (id) return origemDe(meta, [id]);
  return {
    fontes: [fonte || "lista de BDRs"],
    data: meta.datasets.bdrs?.atualizado_em ?? null,
    rotulo: "dados de",
  };
}

export interface LinhaBdr {
  ticker: string;
  depositaria: string;
  fonte: string;
  tipo: Bdr["tipo"];
  volume24: number;
}

export function linhasBdr(ind: IndiceAssistente): LinhaBdr[] {
  const { depositarias, fontes, linhas } = ind.bdrs;
  return linhas.map(([ticker, di, fi, tipo, volume24]) => ({
    ticker,
    depositaria: depositarias[di],
    fonte: fontes[fi],
    tipo,
    volume24,
  }));
}

export const depositariaBdr = definir({
  id: "depositaria_bdr",
  descricao: "Depositária de um BDR, com a fonte da informação e o tipo do programa.",
  params: z.object({ ticker: z.string() }),
  arquivos: () => ["assistente.json", "search-index.json", "meta.json"],
  async executar({ ticker }, d) {
    const [ind, busca, meta] = await Promise.all([d.indice(), d.busca(), d.meta()]);
    const b = linhasBdr(ind).find((x) => x.ticker === ticker);
    if (!b) return bdrNaoEncontrado(ticker);
    const nome = busca.b.find((x) => x[0] === ticker)?.[1] ?? "";
    const grupo = grupoDoTipo(b.tipo);
    const blocos: Bloco[] = [
      {
        tipo: "fato",
        titulo: [ticker, nome].filter(Boolean).join(" · "),
        valor: b.depositaria,
        marca: b.depositaria,
        complemento: "depositária",
      },
      {
        tipo: "pares",
        itens: [
          { chave: "Tipo", valor: `${TIPO_GRUPO_NOME[grupo]}${grupo === "SPO" ? ` (${b.tipo})` : ""}` },
          { chave: "Fonte da depositária", valor: b.fonte || "—" },
          { chave: "Volume em 24 meses", valor: formatDinheiro(b.volume24) },
        ],
      },
    ];
    if (b.depositaria === "Não identificado")
      blocos.push({
        tipo: "aviso",
        texto:
          "A depositária deste BDR não foi identificada nas fontes: API da B3, listas do Banco B3 e correções manuais.",
        link: { rotulo: "Ver Sobre", href: "/sobre/" },
      });
    else if (/curadoria|comunicado/i.test(b.fonte))
      blocos.push({
        tipo: "aviso",
        texto: "Informação mantida à mão, com fonte e data: a fonte coletada não traz este programa.",
        link: { rotulo: "Ver Sobre", href: "/sobre/" },
      });
    const quem = `${ticker}${nome ? ` (${nome})` : ""}`;
    const tipo = `É um BDR ${nomeTipoBdr(grupo)}${grupo === "SPO" ? ` (${b.tipo})` : ""}`;
    const frase = [
      b.depositaria === "Não identificado"
        ? `A depositária do ${quem} não foi identificada nas fontes.`
        : `A depositária do ${quem} é ${inst(b.depositaria)}.`,
      b.volume24
        ? `${tipo} e somou ${formatDinheiro(b.volume24)} em volume nos últimos 24 meses.`
        : `${tipo} e não teve negócios nos últimos 24 meses.`,
    ].join(" ");
    return nova({
      consulta: "depositaria_bdr",
      frase,
      blocos,
      origem: origemDaDepositaria(meta, b.fonte),
      verNaTela: { rotulo: "Ver o BDR", href: hrefBdr(ticker) },
      item: { tipo: "bdr", chave: ticker, nome: ticker },
      entidade: { tipo: "bdr", ticker, nome: nome || ticker },
      sugestoes: [
        `Volume do ${ticker} nos últimos 24 meses`,
        `Como foi o último pregão do ${ticker}?`,
        ...(b.depositaria !== "Não identificado"
          ? [`Quantos BDRs o ${b.depositaria} tem como depositária?`]
          : []),
      ],
    });
  },
});
