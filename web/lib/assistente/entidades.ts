// Reconhece na pergunta companhias, BDRs e instituições (pelo índice da busca global e por instituicoes.json),
// além de filtros (segmento, tipo de BDR, categoria de negociação) e expressões de tempo.
import { distancia, type IndiceBusca } from "@/lib/busca";
import type { CATEGORIAS_LIQUIDEZ, SEGMENTOS } from "@/lib/constantes";
import type { Instituicao } from "@/lib/schemas";
import {
  CNPJ,
  CONECTIVOS,
  ehIntencao,
  extrairTempo,
  normalizar,
  pareceTicker,
  semAcento,
  VAZIAS,
  type Tempo,
} from "./texto";
import type { Entidade } from "./tipos";

export type Papel = "escriturador" | "depositaria";

export interface Alvo {
  ent: Entidade;
  /** Nomes normalizados, sem "S.A.", "Inc." e afins no fim. */
  nomes: string[];
  palavras: string[];
  /** Tickers normalizados. */
  codigos: string[];
  /** Companhia com código de negociação (desempata nomes parecidos, como AXIA ENERGIA e AXIA NORTE). */
  negociada: boolean;
  papeis: Papel[];
  cnpj?: string;
  /** Companhia com nomes anteriores (FCA): os nomes de hoje (com apelidos) e os anteriores, separados. */
  atuais?: Nomes;
  anteriores?: (Nomes & { nome: string })[];
}

interface Nomes {
  nomes: string[];
  palavras: string[];
}

export interface Reconhecedor {
  alvos: Alvo[];
  porCodigo: Map<string, Alvo[]>;
  porCnpj: Map<string, Alvo>;
  porCvm: Map<string, Alvo>;
}

const SUFIXOS =
  /\b(s a|sa|s a em recuperacao judicial|em recuperacao judicial|ltda|inc|corp|corporation|co|ltd|plc|ag|nv|se|holdings?|cia|companhia)$/;

function limpar(nome: string): string {
  let n = normalizar(nome);
  for (let i = 0; i < 3; i++) {
    const m = n.replace(SUFIXOS, "").trim();
    if (m === n) break;
    n = m;
  }
  return n;
}

function nomesDe(nomes: string[]): Nomes {
  const ns = [...new Set(nomes.filter(Boolean).flatMap((n) => [limpar(n), normalizar(n)]))].filter(Boolean);
  return { nomes: ns, palavras: [...new Set(ns.flatMap((n) => n.split(" ")))] };
}

function alvo(ent: Entidade, nomes: string[], codigos: string[], extra: Partial<Alvo> = {}): Alvo {
  return {
    ent,
    ...nomesDe(nomes),
    codigos: codigos.filter(Boolean).map((c) => normalizar(c)),
    negociada: false,
    papeis: [],
    ...extra,
  };
}

const RESERVADAS = new Set(["nao-informado", "nao-identificado", "propria-empresa"]);

/** Nomes anteriores que são palavras comuns ("VIA S.A.", da Casas Bahia): casariam com "BDRs via Itaú". */
const ANTERIORES_COMUNS = new Set(["via"]);

const lista = (s?: string): string[] => (s ? s.split("|").filter(Boolean) : []);

export function prepararReconhecedor(ind: IndiceBusca, instituicoes: readonly Instituicao[]): Reconhecedor {
  const alvos: Alvo[] = [
    ...ind.c.map(([pregao, razao, , cnpj, cvm, tickers, anteriores, apelidos]) => {
      const tk = tickers.split(" ").filter(Boolean);
      const atuais = [pregao, razao, ...lista(apelidos)];
      const antigos = lista(anteriores).filter((n) => !ANTERIORES_COMUNS.has(limpar(n)));
      const a = alvo({ tipo: "companhia", cvm, nome: pregao || razao }, [...atuais, ...antigos], tk, {
        negociada: tk.length > 0,
        cnpj,
      });
      if (!antigos.length) return a;
      // Palavra comum de um nome anterior ("via", de VIA VAREJO) não identifica a companhia sozinha.
      const hoje = nomesDe(atuais);
      const util = (p: string) => !ANTERIORES_COMUNS.has(p) || hoje.palavras.includes(p);
      return {
        ...a,
        palavras: a.palavras.filter(util),
        atuais: hoje,
        anteriores: antigos.map((nome) => {
          const n = nomesDe([nome]);
          return { nome, nomes: n.nomes, palavras: n.palavras.filter(util) };
        }),
      };
    }),
    ...ind.b.map(([ticker, nome]) =>
      alvo({ tipo: "bdr", ticker, nome }, [nome], [ticker], { negociada: true }),
    ),
    ...instituicoes
      .filter((i) => !RESERVADAS.has(i.id))
      .map((i) =>
        alvo({ tipo: "instituicao", nome: i.nome_curto }, [i.nome_curto, i.nome, ...(i.aliases ?? [])], [], {
          papeis: [...i.papeis],
        }),
      ),
  ];
  const porCodigo = new Map<string, Alvo[]>();
  const porCnpj = new Map<string, Alvo>();
  const porCvm = new Map<string, Alvo>();
  for (const a of alvos) {
    for (const c of a.codigos) porCodigo.set(c, [...(porCodigo.get(c) ?? []), a]);
    if (a.cnpj) porCnpj.set(a.cnpj, a);
    if (a.ent.tipo === "companhia") porCvm.set(a.ent.cvm, a);
  }
  return { alvos, porCodigo, porCnpj, porCvm };
}

/** Companhia ou BDR da página de detalhe aberta (/acoes/<cvm>/, /bdrs/<ticker>/); nas outras rotas, nenhum. */
export function entidadeDaRota(rota: string, r: Reconhecedor): Entidade | null {
  const acao = /^\/acoes\/(\d+)\/?$/.exec(rota);
  if (acao) return r.porCvm.get(acao[1])?.ent ?? null;
  const bdr = /^\/bdrs\/([A-Za-z0-9]+)\/?$/.exec(rota);
  if (bdr) return r.porCodigo.get(normalizar(bdr[1]))?.find((a) => a.ent.tipo === "bdr")?.ent ?? null;
  return null;
}

/** Mês passado aberto na tela pelo "Ver como em" (?em=AAAA-MM). */
export function mesDaTela(busca: string): string | null {
  const m = new URLSearchParams(busca).get("em");
  return m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : null;
}

// ------------------------------------------------------------------------------------------- filtros
export type Segmento = (typeof SEGMENTOS)[number];
export type CategoriaLiquidez = (typeof CATEGORIAS_LIQUIDEZ)[number];
export type GrupoBdr = "DRN" | "DRE" | "SPO";

export interface Filtros {
  segmento?: Segmento;
  tipoBdr?: GrupoBdr;
  liquidez?: CategoriaLiquidez;
  divergente?: boolean;
  semTicker?: boolean;
}

const FILTROS_SEGMENTO: [RegExp, Segmento][] = [
  [/\bnovo\s+mercado\b|\bnm\b/, "NM"],
  [/\bnivel\s+(?:2|dois|ii)\b|\bn2\b/, "N2"],
  [/\bnivel\s+(?:1|um|i)\b|\bn1\b/, "N1"],
  [/\bbovespa\s+mais\b/, "MP"],
  [/\bbalcao\s+nao\s+organizado\b/, "BN"],
  [/\bbalcao\s+organizado\b|\bsoma\b/, "SO"],
  [/\btradicional\b|\bsegmento\s+basico\b/, "B"],
];

const FILTROS_LIQUIDEZ: [RegExp, CategoriaLiquidez][] = [
  [/\bpresenca\s+alta\b/, "presenca_alta"],
  [/\bpresenca\s+media\b/, "presenca_media"],
  [/\bpresenca\s+baixa\b/, "presenca_baixa"],
  [/\bsem\s+negocios?\b/, "sem_negocios"],
  [/\blistage(?:m|ns)\s+recentes?\b|\blistad[ao]s?\s+recentemente\b/, "listagem_recente"],
  [/\bsem\s+cotac(?:ao|oes)\b/, "sem_cotacao_no_periodo"],
  [/\b(?:sem|nao\s+tem|nao\s+possuem?)\s+(?:ticker|codigo\s+de\s+negociacao)\b/, "sem_ticker"],
];

/**
 * Expressões que nunca são nomes: filtros ("presença alta" casaria com ALFA HOLDING), "vale a pena" (não é a
 * Vale) e saudações ("bom dia" casaria com BOMBRIL). Saem antes do reconhecimento de nomes.
 */
const NAO_NOMES: RegExp[] = [
  ...FILTROS_SEGMENTO.map(([re]) => re),
  ...FILTROS_LIQUIDEZ.map(([re]) => re),
  /\bnao\s+patrocinad\w*|\bpatrocinad\w*|\betfs?\b/,
  /\bvale\s+a\s+pena\b/,
  /\bbo[am]\s+(?:dia|tarde|noite)\b/,
];

const semNaoNomes = (t: string): string =>
  NAO_NOMES.reduce((s, re) => s.replace(new RegExp(re.source, "g"), " "), t);

export function extrairFiltros(t: string): Filtros {
  const f: Filtros = {};
  f.segmento = FILTROS_SEGMENTO.find(([re]) => re.test(t))?.[1];
  f.liquidez = FILTROS_LIQUIDEZ.find(([re]) => re.test(t))?.[1];
  if (/\bnao\s+patrocinad/.test(t)) f.tipoBdr = "DRN";
  else if (/\bpatrocinad/.test(t)) f.tipoBdr = "SPO";
  else if (/\betfs?\b/.test(t)) f.tipoBdr = "DRE";
  if (/\bdivergen|\bdiscord|\bnao\s+batem?\b/.test(t)) f.divergente = true;
  if (f.liquidez === "sem_ticker") {
    f.semTicker = true;
    f.liquidez = undefined;
  }
  for (const k of Object.keys(f) as (keyof Filtros)[]) if (f[k] === undefined) delete f[k];
  return f;
}

// ------------------------------------------------------------------------------------------- nomes
/** 0 código (ticker, CNPJ, código CVM) · 1 nome exato · 2 palavras pelo início · 3 aproximado. */
export interface Achado {
  alvos: Alvo[];
  nivel: number;
  /** Trecho da pergunta que casou. */
  trecho: string;
}

export interface Extraido {
  /** Pergunta normalizada (sem acentos, minúsculas, só letras, números e espaços). */
  texto: string;
  tempo: Tempo;
  filtros: Filtros;
  companhia?: Achado;
  bdr?: Achado;
  instituicao?: Achado;
  /** Algo com cara de ticker que não existe nos dados. */
  tickerDesconhecido?: string;
  /** Palavras de conteúdo que sobraram (para "Buscar «termo»"). */
  termo: string;
}

type Tipo = Entidade["tipo"];

/** Sozinhas, não identificam uma instituição ("qual banco escritura a Vale?"); num nome ("Banco Safra"), sim. */
const GENERICAS = new Set(["banco", "bancos", "corretora", "corretoras", "distribuidora", "ctvm", "dtvm"]);

function nivelDoTrecho(a: Alvo, trecho: string[]): number | null {
  const junto = trecho.join(" ");
  if (trecho.length === 1 && GENERICAS.has(junto) && a.ent.tipo === "instituicao") return null;
  if (a.nomes.includes(junto)) return 1;
  const uteis = trecho.filter((t) => !CONECTIVOS.has(t));
  if (!uteis.length) return null;
  if (uteis.every((t) => a.palavras.some((p) => p === t || (t.length >= 4 && p.startsWith(t))))) return 2;
  if (junto.replace(/ /g, "").length < 4) return null;
  const limite = (t: string) => (t.length >= 7 ? 2 : 1);
  // Erro de digitação quase nunca troca a primeira letra; sem esta regra, "eletrobras" casaria com "petrobras".
  const perto = (t: string, p: string) =>
    p[0] === t[0] &&
    (distancia(t, p, limite(t)) <= limite(t) ||
      (p.length > t.length && t.length >= 5 && distancia(t, p.slice(0, t.length), limite(t)) <= limite(t)));
  return uteis.every((t) => t.length >= 4 && a.palavras.some((p) => perto(t, p))) ? 3 : null;
}

/** Melhor achado de cada tipo: menor nível e, no mesmo nível, o trecho mais longo. */
function melhores(r: Reconhecedor, trechos: string[][]): Partial<Record<Tipo, Achado>> {
  const res: Partial<Record<Tipo, Achado & { tam: number }>> = {};
  for (const trecho of trechos) {
    const porTipo: Partial<Record<Tipo, { nivel: number; alvos: Alvo[] }>> = {};
    for (const a of r.alvos) {
      const n = nivelDoTrecho(a, trecho);
      if (n == null) continue;
      const atual = porTipo[a.ent.tipo];
      if (!atual || n < atual.nivel) porTipo[a.ent.tipo] = { nivel: n, alvos: [a] };
      else if (n === atual.nivel) atual.alvos.push(a);
    }
    for (const tipo of Object.keys(porTipo) as Tipo[]) {
      const novo = porTipo[tipo]!;
      const velho = res[tipo];
      if (!velho || novo.nivel < velho.nivel || (novo.nivel === velho.nivel && trecho.length > velho.tam))
        res[tipo] = { ...novo, trecho: trecho.join(" "), tam: trecho.length };
    }
  }
  return res;
}

/** Entre nomes igualmente parecidos, fica o que tem nome exato ou, nas companhias, a única negociada. */
function desempatar(a: Achado): Achado {
  if (a.alvos.length < 2) return a;
  // "pretobras": Petrobras pelo nome de hoje vence a Vibra pelo nome anterior (Petrobras Distribuidora).
  const deHoje = a.alvos.filter((x) => nomeAnteriorUsado({ ...a, alvos: [x] }) === null);
  if (deHoje.length && deHoje.length < a.alvos.length) a = { ...a, alvos: deHoje };
  if (a.alvos.length < 2) return a;
  const exatos = a.alvos.filter((x) => x.nomes.includes(a.trecho));
  if (exatos.length === 1) return { ...a, alvos: exatos };
  const negociadas = a.alvos.filter((x) => x.negociada);
  if (negociadas.length === 1 && a.alvos[0].ent.tipo === "companhia") return { ...a, alvos: negociadas };
  return a;
}

export function extrair(pergunta: string, r: Reconhecedor, hoje: string): Extraido {
  const { tempo, resto } = extrairTempo(pergunta, hoje);
  const texto = normalizar(pergunta);
  const filtros = extrairFiltros(` ${texto} `);
  const ex: Extraido = { texto, tempo, filtros, termo: "" };

  // Códigos: CNPJ (com ou sem pontuação), código CVM (só com a palavra "CVM") e tickers.
  const cru = semAcento(resto);
  const cnpj = new RegExp(CNPJ.source).exec(cru)?.[0].replace(/\D/g, "");
  const porCnpj = cnpj ? r.porCnpj.get(cnpj) : undefined;
  if (porCnpj) ex.companhia = { alvos: [porCnpj], nivel: 0, trecho: cnpj! };
  const cvm = /\bcvm\s*(?:n[o.º]*\s*)?(\d{2,6})\b|\bcodigo\s+(\d{2,6})\b/.exec(cru);
  const porCvm = cvm ? r.porCvm.get(cvm[1] ?? cvm[2]) : undefined;
  if (porCvm && !ex.companhia) ex.companhia = { alvos: [porCvm], nivel: 0, trecho: cvm![1] ?? cvm![2] };

  const tokens = semNaoNomes(` ${normalizar(resto.replace(CNPJ, " "))} `)
    .split(" ")
    .filter(Boolean);
  const usados = new Set<number>();
  tokens.forEach((t, i) => {
    if (!pareceTicker(t)) return;
    const achados = r.porCodigo.get(t);
    if (!achados) {
      if (!/^\d/.test(t)) ex.tickerDesconhecido ??= t.toUpperCase();
      return;
    }
    usados.add(i);
    for (const a of achados) {
      const tipo = a.ent.tipo;
      if (tipo === "instituicao") continue;
      const ent: Entidade = tipo === "companhia" ? { ...a.ent, ticker: t.toUpperCase() } : a.ent;
      if (!ex[tipo]) ex[tipo] = { alvos: [{ ...a, ent }], nivel: 0, trecho: t };
    }
  });

  // Nomes: trechos de até 5 palavras de conteúdo, que podem ter conectivos no meio.
  const conteudo = (t: string, i: number) =>
    !usados.has(i) && !VAZIAS.has(t) && !ehIntencao(t) && !/^\d+$/.test(t) && t.length >= 2;
  const trechos: string[][] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (!conteudo(tokens[i], i)) continue;
    for (let j = i; j < tokens.length && j < i + 5; j++) {
      if (j > i && !conteudo(tokens[j], j) && !CONECTIVOS.has(tokens[j])) break;
      if (conteudo(tokens[j], j)) trechos.push(tokens.slice(i, j + 1));
    }
  }
  // "b3" sozinho é a fonte (dados da B3), não o Banco B3.
  const validos = trechos.filter((t) => !(t.length === 1 && (t[0] === "b3" || t[0] === "cvm")));
  const achados = melhores(r, validos);
  // "desde quando o Bradesco escritura a Vale?": o nome da instituição também é de uma companhia; se houver outra
  // companhia na pergunta, é dela que se fala.
  const inst = achados.instituicao;
  if (inst && achados.companhia?.trecho === inst.trecho) {
    const palavrasInst = new Set(inst.trecho.split(" "));
    const outra = melhores(
      r,
      validos.filter((t) => !t.some((p) => palavrasInst.has(p))),
    ).companhia;
    if (outra) achados.companhia = outra;
  }
  for (const tipo of ["companhia", "bdr", "instituicao"] as const) {
    const a = achados[tipo];
    if (a && !ex[tipo]) ex[tipo] = desempatar({ alvos: a.alvos, nivel: a.nivel, trecho: a.trecho });
  }
  ex.termo = tokens.filter((t, i) => conteudo(t, i)).join(" ");
  return ex;
}

/** Nome anterior (FCA) pelo qual a companhia foi achada, quando o trecho da pergunta não casa com os nomes de hoje. */
export function nomeAnteriorUsado(a: Achado): string | null {
  const x = a.alvos.length === 1 ? a.alvos[0] : null;
  if (!x?.atuais || !x.anteriores || a.nivel === 0) return null;
  const trecho = a.trecho.split(" ");
  const hoje = nivelDoTrecho({ ...x, ...x.atuais }, trecho);
  if (hoje != null && hoje <= a.nivel) return null;
  const casou = x.anteriores.find((v) => {
    const n = nivelDoTrecho({ ...x, nomes: v.nomes, palavras: v.palavras }, trecho);
    return n != null && n <= a.nivel;
  });
  return casou?.nome ?? null;
}

/** Instituições de um achado que exercem o papel pedido (Banco B3 não é escriturador). */
export const comPapel = (a: Achado, papel: Papel): Alvo[] => a.alvos.filter((x) => x.papeis.includes(papel));
