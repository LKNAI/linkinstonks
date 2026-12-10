import * as z from "zod/mini";
import { formatDate } from "@/lib/format";
import { semDado } from "../resposta";
import { definir } from "./comum";

export const MOTIVOS = [
  "recomendacao",
  "proventos",
  "financeiro",
  "tempo_real",
  "previsao",
  "compra_venda",
  "outros_mercados",
] as const;

const TEXTO: Record<(typeof MOTIVOS)[number], string> = {
  recomendacao:
    "O linkinstonks não faz recomendação de investimento: descreve dados públicos da B3 e da CVM, sem julgar a ação nem o BDR.",
  proventos: "Não há dados de proventos (dividendos e juros sobre capital próprio) no linkinstonks.",
  financeiro: "Não há dados de balanço, lucro ou receita das companhias no linkinstonks.",
  tempo_real:
    "Não há cotação em tempo real no linkinstonks: os preços vêm do arquivo de cotações da B3 (COTAHIST), um registro por pregão.",
  previsao: "O linkinstonks não faz previsões: descreve o que já aconteceu.",
  compra_venda:
    "O linkinstonks não estima volume de compra e de venda: todo negócio tem um comprador e um vendedor. Os fatos do dia descrevem o preço e o volume de cada pregão.",
  outros_mercados:
    "Não há câmbio, índices, juros, criptoativos nem fundos imobiliários no linkinstonks: só ações e BDRs negociados na B3.",
};

export const foraDoEscopo = definir({
  id: "fora_do_escopo",
  descricao:
    "Pedido que o linkinstonks não atende (recomendação, proventos, balanço, cotação em tempo real, previsão, compra e venda, outros mercados): diz isso e aponta o dado mais próximo.",
  params: z.object({
    motivo: z.enum(MOTIVOS),
    cvm: z.optional(z.string()),
    ticker: z.optional(z.string()),
    nome: z.optional(z.string()),
  }),
  arquivos: (p) => (p.motivo === "tempo_real" ? ["meta.json"] : []),
  async executar({ motivo, ticker, nome, cvm }, d) {
    let texto = TEXTO[motivo];
    if (motivo === "tempo_real") {
      const meta = await d.meta();
      const ult = meta.fontes.b3_cotahist_acoes?.ultimo_pregao;
      if (ult) texto += ` O mais recente publicado é o de ${formatDate(ult)}.`;
    }
    const alvo = ticker ?? nome;
    const sugestoes = alvo
      ? [
          `Como foi o último pregão de ${ticker ?? nome}?`,
          ...(cvm ? [`Liquidez da ${nome ?? ticker}`] : [`Volume do ${ticker} nos últimos 24 meses`]),
        ]
      : ["Como foi o último pregão de PETR4?", "O que é escriturador?"];
    return semDado(texto, {
      consulta: "fora_do_escopo",
      verNaTela:
        motivo === "compra_venda" || motivo === "tempo_real"
          ? { rotulo: "Ver a metodologia", href: "/sobre/#metodologia-pregoes" }
          : { rotulo: "Ver Sobre", href: "/sobre/" },
      sugestoes,
    });
  },
});
