import * as z from "zod/mini";
import { formatDate } from "@/lib/format";
import { NOME_FONTE, ROTULO_STATUS_FONTE } from "@/lib/rotulos";
import { fontesDesatualizadas, ultimaAtualizacao } from "@/lib/stale";
import { nova } from "../resposta";
import type { Bloco } from "../tipos";
import { definir } from "./comum";

export const atualizacaoFontes = definir({
  id: "atualizacao_fontes",
  descricao: "Data da última atualização dos dados e situação de cada fonte (B3 e CVM).",
  params: z.object({ fonte: z.optional(z.enum(["b3", "cvm"])) }),
  arquivos: () => ["meta.json"],
  async executar({ fonte }, d, ctx) {
    const meta = await d.meta();
    const ids = Object.keys(meta.fontes)
      .filter((id) => !fonte || id.startsWith(`${fonte}_`))
      .sort((a, b) => (NOME_FONTE[a] ?? a).localeCompare(NOME_FONTE[b] ?? b, "pt"));
    const atrasos = fontesDesatualizadas(meta, ctx.hoje).filter(
      (a) => !fonte || a.fonte.startsWith(`${fonte}_`),
    );
    const ultima = ultimaAtualizacao(meta);
    const pregao = meta.fontes.b3_cotahist_acoes?.ultimo_pregao ?? meta.fontes.b3_cotahist?.ultimo_pregao;
    const blocos: Bloco[] = [
      {
        tipo: "fato",
        titulo: fonte ? `Fontes da ${fonte.toUpperCase()}` : "Última atualização",
        valor: ultima ? formatDate(ultima) : "—",
        complemento: pregao ? `último pregão publicado: ${formatDate(pregao)}` : undefined,
      },
      {
        tipo: "tabela",
        colunas: [{ rotulo: "Fonte" }, { rotulo: "Situação" }, { rotulo: "Último sucesso" }],
        linhas: ids.map((id) => {
          const f = meta.fontes[id];
          return {
            celulas: [
              NOME_FONTE[id] ?? id,
              ROTULO_STATUS_FONTE[f.status] ?? f.status,
              f.ultimo_sucesso ? formatDate(f.ultimo_sucesso) : "—",
            ],
          };
        }),
        total: ids.length,
      },
      atrasos.length
        ? { tipo: "aviso", texto: atrasos.map((a) => `${a.rotulo}: ${a.motivo}`).join("; ") + "." }
        : { tipo: "texto", texto: "Nenhuma fonte está atrasada em relação ao calendário de coleta." },
    ];
    const de = fonte ? ` da ${fonte.toUpperCase()}` : "";
    const frase = [
      ultima ? `Os dados foram atualizados pela última vez em ${formatDate(ultima)}.` : "",
      pregao ? `O último pregão publicado é o de ${formatDate(pregao)}.` : "",
      atrasos.length
        ? atrasos.length === 1
          ? `Uma fonte${de} está atrasada em relação ao calendário de coleta.`
          : `${atrasos.length} fontes${de} estão atrasadas em relação ao calendário de coleta.`
        : `Nenhuma fonte${de} está atrasada em relação ao calendário de coleta.`,
    ]
      .filter(Boolean)
      .join(" ");
    return nova({
      consulta: "atualizacao_fontes",
      frase,
      blocos,
      origem: { fontes: ["meta.json"], data: ultima, rotulo: "atualizado em" },
      verNaTela: { rotulo: "Ver Status", href: "/status/" },
      sugestoes: ["Como foi o último pregão de PETR4?", "Quais trocas de escriturador houve neste mês?"],
    });
  },
});
