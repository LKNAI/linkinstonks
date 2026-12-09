// Fatos do dia (ADR 0013). Fórmulas em docs/metodologia.md, seção "Fatos do dia": este é o único lugar que as calcula.
// A build recorta a janela de cada ticker (`serieDaJanela`) e a página recebe só essas linhas, compactas; as
// medidas saem de `fatosDoDia` no navegador. Assim as 1.700 páginas não carregam a série três vezes por extenso.
import type { PregoesMes } from "@/lib/schemas";

/** data, abertura, máxima, mínima, fechamento, volume, negócios e 1 se houve pregões do mercado entre o fechamento
 * anterior e este dia (o papel não negociou neles no lote padrão). Preços nulos em dia só no fracionário. */
export type LinhaPregao = [
  string,
  number | null,
  number | null,
  number | null,
  number | null,
  number,
  number,
  0 | 1,
];

export interface SeriePregoes {
  ticker: string;
  /** Data e fechamento do último pregão anterior à janela com negócio no lote padrão. */
  anterior: [string, number] | null;
  dias: LinhaPregao[];
}

export interface FatoDoDia {
  data: string;
  abertura: number | null;
  maxima: number | null;
  minima: number | null;
  fechamento: number | null;
  volume: number;
  negocios: number;
  /** Base das variações: o último pregão anterior em que o papel negociou no lote padrão. */
  anterior: { data: string; preco: number } | null;
  /** Houve pregões do mercado entre o fechamento anterior e este dia. */
  anteriorDistante: boolean;
  /** abertura ÷ fechamento anterior − 1 */
  varAbertura: number | null;
  /** fechamento ÷ abertura − 1 */
  varPregao: number | null;
  /** fechamento ÷ fechamento anterior − 1 */
  varDia: number | null;
  /** (fechamento − mínima) ÷ (máxima − mínima): 0 na mínima, 1 na máxima; nulo quando máxima = mínima. */
  posicao: number | null;
  /** Variação na abertura de `limite` ou mais, em módulo: selo de preço sem ajuste. */
  salto: boolean;
}

const EPSILON = 1e-9; // 6 ÷ 10 − 1 precisa dar exatamente "40%" para o selo

/**
 * Na build: as linhas de um ticker a partir de `desde`, com o fechamento anterior à janela. `meses` em ordem
 * cronológica; os pregões anteriores a `desde` só servem de fechamento anterior. Nulo se o ticker não negociou.
 */
export function serieDaJanela(meses: PregoesMes[], ticker: string, desde: string): SeriePregoes | null {
  const mercado = [...new Set(meses.flatMap((m) => m.pregoes))].sort();
  let anterior: [string, number] | null | undefined;
  let inicio: [string, number] | null = null;
  const dias: LinhaPregao[] = [];
  for (const m of meses) {
    const item = m.tickers[ticker];
    if (!item) continue;
    if (anterior === undefined) anterior = item.anterior;
    for (const [data, abertura, maxima, minima, fechamento, volume, negocios] of item.dias) {
      if (data >= desde) {
        if (!dias.length) inicio = anterior ?? null;
        const base = anterior;
        const distante = base !== null && base !== undefined && mercado.some((d) => d > base[0] && d < data);
        dias.push([data, abertura, maxima, minima, fechamento, volume, negocios, distante ? 1 : 0]);
      }
      if (fechamento !== null) anterior = [data, fechamento];
    }
  }
  return dias.length ? { ticker, anterior: inicio, dias } : null;
}

/** No navegador: as medidas de cada pregão da série, do mais antigo ao mais recente. */
export function fatosDoDia(serie: SeriePregoes, limite: number): FatoDoDia[] {
  let anterior = serie.anterior ? { data: serie.anterior[0], preco: serie.anterior[1] } : null;
  return serie.dias.map(([data, abertura, maxima, minima, fechamento, volume, negocios, distante]) => {
    const base = anterior;
    const comPreco = abertura !== null && maxima !== null && minima !== null && fechamento !== null;
    const varAbertura = comPreco && base ? abertura / base.preco - 1 : null;
    if (fechamento !== null) anterior = { data, preco: fechamento };
    return {
      data,
      abertura,
      maxima,
      minima,
      fechamento,
      volume,
      negocios,
      anterior: base,
      anteriorDistante: distante === 1,
      varAbertura,
      varPregao: comPreco ? fechamento / abertura - 1 : null,
      varDia: comPreco && base ? fechamento / base.preco - 1 : null,
      posicao: comPreco && maxima > minima ? (fechamento - minima) / (maxima - minima) : null,
      salto: varAbertura !== null && Math.abs(varAbertura) >= limite - EPSILON,
    };
  });
}
