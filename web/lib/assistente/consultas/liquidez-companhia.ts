import * as z from "zod/mini";
import { formatDate, formatDinheiro, formatInt, formatPct, formatTicket, rotuloMes } from "@/lib/format";
import { ROTULO_LIQUIDEZ } from "@/lib/rotulos-liquidez";
import { mesExtenso } from "../frase";
import { nova, origemDe } from "../resposta";
import type { Bloco } from "../tipos";
import {
  companhiaNaoEncontrada,
  definir,
  hrefCompanhia,
  hrefLista,
  nomeComTickers,
  nomeDe,
  tituloCompanhia,
} from "./comum";

const JANELAS = ["3m", "6m", "12m"] as const;
const NOME_JANELA = { "3m": "3 meses", "6m": "6 meses", "12m": "12 meses" } as const;

export const liquidezCompanhia = definir({
  id: "liquidez_companhia",
  descricao:
    "Categoria de negociação de uma companhia e, em 3, 6 e 12 meses fechados, presença, negócios, ticket médio e volume.",
  params: z.object({ cvm: z.string(), janela: z.optional(z.enum(JANELAS)) }),
  // Nunca acoes_liquidez.json (550 KB em gzip): o resumo responde.
  arquivos: () => ["acoes.json", "acoes_liquidez_resumo.json", "meta.json"],
  async executar({ cvm, janela }, d) {
    const [acoes, resumo, meta] = await Promise.all([d.acoes(), d.resumoLiquidez(), d.meta()]);
    const c = acoes.find((x) => x.codigo_cvm === cvm);
    if (!c) return companhiaNaoEncontrada(cvm);
    const v = resumo.companhias.find((x) => x.codigo_cvm === cvm);
    const cat = c.liquidez?.categoria ?? null;
    const blocos: Bloco[] = [
      {
        tipo: "fato",
        titulo: tituloCompanhia(c),
        valor: cat ? (ROTULO_LIQUIDEZ[cat] ?? cat) : "Sem categoria de negociação",
        complemento: c.liquidez?.criterio_texto,
      },
    ];
    const fim = resumo.meses.at(-1);
    const partes: string[] = [
      cat
        ? `${nomeComTickers(c)} está na categoria ${(ROTULO_LIQUIDEZ[cat] ?? cat).toLowerCase()}` +
          (c.liquidez?.criterio_texto
            ? `: ${c.liquidez.criterio_texto.charAt(0).toLowerCase()}${c.liquidez.criterio_texto.slice(1)}`
            : ".")
        : `${nomeComTickers(c)} não tem categoria de negociação.`,
    ];
    if (v) {
      const n = (k: (typeof JANELAS)[number]) => Number(k.replace("m", ""));
      const mesesDe = (k: (typeof JANELAS)[number]) => resumo.meses.slice(-n(k));
      const suspeito = (k: (typeof JANELAS)[number]) =>
        v.meses_negocios_suspeitos.some((m) => mesesDe(k).includes(m));
      const ordem = janela ? [janela, ...JANELAS.filter((k) => k !== janela)] : JANELAS;
      blocos.push({
        tipo: "tabela",
        colunas: [
          { rotulo: "Janela" },
          { rotulo: "Presença", numero: true },
          { rotulo: "Pregões com negócio", numero: true },
          { rotulo: "Negócios", numero: true },
          { rotulo: "Ticket médio", numero: true },
          { rotulo: "Volume", numero: true },
        ],
        linhas: ordem.map((k) => {
          const a = v.agregados[k];
          const aprox = suspeito(k) ? "≈ " : "";
          return {
            celulas: [
              NOME_JANELA[k],
              a.pregoes ? formatPct(a.dias_com_negocio, a.pregoes) : "—",
              `${formatInt(a.dias_com_negocio)} de ${formatInt(a.pregoes)}`,
              `${aprox}${formatInt(a.negocios)}`,
              a.ticket_medio != null ? `${aprox}${formatTicket(a.ticket_medio)}` : "—",
              formatDinheiro(a.volume),
            ],
          };
        }),
        total: ordem.length,
      });
      const k = janela ?? "12m";
      const a = v.agregados[k];
      const aprox = suspeito(k) ? "≈ " : "";
      if (a.pregoes && fim)
        partes.push(
          `Nos ${NOME_JANELA[k]} fechados até ${mesExtenso(fim)}, teve negócio em ${formatInt(a.dias_com_negocio)} de ` +
            `${formatInt(a.pregoes)} pregões (${formatPct(a.dias_com_negocio, a.pregoes)}), com ${aprox}${formatInt(a.negocios)} negócios` +
            (a.volume ? ` e volume de ${formatDinheiro(a.volume)}` : "") +
            (a.ticket_medio != null
              ? `; o ticket médio foi de ${aprox}${formatTicket(a.ticket_medio)}.`
              : "."),
        );
      if (v.ultimo_pregao) partes.push(`O último pregão com negócio foi em ${formatDate(v.ultimo_pregao)}.`);
      if (v.ultimo_pregao)
        blocos.push({
          tipo: "pares",
          itens: [{ chave: "Último pregão com negócio", valor: formatDate(v.ultimo_pregao) }],
        });
      const suspeitos = v.meses_negocios_suspeitos.filter((m) => resumo.meses.slice(-12).includes(m));
      if (suspeitos.length)
        blocos.push({
          tipo: "aviso",
          texto: `Em ${suspeitos.map(rotuloMes).join(", ")}, o número de negócios pode estar subestimado e o ticket médio, superestimado (limite do arquivo da B3).`,
          link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia-negocios" },
        });
    } else {
      const texto =
        "Sem registro de negociação das ações desta companhia nos últimos 24 meses no arquivo de cotações da B3.";
      blocos.push({ tipo: "texto", texto });
      partes.push(texto);
    }
    blocos.push({
      tipo: "aviso",
      texto: "Janelas de meses fechados; a presença é o total de dias com negócio ÷ o total de pregões.",
      link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia-liquidez" },
    });
    return nova({
      consulta: "liquidez_companhia",
      frase: partes.join(" "),
      blocos,
      origem: { ...origemDe(meta, ["b3_cotahist_acoes"]), data: fim ?? null, rotulo: "meses fechados até" },
      verNaTela: cat
        ? { rotulo: "Ver em Liquidez", href: hrefLista("/acoes/liquidez/", { liq: cat }) }
        : { rotulo: "Ver a companhia", href: hrefCompanhia(cvm) },
      item: { tipo: "companhia", chave: cvm, nome: nomeDe(c) },
      entidade: { tipo: "companhia", cvm, nome: nomeDe(c) },
      sugestoes: [
        `Como foi o último pregão da ${nomeDe(c)}?`,
        `Quem escritura a ${nomeDe(c)}?`,
        ...(cat ? [`O que significa ${(ROTULO_LIQUIDEZ[cat] ?? "").toLowerCase()}?`] : []),
      ],
    });
  },
});
