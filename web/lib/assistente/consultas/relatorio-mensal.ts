import * as z from "zod/mini";
import { formatDinheiro, formatInt, rotuloMes, variacao } from "@/lib/format";
import { mesExtenso, variacaoEmTexto } from "../frase";
import { nova, semDado } from "../resposta";
import type { Bloco } from "../tipos";
import { definir } from "./comum";

const MAX_ITENS = 5;

export const relatorioMensal = definir({
  id: "relatorio_mensal",
  descricao:
    "Relatório de um mês: companhias e BDRs, volume de ações e de BDRs com a variação sobre o mês anterior e as seções do relatório.",
  params: z.object({
    mes: z.optional(z.string()),
    foco: z.optional(z.enum(["volume_acoes", "volume_bdrs"])),
  }),
  arquivos: (p) => ["assistente.json", ...(p.mes ? [`relatorios/${p.mes}.json`] : ["relatorios/*.json"])],
  async executar({ mes, foco }, d) {
    const meses = (await d.indice()).relatorios;
    const lista = meses.map(rotuloMes).join(", ");
    const alvo = mes ?? meses.at(-1);
    if (!alvo) return semDado("Ainda não há relatório mensal publicado no linkinstonks.");
    if (!meses.includes(alvo))
      return semDado(`Não há relatório de ${rotuloMes(alvo)}. Há relatórios de: ${lista}.`, {
        verNaTela: { rotulo: "Ver Relatórios", href: "/relatorios/" },
        sugestoes: meses
          .slice(-2)
          .reverse()
          .map((m) => `Resumo de ${rotuloMes(m)}`),
      });
    const r = await d.relatorio(alvo);
    const vA = variacao(r.resumo.volume_acoes, r.resumo.volume_acoes_anterior);
    const vB = variacao(r.resumo.volume_bdrs, r.resumo.volume_bdrs_anterior);
    const comVar = (v: number, x: ReturnType<typeof variacao>) =>
      `${formatDinheiro(v)}${x.texto ? ` (${x.texto} sobre o mês anterior)` : ""}`;
    const principal =
      foco === "volume_acoes"
        ? {
            valor: formatDinheiro(r.resumo.volume_acoes),
            complemento: `volume de ações${vA.texto ? `, ${vA.texto} sobre o mês anterior` : ""}`,
          }
        : foco === "volume_bdrs"
          ? {
              valor: formatDinheiro(r.resumo.volume_bdrs),
              complemento: `volume de BDRs${vB.texto ? `, ${vB.texto} sobre o mês anterior` : ""}`,
            }
          : { valor: r.titulo };
    const blocos: Bloco[] = [
      { tipo: "fato", titulo: `Relatório de ${rotuloMes(alvo)}`, ...principal },
      {
        tipo: "pares",
        itens: [
          { chave: "Companhias", valor: formatInt(r.resumo.companhias) },
          { chave: "BDRs", valor: formatInt(r.resumo.bdrs) },
          { chave: "Volume de ações", valor: comVar(r.resumo.volume_acoes, vA) },
          { chave: "Volume de BDRs", valor: comVar(r.resumo.volume_bdrs, vB) },
        ],
      },
      ...(foco
        ? []
        : r.secoes.map((s): Bloco => ({
            tipo: "lista",
            titulo: s.titulo,
            itens: s.itens.slice(0, MAX_ITENS).map((i) => ({ texto: i.texto, href: i.href ?? undefined })),
            vazio: s.vazio,
          }))),
    ];
    const sobre = "sobre o mês anterior";
    const comVarTexto = (v: number, x: ReturnType<typeof variacao>) => {
      const t = variacaoEmTexto(x, sobre);
      return `${formatDinheiro(v)}${t ? `, ${t}` : ""}`;
    };
    const m = mesExtenso(alvo);
    const frase =
      foco === "volume_acoes"
        ? `Em ${m}, o volume de ações foi de ${comVarTexto(r.resumo.volume_acoes, vA)}.`
        : foco === "volume_bdrs"
          ? `Em ${m}, o volume de BDRs foi de ${comVarTexto(r.resumo.volume_bdrs, vB)}.`
          : `O relatório de ${m} cobre ${formatInt(r.resumo.companhias)} companhias e ${formatInt(r.resumo.bdrs)} BDRs. ` +
            `O volume de ações foi de ${comVarTexto(r.resumo.volume_acoes, vA)}; o de BDRs, ${comVarTexto(r.resumo.volume_bdrs, vB)}.`;
    return nova({
      consulta: "relatorio_mensal",
      frase,
      blocos,
      origem: { fontes: ["Relatório mensal (B3 e CVM)"], data: alvo, rotulo: "mês de" },
      verNaTela: { rotulo: "Ver o relatório", href: `/relatorios/${alvo}/` },
      sugestoes: meses
        .filter((m) => m !== alvo)
        .slice(-2)
        .reverse()
        .map((m) => `Resumo de ${rotuloMes(m)}`),
    });
  },
});
