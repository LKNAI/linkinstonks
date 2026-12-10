// Texto da pergunta: normalização, palavras vazias e expressões de tempo (mês, data, ano e janela).
import { normalizar } from "@/lib/busca";

export { normalizar };

/** Sem acentos e em minúsculas, mas com a pontuação (as datas precisam das barras e dos hífens). */
export const semAcento = (s: string): string => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const MESES_NOME = [
  "janeiro",
  "fevereiro",
  "marco",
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
const MESES_ABREV = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export type Janela = "3m" | "6m" | "12m" | "24m";

export interface Tempo {
  /** AAAA-MM */
  mes?: string;
  /** AAAA-MM-DD */
  data?: string;
  /** AAAA */
  ano?: string;
  janela?: Janela;
  /** "hoje", "ontem", "último pregão": o pregão mais recente publicado. */
  ultimoPregao?: boolean;
}

const dois = (n: number) => String(n).padStart(2, "0");
const anoCheio = (a: string) => (a.length === 2 ? `20${a}` : a);

/** Mês sem ano: o mais recente que não passa de hoje. */
export function mesSemAno(m: number, hoje: string): string {
  const [a, mh] = hoje.split("-").map(Number);
  return `${m <= mh ? a : a - 1}-${dois(m)}`;
}

/** Data sem ano (dd/mm): a mais recente que não passa de hoje. */
function dataSemAno(d: number, m: number, hoje: string): string {
  const a = Number(hoje.slice(0, 4));
  const iso = `${a}-${dois(m)}-${dois(d)}`;
  return iso <= hoje ? iso : `${a - 1}-${dois(m)}-${dois(d)}`;
}

export function mesAnterior(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${dois(m - 1)}`;
}

/** CNPJ com ou sem pontuação. */
export const CNPJ = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g;

const valido = (d: number, m: number) => m >= 1 && m <= 12 && d >= 1 && d <= 31;

const NOMES = MESES_NOME.join("|");
const ABREVS = MESES_ABREV.join("|");

/**
 * Tira da pergunta as expressões de tempo e devolve o que sobrou (para as entidades não confundirem "2025" com
 * um código CVM nem "12" com parte de um nome).
 */
export function extrairTempo(bruto: string, hoje: string): { tempo: Tempo; resto: string } {
  // CNPJ vira só dígitos: "33.000.167/0001-01" não pode ser lido como mês ("0001-01") nem como data.
  let s = ` ${semAcento(bruto).replace(CNPJ, (m) => m.replace(/\D/g, ""))} `;
  const tempo: Tempo = {};
  const tirar = (re: RegExp, f: (m: RegExpExecArray) => boolean) => {
    s = s.replace(re, (...args) => {
      const m = args.slice(0, -2) as unknown as RegExpExecArray;
      return f(m) ? " " : m[0];
    });
  };
  const mesIdx = (t: string) => {
    const i = MESES_NOME.findIndex((n) => n === t);
    return (i >= 0 ? i : MESES_ABREV.indexOf(t)) + 1;
  };

  tirar(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m) => {
    if (tempo.data || !valido(+m[3], +m[2])) return false;
    tempo.data = `${m[1]}-${m[2]}-${m[3]}`;
    return true;
  });
  tirar(/\b(\d{4})-(\d{2})\b/g, (m) => {
    if (tempo.mes || !valido(1, +m[2])) return false;
    tempo.mes = `${m[1]}-${m[2]}`;
    return true;
  });
  tirar(/\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/g, (m) => {
    if (tempo.data || !valido(+m[1], +m[2])) return false;
    tempo.data = `${anoCheio(m[3])}-${dois(+m[2])}-${dois(+m[1])}`;
    return true;
  });
  tirar(/\b(\d{1,2})\/(\d{4})\b/g, (m) => {
    if (tempo.mes || !valido(1, +m[1])) return false;
    tempo.mes = `${m[2]}-${dois(+m[1])}`;
    return true;
  });
  tirar(/\b(\d{1,2})\/(\d{1,2})\b/g, (m) => {
    if (tempo.data || !valido(+m[1], +m[2])) return false;
    tempo.data = dataSemAno(+m[1], +m[2], hoje);
    return true;
  });
  tirar(
    new RegExp(`\\b(${NOMES}|${ABREVS})\\b\\.?\\s*(?:de\\s+|/\\s*|-\\s*)?(\\d{4}|\\d{2})\\b`, "g"),
    (m) => {
      if (tempo.mes) return false;
      tempo.mes = `${anoCheio(m[2])}-${dois(mesIdx(m[1]))}`;
      return true;
    },
  );
  tirar(new RegExp(`\\b(${NOMES})\\b`, "g"), (m) => {
    if (tempo.mes) return false;
    tempo.mes = mesSemAno(mesIdx(m[1]), hoje);
    return true;
  });
  tirar(/\b(?:(?:n?o|d?o)\s+)?(?:mes\s+passado|ultimo\s+mes(?:\s+fechado)?|mes\s+anterior)\b/g, () => {
    if (tempo.mes) return false;
    tempo.mes = mesAnterior(hoje.slice(0, 7));
    return true;
  });
  tirar(/\b(?:n?este|n?esse|d?este|d?esse)\s+mes\b|\bmes\s+atual\b|\bmes\s+corrente\b|\bno\s+mes\b/g, () => {
    if (tempo.mes) return false;
    tempo.mes = hoje.slice(0, 7);
    return true;
  });
  tirar(/\b(19\d{2}|20\d{2})\b/g, (m) => {
    if (tempo.ano) return false;
    tempo.ano = m[1];
    return true;
  });
  const JANELAS: [RegExp, Janela][] = [
    [/\b(?:24|vinte\s+e\s+quatro)\s*(?:m|meses)\b|\bdois\s+anos\b/g, "24m"],
    [/\b(?:12|doze)\s*(?:m|meses)\b|\b(?:(?:o\s+)?ultimo|um|1)\s+ano\b|\bano\s+passado\b/g, "12m"],
    [/\b(?:6|seis)\s*(?:m|meses)\b|\bsemestre\b/g, "6m"],
    [/\b(?:3|tres)\s*(?:m|meses)\b|\btrimestre\b/g, "3m"],
  ];
  for (const [re, j] of JANELAS)
    tirar(re, () => {
      if (tempo.janela) return false;
      tempo.janela = j;
      return true;
    });
  tirar(/\bhoje\b|\bontem\b|\bultim[oa]\s+(?:pregao|sessao)\b|\bpregao\s+mais\s+recente\b/g, () => {
    tempo.ultimoPregao = true;
    return true;
  });
  return { tempo, resto: s.trim() };
}

// ------------------------------------------------------------------------------------------- palavras
/** Palavras que não identificam companhia, BDR nem instituição. */
export const VAZIAS = new Set(
  (
    "a o as os um uma uns umas de da do das dos em no na nos nas num numa por pela pelo pelas pelos para pra pro " +
    "com sem e ou que se eh ja ainda foi era sao ser esta estao estava estavam tem teve tinha tinham ha houve " +
    "me mim eu voce vc isso isto esse essa este aquele aquela ela ele dela dele deles delas seu sua seus suas " +
    "qual quais quem quando onde como quanto quantos quanta quantas porque mais menos muito muita todo toda " +
    "todos todas cada algum alguma alguns algumas mostre mostra mostrar diga diz dizer fale falar quero queria " +
    "saber sobre ate desde entre apos antes depois agora atual atualmente ultimo ultima ultimos ultimas mes " +
    "meses ano anos dia dias periodo vez vezes favor ok oi ola obrigado obrigada certo sim the of vai fica " +
    "ficou hoje ontem nesta neste nessa nesse desta deste dessa desse aqui la ali le ver veja posso pode " +
    "consigo gostaria preciso procuro busco mesmo tambem so apenas quanto medio media medios medias foram sera seria estar estiver possui possuem existe existem top"
  ).split(" "),
);

/**
 * Começos de palavras de intenção ("escritura", "depositária", "volume"…): não entram no reconhecimento de
 * nomes. Uma companhia cujo nome comece assim ainda é achada pelo ticker.
 */
const RADICAIS_INTENCAO = [
  "escritur",
  "depositar",
  "custod",
  "troc",
  "mudou",
  "mudanc",
  "histor",
  "anterior",
  "passagen",
  "ranking",
  "maior",
  "menor",
  "lider",
  "particip",
  "quant",
  "numero",
  "total",
  "lista",
  "listar",
  "liste",
  "liquid",
  "negoci",
  "presenc",
  "ticket",
  "volume",
  "preco",
  "cotac",
  "pregao",
  "pregoes",
  "fech",
  "abert",
  "abriu",
  "maxim",
  "minim",
  "variac",
  "subiu",
  "caiu",
  "relator",
  "resumo",
  "atualiz",
  "desatualiz",
  "fonte",
  "dados",
  "dado",
  "status",
  "glossario",
  "signific",
  "defin",
  "explic",
  "cnpj",
  "codigo",
  "segmento",
  "setor",
  "listad",
  "listag",
  "ticker",
  "bdr",
  "acao",
  "acoes",
  "papel",
  "papeis",
  "companhia",
  "empresa",
  "instituic",
  "emite",
  "emissor",
  "patrocin",
  "etf",
  "faixa",
  "novidade",
  "evento",
  "ganhou",
  "perdeu",
  "conquist",
  "posicao",
  "situac",
  "registr",
  "razao",
  "social",
  "nome",
  "recomend",
  "compr",
  "vend",
  "invest",
  "dividend",
  "provent",
  "lucro",
  "balanc",
  "receita",
  "previs",
  "alvo",
  "divergen",
  "concord",
  "assistente",
  "pergunt",
  "respond",
  "nivel",
  "novo",
  "mercado",
  "tradicional",
  "balcao",
  "diaria",
  "diario",
  "sempre",
  "frequen",
];

export const ehIntencao = (t: string): boolean => RADICAIS_INTENCAO.some((r) => t.startsWith(r));

/** Palavras que ligam partes de um nome ("Banco do Brasil", "São Martinho e Cia"). */
export const CONECTIVOS = new Set(["de", "da", "do", "das", "dos", "e"]);

/** Parece um ticker (PETR4, AAPL34, A1AP34, TAEE11). */
export const pareceTicker = (t: string): boolean => /^[a-z][a-z0-9]{3}\d{1,2}$/.test(t);
