import * as z from "zod/mini";
import { CATEGORIAS_LIQUIDEZ, SEGMENTOS } from "@/lib/constantes";
import { formatDinheiro } from "@/lib/format";
import { grupoDoTipo, SEGMENTO_NOME } from "@/lib/palette";
import { ROTULO_LIQUIDEZ } from "@/lib/rotulos-liquidez";
import { nova, origemDe } from "../resposta";
import type { Bloco } from "../tipos";
import { linhasBdr } from "./depositaria-bdr";
import { GRUPOS_BDR, PAPEIS } from "./ranking-instituicoes";
import {
  definir,
  hrefBdr,
  hrefCompanhia,
  hrefLista,
  linhasAcoes,
  nomeDe,
  nomeTipoBdr,
  plural,
} from "./comum";

const MAX_LINHAS = 10;

export const listaInstituicao = definir({
  id: "lista_instituicao",
  descricao:
    "Companhias de um escriturador ou BDRs de uma depositária, com filtros de segmento, categoria de negociação ou tipo de BDR; até 10 linhas e o link para a lista completa.",
  params: z.object({
    papel: z.enum(PAPEIS),
    instituicao: z.string(),
    segmento: z.optional(z.enum(SEGMENTOS)),
    liquidez: z.optional(z.enum(CATEGORIAS_LIQUIDEZ)),
    tipoBdr: z.optional(z.enum(GRUPOS_BDR)),
  }),
  arquivos: (p) =>
    p.papel === "escriturador"
      ? ["acoes.json", "meta.json"]
      : ["assistente.json", "search-index.json", "meta.json"],
  async executar({ papel, instituicao, segmento, liquidez, tipoBdr }, d) {
    const meta = await d.meta();
    const blocos: Bloco[] = [];
    let verNaTela;
    if (papel === "escriturador") {
      const rows = linhasAcoes(await d.acoes(), {
        bank: instituicao,
        mkt: segmento ?? null,
        liq: liquidez ?? null,
      });
      const filtro = [
        segmento ? `no ${SEGMENTO_NOME[segmento]}` : "",
        liquidez ? `com ${(ROTULO_LIQUIDEZ[liquidez] ?? liquidez).toLowerCase()}` : "",
      ]
        .filter(Boolean)
        .join(" e ");
      blocos.push({
        tipo: "fato",
        titulo: `${instituicao}${filtro ? ` · ${filtro}` : ""}`,
        valor: plural(rows.length, "companhia", "companhias"),
        marca: instituicao,
        complemento: "com código de negociação, escrituradas segundo a B3",
      });
      if (rows.length)
        blocos.push({
          tipo: "tabela",
          colunas: [{ rotulo: "Companhia" }, { rotulo: "Tickers", mono: true }, { rotulo: "Segmento" }],
          linhas: rows.slice(0, MAX_LINHAS).map((r) => ({
            celulas: [
              nomeDe(r),
              r.tickers
                .slice(0, 3)
                .map((t) => t.ticker)
                .join(" "),
              SEGMENTO_NOME[r.segmento] ?? r.segmento,
            ],
            href: hrefCompanhia(r.codigo_cvm),
          })),
          total: rows.length,
        });
      verNaTela = {
        rotulo: rows.length > MAX_LINHAS ? "Ver a lista completa em Ações" : "Ver em Ações",
        href: hrefLista("/acoes/", { bank: instituicao, mkt: segmento, liq: liquidez }),
      };
    } else {
      const [ind, busca] = await Promise.all([d.indice(), d.busca()]);
      const nomes = new Map(busca.b.map(([t, n]) => [t, n]));
      const rows = linhasBdr(ind)
        .filter((b) => b.depositaria === instituicao && (!tipoBdr || grupoDoTipo(b.tipo) === tipoBdr))
        .sort((a, b) => b.volume24 - a.volume24);
      blocos.push({
        tipo: "fato",
        titulo: `${instituicao}${tipoBdr ? ` · ${nomeTipoBdr(tipoBdr)}` : ""}`,
        valor: plural(rows.length, "BDR", "BDRs"),
        marca: instituicao,
        complemento: "como depositária",
      });
      if (rows.length)
        blocos.push({
          tipo: "tabela",
          colunas: [
            { rotulo: "BDR", mono: true },
            { rotulo: "Nome" },
            { rotulo: "Volume 24 meses", numero: true },
          ],
          linhas: rows.slice(0, MAX_LINHAS).map((b) => ({
            celulas: [b.ticker, nomes.get(b.ticker) ?? "", formatDinheiro(b.volume24)],
            href: hrefBdr(b.ticker),
          })),
          total: rows.length,
        });
      verNaTela = {
        rotulo: rows.length > MAX_LINHAS ? "Ver a lista completa em BDRs" : "Ver em BDRs",
        href: hrefLista("/bdrs/", { dep: instituicao, type: tipoBdr }),
      };
    }
    return nova({
      consulta: "lista_instituicao",
      blocos,
      origem:
        papel === "escriturador"
          ? origemDe(meta, ["b3_listed"])
          : origemDe(meta, ["b3_bdr_api", "b3_finservices", "b3_cotahist"]),
      verNaTela,
      item: { tipo: "instituicao", chave: instituicao, nome: instituicao },
      entidade: { tipo: "instituicao", nome: instituicao },
      sugestoes: [
        papel === "escriturador"
          ? `Quantas companhias o ${instituicao} escritura?`
          : `Quantos BDRs o ${instituicao} tem como depositária?`,
        `O ${instituicao} ganhou alguma companhia?`,
      ],
    });
  },
});
