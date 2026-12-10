import * as z from "zod/mini";
import { CATEGORIAS_LIQUIDEZ, SEGMENTOS } from "@/lib/constantes";
import { formatPct } from "@/lib/format";
import { grupoDoTipo, SEGMENTO_NOME } from "@/lib/palette";
import { ROTULO_LIQUIDEZ } from "@/lib/rotulos-liquidez";
import { nova, origemDe } from "../resposta";
import type { Bloco } from "../tipos";
import { linhasBdr } from "./depositaria-bdr";
import { GRUPOS_BDR } from "./ranking-instituicoes";
import { definir, hrefLista, linhasAcoes, nomeTipoBdr, plural } from "./comum";

/** "com presença alta", mas "sem negócios" e "sem cotação no período" (sem o "com"). */
const comLiquidez = (cat: string): string => {
  const r = (ROTULO_LIQUIDEZ[cat] ?? cat).toLowerCase();
  return r.startsWith("sem ") ? r : `com ${r}`;
};

export const contagens = definir({
  id: "contagens",
  descricao:
    "Quantas companhias (por segmento, categoria de negociação, divergência entre B3 e CVM ou sem código de negociação) ou quantos BDRs (por tipo) o linkinstonks tem.",
  params: z.object({
    dataset: z.enum(["acoes", "bdrs"]),
    segmento: z.optional(z.enum(SEGMENTOS)),
    liquidez: z.optional(z.enum(CATEGORIAS_LIQUIDEZ)),
    divergente: z.optional(z.boolean()),
    semTicker: z.optional(z.boolean()),
    tipoBdr: z.optional(z.enum(GRUPOS_BDR)),
  }),
  arquivos: (p) => (p.dataset === "acoes" ? ["acoes.json", "meta.json"] : ["assistente.json", "meta.json"]),
  async executar(p, d) {
    const meta = await d.meta();
    const blocos: Bloco[] = [];
    if (p.dataset === "bdrs") {
      const todos = linhasBdr(await d.indice());
      const n = p.tipoBdr ? todos.filter((b) => grupoDoTipo(b.tipo) === p.tipoBdr).length : todos.length;
      const frase = p.tipoBdr
        ? `O linkinstonks tem ${plural(n, "BDR", "BDRs")} do tipo ${nomeTipoBdr(p.tipoBdr)}, ${formatPct(n, todos.length)} de ${plural(todos.length, "BDR", "BDRs")}.`
        : `O linkinstonks tem ${plural(n, "BDR", "BDRs")}.`;
      blocos.push({
        tipo: "fato",
        titulo: p.tipoBdr ? `BDRs do tipo ${nomeTipoBdr(p.tipoBdr)}` : "BDRs",
        valor: plural(n, "BDR", "BDRs"),
        complemento: p.tipoBdr
          ? `${formatPct(n, todos.length)} de ${plural(todos.length, "BDR", "BDRs")}`
          : undefined,
      });
      return nova({
        consulta: "contagens",
        frase,
        blocos,
        origem: origemDe(meta, ["b3_bdr_api", "b3_finservices"]),
        verNaTela: { rotulo: "Ver em BDRs", href: hrefLista("/bdrs/", { type: p.tipoBdr }) },
        sugestoes: ["Maiores depositárias de BDR", "O que é BDR não patrocinado?"],
      });
    }
    const acoes = await d.acoes();
    const comTicker = linhasAcoes(acoes);
    let n: number;
    let titulo: string;
    let nota: string;
    let href: string | null;
    let frase: string;
    if (p.semTicker) {
      n = acoes.filter((c) => !c.tickers.length).length;
      titulo = "Companhias sem código de negociação";
      nota = `de ${plural(acoes.length, "companhia", "companhias")} no cadastro`;
      href = hrefLista("/acoes/", { t: "0" });
      frase = `Há ${plural(n, "companhia", "companhias")} sem código de negociação, de ${plural(acoes.length, "companhia", "companhias")} no cadastro.`;
    } else {
      let rows = linhasAcoes(acoes, { mkt: p.segmento ?? null, liq: p.liquidez ?? null });
      if (p.divergente) rows = rows.filter((r) => r.divergente_b3_cvm);
      n = rows.length;
      const partes = [
        p.segmento ? `no ${SEGMENTO_NOME[p.segmento]}` : "",
        p.liquidez ? comLiquidez(p.liquidez) : "",
        p.divergente ? "com escriturador divergente entre B3 e CVM" : "",
      ].filter(Boolean);
      titulo = partes.length ? `Companhias ${partes.join(" e ")}` : "Companhias";
      nota = `contando as ${plural(comTicker.length, "companhia", "companhias")} com código de negociação; são ${plural(acoes.length, "companhia", "companhias")} no cadastro`;
      href = p.divergente ? "/acoes/" : hrefLista("/acoes/", { mkt: p.segmento, liq: p.liquidez });
      frase =
        `Há ${plural(n, "companhia", "companhias")}${partes.length ? ` ${partes.join(" e ")}` : " com código de negociação"}` +
        (partes.length
          ? `, contando as ${plural(comTicker.length, "companhia", "companhias")} com código de negociação`
          : "") +
        `. São ${plural(acoes.length, "companhia", "companhias")} no cadastro.`;
    }
    blocos.push({ tipo: "fato", titulo, valor: plural(n, "companhia", "companhias"), complemento: nota });
    if (p.divergente)
      blocos.push({
        tipo: "aviso",
        texto: "A divergência entre B3 e CVM vira só um selo informativo. Nenhuma fonte corrige a outra.",
        link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia" },
      });
    return nova({
      consulta: "contagens",
      frase,
      blocos,
      origem: origemDe(
        meta,
        p.divergente
          ? ["b3_listed", "cvm_fca"]
          : p.liquidez
            ? ["b3_listed", "b3_cotahist_acoes"]
            : ["b3_listed"],
      ),
      verNaTela: href ? { rotulo: "Ver em Ações", href } : null,
      sugestoes: ["Ranking de escrituradores", "Quantos BDRs há?"],
    });
  },
});
