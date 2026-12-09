// Leitura dos dados publicados em TEMPO DE BUILD (generateStaticParams e páginas de detalhe).
// Lê web/public/data (copiado de data/public pelo `prebuild`), sem sair da pasta web.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { ZodMiniType } from "zod/mini";
import type { FontesVolume } from "@/lib/fonte-volume";
import { serieDaJanela, type SeriePregoes } from "@/lib/pregoes";
import {
  acoesDocSchema,
  acoesLiquidezDocSchema,
  bdrsDocSchema,
  historicoDocSchema,
  metaSchema,
  pregoesIndiceSchema,
  pregoesMesSchema,
  relatorioSchema,
  segmentosDocSchema,
  type Acao,
  type Bdr,
  type Passagem,
  type Relatorio,
  type TrechoSegmento,
} from "@/lib/schemas";

const cache = new Map<string, unknown>();

export function lerPublico<T>(arquivo: string, schema: ZodMiniType<T>): T {
  if (!cache.has(arquivo)) {
    const bruto = readFileSync(join(process.cwd(), "public", "data", arquivo), "utf8");
    cache.set(arquivo, schema.parse(JSON.parse(bruto)));
  }
  return cache.get(arquivo) as T;
}

export const todasAcoes = (): Acao[] => lerPublico("acoes.json", acoesDocSchema).companhias;
export const todosBdrs = (): {
  meses: string[];
  mesParcial: string | null;
  bdrs: Bdr[];
  fontes: FontesVolume;
  paginaFonte: string;
  quartis: Record<string, { bdrs: number; q1: number; q3: number }>;
  minNegocios: number;
} => {
  const d = lerPublico("bdrs.json", bdrsDocSchema);
  return {
    meses: d.meses,
    mesParcial: d.mes_parcial,
    bdrs: d.bdrs,
    fontes: d.fontes_volume,
    paginaFonte: d.pagina_fonte,
    quartis: d.ticket_quartis,
    minNegocios: d.min_negocios_mes,
  };
};
/** O arquivo completo, com as séries mensais: só a build o lê; as telas de lista usam o resumo. */
export const acoesLiquidez = () => lerPublico("acoes_liquidez.json", acoesLiquidezDocSchema);
export const segmentosDe = (codigoCvm: string): TrechoSegmento[] =>
  lerPublico("acoes_historico_segmentos.json", segmentosDocSchema).companhias[codigoCvm] ?? [];
export const historicoDe = (codigoCvm: string): Passagem[] =>
  lerPublico("acoes_historico_escrituradores.json", historicoDocSchema).companhias[codigoCvm] ?? [];
/** Do mais novo para o mais antigo. */
export function todosRelatorios(): Relatorio[] {
  const pasta = join(process.cwd(), "public", "data", "relatorios");
  if (!existsSync(pasta)) return [];
  return readdirSync(pasta)
    .filter((n) => n.endsWith(".json"))
    .sort()
    .reverse()
    .map((n) => lerPublico(`relatorios/${n}`, relatorioSchema));
}
export const metaPublica = () => lerPublico("meta.json", metaSchema);

export interface Pregoes {
  series: SeriePregoes[];
  desde: string;
  ultimoPregao: string;
  limite: number;
  paginaFonte: string;
}

/** Fatos do dia dos tickers pedidos (ADR 0013), só os que negociaram na janela. Nulo se nenhum negociou. */
export function pregoesDe(categoria: "acoes" | "bdrs", tickers: string[]): Pregoes | null {
  if (!existsSync(join(process.cwd(), "public", "data", "pregoes", categoria, "indice.json"))) return null;
  const indice = lerPublico(`pregoes/${categoria}/indice.json`, pregoesIndiceSchema);
  const meses = indice.meses.map((m) => lerPublico(`pregoes/${categoria}/${m}.json`, pregoesMesSchema));
  const series = tickers
    .map((ticker) => serieDaJanela(meses, ticker, indice.desde))
    .filter((s): s is SeriePregoes => s !== null);
  if (!series.length) return null;
  return {
    series,
    desde: indice.desde,
    ultimoPregao: indice.ultimo_pregao,
    limite: indice.limite_salto_abertura,
    paginaFonte: indice.pagina_fonte,
  };
}

/** URL pública do site (sitemap e feed). Sobrescreva com SITE_URL ao publicar em outro domínio. */
export const SITE_URL = (process.env.SITE_URL ?? "https://linkinstonks.vercel.app").replace(/\/$/, "");
