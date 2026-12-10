// Peças da resposta em linguagem natural: artigos das instituições, listas, meses por extenso e variações.
// A frase só reescreve o que os blocos já trazem: nenhum número sai daqui que não esteja num campo publicado.
import { formatDate } from "@/lib/format";
import type { Variacao } from "@/lib/format";

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

/** "2026-11" → "novembro de 2026". */
export const mesExtenso = (mes: string): string =>
  `${MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;

/** "A, B e C". */
export function lista(itens: readonly string[]): string {
  if (itens.length < 2) return itens[0] ?? "";
  return `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}`;
}

/** Primeira letra maiúscula (início de frase). */
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

// Distribuidoras, corretoras e "trust" pedem o artigo feminino ("a Vórtx DTVM", "pela Itaú Corretora").
const FEMININO = /\b(DTVM|CTVM|Corretora|Trust|Caixa)\b/;
const PROPRIA = "Própria empresa";

type Prep = "" | "de" | "por" | "em" | "a";
const CONTRACAO: Record<Prep, [string, string]> = {
  "": ["o", "a"],
  de: ["do", "da"],
  por: ["pelo", "pela"],
  em: ["no", "na"],
  a: ["ao", "à"],
};

/** Nome da instituição com artigo e preposição: inst("Banco Bradesco", "por") → "pelo Banco Bradesco". */
export function inst(nome: string, prep: Prep = ""): string {
  if (nome === PROPRIA) return `${CONTRACAO[prep][1]} própria companhia`;
  return `${CONTRACAO[prep][FEMININO.test(nome) ? 1 : 0]} ${nome}`;
}

/** "alta de 12% sobre o mês anterior", "queda de 3%…" ou "" (sem base de comparação). */
export function variacaoEmTexto(v: Variacao, sobre: string): string {
  const pct = v.texto.replace(/^[▲▼]\s*/, "");
  if (v.tipo === "alta") return `alta de ${pct} ${sobre}`;
  if (v.tipo === "queda") return `queda de ${pct} ${sobre}`;
  return "";
}

/** Período de uma passagem em texto corrido: "de 03/09/2004 a 29/08/2018", "desde aprox. 05/2015"… */
export function periodoEmTexto(p: {
  inicio: string | null;
  inicio_aproximado: boolean;
  fim: string | null;
  primeiro_ano: number;
  ultimo_ano: number;
  atual: boolean;
}): string {
  const ini = p.inicio
    ? p.inicio_aproximado
      ? `aprox. ${formatDate(p.inicio).slice(3)}`
      : formatDate(p.inicio)
    : null;
  if (p.atual && !p.fim) return ini ? `desde ${ini}` : `constando desde ${p.primeiro_ano}`;
  const de = ini ? `de ${ini}` : `constando desde ${p.primeiro_ano}`;
  const ate = p.fim ? `${ini ? " a" : " até"} ${formatDate(p.fim)}` : ` até o FCA de ${p.ultimo_ano}`;
  return de + ate;
}
