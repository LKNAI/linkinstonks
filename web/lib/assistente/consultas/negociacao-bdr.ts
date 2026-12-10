import * as z from "zod/mini";
import { formatBRL, formatDate, formatDinheiro, formatInt, formatTicket, rotuloMes } from "@/lib/format";
import { FAIXA_NOME } from "@/lib/palette";
import { nova, origemDe } from "../resposta";
import type { Bloco, Par } from "../tipos";
import { bdrNaoEncontrado, definir, hrefBdr } from "./comum";

export const negociacaoBdr = definir({
  id: "negociacao_bdr",
  descricao:
    "Negociação de um BDR: volume e negócios dos últimos 24 meses fechados, volume mensal, último preço e faixa de ticket médio.",
  params: z.object({ ticker: z.string() }),
  arquivos: () => ["bdrs.json", "meta.json"],
  async executar({ ticker }, d) {
    const [doc, meta] = await Promise.all([d.bdrs(), d.meta()]);
    const b = doc.bdrs.find((x) => x.ticker === ticker);
    if (!b) return bdrNaoEncontrado(ticker);
    const suspeitos = b.meses_negocios_suspeitos.filter((m) => doc.meses.includes(m));
    const aprox = suspeitos.length ? "≈ " : "";
    const inicio = doc.meses[0];
    const fim = doc.meses.at(-1)!;
    const pares: Par[] = [
      { chave: "Negócios em 24 meses", valor: `${aprox}${formatInt(b.negocios_24m)}` },
      {
        chave: "Último preço",
        valor: `${formatBRL(b.ultimo_preco)} em ${formatDate(b.ultimo_pregao)}`,
      },
    ];
    if (b.perfil)
      pares.push({
        chave: `Faixa de ticket (${rotuloMes(fim)})`,
        valor:
          FAIXA_NOME[b.perfil.faixa] +
          (b.perfil.ticket_medio_janela != null
            ? ` · ticket médio de 12 meses ${aprox}${formatTicket(b.perfil.ticket_medio_janela)}`
            : ""),
      });
    if (doc.mes_parcial && b.volume_mes_parcial != null)
      pares.push({
        chave: `${rotuloMes(doc.mes_parcial)} (parcial)`,
        valor: formatDinheiro(b.volume_mes_parcial),
      });
    const blocos: Bloco[] = [
      {
        tipo: "fato",
        titulo: [ticker, b.nome].filter(Boolean).join(" · "),
        valor: formatDinheiro(b.volume_24m),
        complemento: `volume de ${rotuloMes(inicio)} a ${rotuloMes(fim)}`,
      },
      { tipo: "pares", itens: pares },
      {
        tipo: "serie",
        titulo: "Volume mensal",
        rotulos: doc.meses.map(rotuloMes),
        valores: b.volume_mensal,
        textos: b.volume_mensal.map(formatDinheiro),
      },
    ];
    if (suspeitos.length)
      blocos.push({
        tipo: "aviso",
        texto: `Em ${suspeitos.map(rotuloMes).join(", ")}, o número de negócios pode estar subestimado e o ticket médio, superestimado (limite do arquivo da B3).`,
        link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia-negocios" },
      });
    if (b.perfil)
      blocos.push({
        tipo: "aviso",
        texto:
          "A faixa de ticket é uma estimativa baseada no tamanho médio dos negócios; não identifica investidores.",
        link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia-ticket" },
      });
    return nova({
      consulta: "negociacao_bdr",
      blocos,
      origem: { ...origemDe(meta, ["b3_cotahist"]), data: fim, rotulo: "meses fechados até" },
      verNaTela: { rotulo: "Ver o BDR", href: hrefBdr(ticker) },
      item: { tipo: "bdr", chave: ticker, nome: ticker },
      entidade: { tipo: "bdr", ticker, nome: b.nome },
      sugestoes: [`Qual a depositária do ${ticker}?`, `Como foi o último pregão do ${ticker}?`],
    });
  },
});
