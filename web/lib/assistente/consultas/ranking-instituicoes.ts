import * as z from "zod/mini";
import { formatDinheiro, formatInt, formatPct } from "@/lib/format";
import { grupoDoTipo, SEGMENTO_NOME } from "@/lib/palette";
import { SEGMENTOS } from "@/lib/constantes";
import { cap, inst, lista } from "../frase";
import { nova, origemDe } from "../resposta";
import type { Bloco, Dados } from "../tipos";
import { linhasBdr } from "./depositaria-bdr";
import { contarPor, definir, hrefLista, linhasAcoes, nomeTipoBdr, plural, SEM_INSTITUICAO } from "./comum";

export const PAPEIS = ["escriturador", "depositaria"] as const;
export const GRUPOS_BDR = ["DRN", "DRE", "SPO"] as const;

/** Companhias (segundo a B3, com código de negociação) ou BDRs de cada instituição: a conta do ranking. */
export async function contagemDoPapel(papel: (typeof PAPEIS)[number], d: Dados): Promise<[string, number][]> {
  return papel === "escriturador"
    ? contarPor(linhasAcoes(await d.acoes(), { mkt: null }), (r) => r.b)
    : contarPor(linhasBdr(await d.indice()), (b) => b.depositaria);
}

export const rankingInstituicoes = definir({
  id: "ranking_instituicoes",
  descricao:
    "Quantas companhias cada escriturador atende (segundo a B3, como no gráfico de Ações) ou quantos BDRs cada depositária tem; o ranking inteiro ou a posição de uma instituição.",
  params: z.object({
    papel: z.enum(PAPEIS),
    instituicao: z.optional(z.string()),
    segmento: z.optional(z.enum(SEGMENTOS)),
    tipoBdr: z.optional(z.enum(GRUPOS_BDR)),
  }),
  arquivos: (p) =>
    p.papel === "escriturador" ? ["acoes.json", "meta.json"] : ["assistente.json", "meta.json"],
  async executar({ papel, instituicao, segmento, tipoBdr }, d) {
    const meta = await d.meta();
    let contagem: [string, number][];
    let total: number;
    let unidade: [string, string];
    let volume: Map<string, number> | null = null;
    let recorte = "";
    if (papel === "escriturador") {
      const rows = linhasAcoes(await d.acoes(), { mkt: segmento ?? null });
      contagem = contarPor(rows, (r) => r.b);
      total = rows.length;
      unidade = ["companhia", "companhias"];
      recorte = `${segmento ? `no ${SEGMENTO_NOME[segmento]}, ` : ""}entre as companhias com código de negociação`;
    } else {
      const bdrs = linhasBdr(await d.indice()).filter((b) => !tipoBdr || grupoDoTipo(b.tipo) === tipoBdr);
      contagem = contarPor(bdrs, (b) => b.depositaria);
      volume = new Map();
      for (const b of bdrs) volume.set(b.depositaria, (volume.get(b.depositaria) ?? 0) + b.volume24);
      total = bdrs.length;
      unidade = ["BDR", "BDRs"];
      recorte = tipoBdr ? `entre os BDRs do tipo ${nomeTipoBdr(tipoBdr)}` : "entre todos os BDRs";
    }
    const origem =
      papel === "escriturador"
        ? origemDe(meta, ["b3_listed"])
        : origemDe(meta, ["b3_bdr_api", "b3_finservices"]);
    const verNaTela =
      papel === "escriturador"
        ? {
            rotulo: "Ver em Ações",
            href: hrefLista("/acoes/", { bank: instituicao, mkt: segmento }),
          }
        : { rotulo: "Ver em BDRs", href: hrefLista("/bdrs/", { dep: instituicao, type: tipoBdr }) };
    const blocos: Bloco[] = [];
    let frase: string;
    // Na frase, a posição conta só instituições de verdade (sem "Própria empresa" e "Não informado").
    const reais = contagem.filter(([k]) => !SEM_INSTITUICAO.has(k));
    const filtroFrase =
      papel === "escriturador"
        ? ` com código de negociação${segmento ? ` no ${SEGMENTO_NOME[segmento]}` : ""}`
        : tipoBdr
          ? ` do tipo ${nomeTipoBdr(tipoBdr)}`
          : "";
    const recorteFrase = `${papel === "escriturador" ? "das" : "de"} ${plural(total, ...unidade)}${filtroFrase}`;
    const verbo = (n: number) =>
      papel === "escriturador"
        ? `escritura ${plural(n, ...unidade)}`
        : `é a depositária de ${plural(n, ...unidade)}`;
    if (instituicao) {
      const i = contagem.findIndex(([k]) => k === instituicao);
      const n = i >= 0 ? contagem[i][1] : 0;
      blocos.push({
        tipo: "fato",
        titulo: instituicao,
        valor: plural(n, ...unidade),
        marca: instituicao,
        complemento: `${formatPct(n, total)} de ${plural(total, ...unidade)}, ${recorte}`,
      });
      if (n)
        blocos.push({
          tipo: "pares",
          itens: [{ chave: "Posição no ranking", valor: `${i + 1}ª de ${contagem.length}` }],
        });
      const pos = reais.findIndex(([k]) => k === instituicao);
      frase = n
        ? `${cap(inst(instituicao))} ${verbo(n)}, ${formatPct(n, total)} ${recorteFrase}.` +
          (pos >= 0
            ? ` É ${pos === 0 ? "a primeira" : `a ${pos + 1}ª`} entre ${reais.length} instituições.`
            : "")
        : `${cap(inst(instituicao))} não ${papel === "escriturador" ? "escritura nenhuma companhia" : "é a depositária de nenhum BDR"}${filtroFrase}.`;
    } else {
      const top = contagem.slice(0, 10);
      const [p1, ...seg] = reais.slice(0, 3);
      frase = p1
        ? `${cap(inst(p1[0]))} lidera: ${verbo(p1[1])}, ${formatPct(p1[1], total)} ${recorteFrase}.` +
          (seg.length
            ? ` Depois ${seg.length > 1 ? "vêm" : "vem"} ${lista(seg.map(([k, n]) => `${inst(k)} (${formatInt(n)})`))}.`
            : "")
        : `Não há ${unidade[1]}${filtroFrase} no linkinstonks.`;
      blocos.push(
        {
          tipo: "fato",
          titulo: papel === "escriturador" ? "Escrituradores" : "Depositárias de BDR",
          valor: contagem[0] ? contagem[0][0] : "—",
          marca: contagem[0]?.[0],
          complemento: contagem[0]
            ? `${plural(contagem[0][1], ...unidade)}, ${formatPct(contagem[0][1], total)} do total`
            : undefined,
        },
        {
          tipo: "tabela",
          colunas: [
            { rotulo: papel === "escriturador" ? "Escriturador" : "Depositária" },
            { rotulo: unidade[1][0].toUpperCase() + unidade[1].slice(1), numero: true },
            { rotulo: "%", numero: true },
            ...(volume ? [{ rotulo: "Volume 24 meses", numero: true }] : []),
          ],
          linhas: top.map(([k, n]) => ({
            celulas: [
              k,
              formatInt(n),
              formatPct(n, total),
              ...(volume ? [formatDinheiro(volume.get(k) ?? 0)] : []),
            ],
            href:
              papel === "escriturador"
                ? hrefLista("/acoes/", { bank: k, mkt: segmento })
                : hrefLista("/bdrs/", { dep: k, type: tipoBdr }),
          })),
          total: contagem.length,
        },
        { tipo: "texto", texto: `Total: ${plural(total, ...unidade)}, ${recorte}.` },
      );
    }
    if (papel === "escriturador")
      blocos.push({
        tipo: "aviso",
        texto: "Escriturador segundo a B3 (ações ON; na falta delas, PN), a mesma regra do gráfico de Ações.",
        link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia" },
      });
    return nova({
      consulta: "ranking_instituicoes",
      frase,
      blocos,
      origem,
      verNaTela: instituicao ? verNaTela : { rotulo: "Ver Instituições", href: "/instituicoes/" },
      item: instituicao ? { tipo: "instituicao", chave: instituicao, nome: instituicao } : null,
      entidade: instituicao ? { tipo: "instituicao", nome: instituicao } : null,
      sugestoes: instituicao
        ? [
            papel === "escriturador"
              ? `Quais companhias o ${instituicao} escritura?`
              : `Quais BDRs têm o ${instituicao} como depositária?`,
            `O ${instituicao} ganhou alguma companhia?`,
          ]
        : papel === "escriturador"
          ? ["Maiores depositárias de BDR", "Quais trocas de escriturador houve neste mês?"]
          : ["Ranking de escrituradores", "Quantos BDRs não patrocinados há?"],
    });
  },
});
