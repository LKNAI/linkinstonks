// Peças comuns das consultas: o contrato de cada uma, links para as telas e contagens com a mesma regra da tela.
import type { ZodMiniType } from "zod/mini";
import { derivar, filtrar, FILTROS_PADRAO, type AcaoRow, type FiltrosAcoes } from "@/lib/acoes";
import { formatInt } from "@/lib/format";
import { TIPO_GRUPO_NOME, type TipoGrupo } from "@/lib/palette";
import type { Acao } from "@/lib/schemas";
import { paraQuery } from "@/lib/url-state";
import { lista } from "../frase";
import { semDado } from "../resposta";
import type { ContextoExecucao, Dados, IdConsulta, Resposta } from "../tipos";

/**
 * Uma consulta do catálogo. O formato já serve para, um dia, virar uma ferramenta que um modelo escolhe (tool
 * use): id estável, descrição em pt-BR e parâmetros validados. Hoje quem escolhe é lib/assistente/intencoes.ts.
 */
export interface Consulta<P> {
  id: IdConsulta;
  descricao: string;
  params: ZodMiniType<P>;
  /** Arquivos de /data que a consulta pode ler com estes parâmetros. */
  arquivos(p: P): string[];
  executar(p: P, d: Dados, ctx: ContextoExecucao): Promise<Resposta>;
}

export const definir = <P>(c: Consulta<P>): Consulta<P> => c;

// ------------------------------------------------------------------------------------------- links
export const hrefCompanhia = (cvm: string, ancora = ""): string =>
  `/acoes/${cvm}/${ancora ? `#${ancora}` : ""}`;
export const hrefBdr = (ticker: string, ancora = ""): string =>
  `/bdrs/${ticker}/${ancora ? `#${ancora}` : ""}`;
export const hrefLista = (rota: string, params: Record<string, string | null | undefined>): string =>
  `${rota}${paraQuery(Object.fromEntries(Object.entries(params).filter((e): e is [string, string] => !!e[1])))}`;

// ------------------------------------------------------------------------------------------- textos
/** Nome do tipo de BDR no meio da frase: "não patrocinado", "patrocinado", "ETF" (sigla fica em maiúsculas). */
export const nomeTipoBdr = (g: TipoGrupo): string =>
  g === "DRE" ? TIPO_GRUPO_NOME[g] : TIPO_GRUPO_NOME[g].toLowerCase();

export const plural = (n: number, um: string, varios: string): string =>
  `${formatInt(n)} ${n === 1 ? um : varios}`;
export const nomeDe = (c: Pick<Acao, "pregao" | "razao_social">): string => c.pregao || c.razao_social;
export const tickersDe = (c: Acao, max = 3): string =>
  c.tickers
    .slice(0, max)
    .map((t) => t.ticker)
    .join(" ");

/** "PETROBRAS · PETR3 PETR4" */
export const tituloCompanhia = (c: Acao): string => [nomeDe(c), tickersDe(c)].filter(Boolean).join(" · ");

/** "PETROBRAS (PETR3 e PETR4)", para começar uma frase. */
export const nomeComTickers = (c: Acao, max = 3): string => {
  const t = c.tickers.slice(0, max).map((x) => x.ticker);
  return t.length ? `${nomeDe(c)} (${lista(t)})` : nomeDe(c);
};

export const companhiaNaoEncontrada = (cvm: string): Resposta =>
  semDado(`Não há companhia com código CVM ${cvm} no linkinstonks.`, {
    verNaTela: { rotulo: "Ver Ações", href: "/acoes/" },
  });

export const bdrNaoEncontrado = (ticker: string): Resposta =>
  semDado(`Não há BDR com o código ${ticker} no linkinstonks.`, {
    verNaTela: { rotulo: "Ver BDRs", href: "/bdrs/" },
  });

// ------------------------------------------------------------------------------------------- contagens
/**
 * Linhas de `/acoes` com os filtros pedidos e o padrão da tela: só companhias com código de negociação. Usa as
 * mesmas funções da tela (lib/acoes.ts), para que o número do assistente bata com o do "ver na tela".
 */
export function linhasAcoes(acoes: readonly Acao[], f: Partial<FiltrosAcoes> = {}): AcaoRow[] {
  return filtrar(derivar(acoes), { ...FILTROS_PADRAO, ...f });
}

export function contarPor<T>(itens: readonly T[], chave: (x: T) => string): [string, number][] {
  const c = new Map<string, number>();
  for (const x of itens) c.set(chave(x), (c.get(chave(x)) ?? 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt"));
}

/** Instituições que não são uma instituição de verdade e não entram em rankings. */
export const SEM_INSTITUICAO = new Set(["Não informado", "Não identificado", "Própria empresa"]);
