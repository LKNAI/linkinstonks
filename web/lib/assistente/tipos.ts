// Tipos do assistente de perguntas. Tudo em lib/assistente é função pura: os dados chegam por `Dados`, que o
// navegador implementa com o cache de lib/data.ts e os testes, com os arquivos de data/public.
import type { TipoItem } from "@/lib/acompanhamento";
import type { IndiceBusca } from "@/lib/busca";
import type {
  Acao,
  Bdr,
  Evento,
  Instituicao,
  Meta,
  Passagem,
  PregoesIndice,
  PregoesMes,
  Relatorio,
  VolumeCompanhia,
} from "@/lib/schemas";
import type { IndiceSnapshots, SnapAcoes, SnapBdrs } from "@/lib/snapshots";

export type Categoria = "acoes" | "bdrs";

/** Linha do índice de BDRs de assistente.json: ticker, depositária, fonte (índices das listas), tipo e volume 24m. */
export type LinhaBdrIndice = [string, number, number, Bdr["tipo"], number];

export interface IndiceAssistente {
  relatorios: string[];
  bdrs: { depositarias: string[]; fontes: string[]; linhas: LinhaBdrIndice[] };
}

export interface ResumoLiquidez {
  meses: string[];
  mes_parcial: string | null;
  companhias: VolumeCompanhia[];
}

export interface DocBdrs {
  meses: string[];
  mes_parcial: string | null;
  bdrs: Bdr[];
}

/** Acesso aos arquivos publicados. Cada método corresponde a um arquivo (ou a um por mês) de /data. */
export interface Dados {
  meta(): Promise<Meta>;
  acoes(): Promise<Acao[]>;
  resumoLiquidez(): Promise<ResumoLiquidez>;
  bdrs(): Promise<DocBdrs>;
  historico(): Promise<Record<string, Passagem[]>>;
  instituicoes(): Promise<Instituicao[]>;
  eventos(): Promise<Evento[]>;
  indice(): Promise<IndiceAssistente>;
  /** search-index.json (nomes de companhias e BDRs, o mesmo índice da busca global). */
  busca(): Promise<IndiceBusca>;
  relatorio(mes: string): Promise<Relatorio>;
  pregoesIndice(categoria: Categoria): Promise<PregoesIndice>;
  pregoesMes(categoria: Categoria, mes: string): Promise<PregoesMes>;
  snapshots(): Promise<IndiceSnapshots>;
  snapAcoes(mes: string): Promise<SnapAcoes>;
  snapBdrs(mes: string): Promise<SnapBdrs>;
}

/** O arquivo publicado que cada método de `Dados` lê (para a mensagem de erro e para os testes). */
export const ARQUIVO_DE: Record<keyof Dados, (...a: string[]) => string> = {
  meta: () => "meta.json",
  acoes: () => "acoes.json",
  resumoLiquidez: () => "acoes_liquidez_resumo.json",
  bdrs: () => "bdrs.json",
  historico: () => "acoes_historico_escrituradores.json",
  instituicoes: () => "instituicoes.json",
  eventos: () => "eventos.json",
  indice: () => "assistente.json",
  busca: () => "search-index.json",
  relatorio: (mes) => `relatorios/${mes}.json`,
  pregoesIndice: (cat) => `pregoes/${cat}/indice.json`,
  pregoesMes: (cat, mes) => `pregoes/${cat}/${mes}.json`,
  snapshots: () => "snapshots/index.json",
  snapAcoes: (mes) => `snapshots/${mes}/acoes.json`,
  snapBdrs: (mes) => `snapshots/${mes}/bdrs.json`,
};

/** Nome do dado, para "Não foi possível carregar …". */
export const NOME_DO_DADO: Record<keyof Dados, string> = {
  meta: "a data das fontes",
  acoes: "a lista de companhias",
  resumoLiquidez: "o resumo de negociação das ações",
  bdrs: "a lista de BDRs",
  historico: "o histórico de escrituradores",
  instituicoes: "a lista de instituições",
  eventos: "as novidades",
  indice: "o índice do assistente",
  busca: "o índice de nomes",
  relatorio: "o relatório mensal",
  pregoesIndice: "o índice dos pregões",
  pregoesMes: "os pregões do mês",
  snapshots: "a lista de meses passados",
  snapAcoes: "a posição de ações do mês",
  snapBdrs: "a posição de BDRs do mês",
};

// ------------------------------------------------------------------------------------------- entidades
export type Entidade =
  | { tipo: "companhia"; cvm: string; nome: string; ticker?: string }
  | { tipo: "bdr"; ticker: string; nome: string }
  | { tipo: "instituicao"; nome: string };

// ------------------------------------------------------------------------------------------- consultas
export const IDS_CONSULTA = [
  "escriturador_companhia",
  "depositaria_bdr",
  "historico_escrituradores",
  "ranking_instituicoes",
  "lista_instituicao",
  "trocas_recentes",
  "liquidez_companhia",
  "negociacao_bdr",
  "fatos_do_dia",
  "relatorio_mensal",
  "posicao_mes_passado",
  "contagens",
  "atualizacao_fontes",
  "glossario",
  "ficha_companhia",
  "fora_do_escopo",
] as const;
export type IdConsulta = (typeof IDS_CONSULTA)[number];

export interface Pedido {
  id: IdConsulta;
  params: Record<string, unknown>;
}

// ------------------------------------------------------------------------------------------- respostas
export interface Link {
  rotulo: string;
  href: string;
}

export interface Par {
  chave: string;
  valor: string;
  mono?: boolean;
}

export interface Coluna {
  rotulo: string;
  numero?: boolean;
  mono?: boolean;
}

export interface Opcao {
  rotulo: string;
  detalhe?: string;
  pedido: Pedido;
}

export type Bloco =
  /** Fato principal, em destaque. `marca` é o nome curto de uma instituição (cor de marca). */
  | { tipo: "fato"; titulo?: string; valor: string; complemento?: string; marca?: string; mono?: boolean }
  | { tipo: "texto"; texto: string }
  | { tipo: "pares"; itens: Par[] }
  | { tipo: "tabela"; colunas: Coluna[]; linhas: { celulas: string[]; href?: string }[]; total: number }
  /** Série mensal (sparkline); `textos` são os valores já formatados, para leitores de tela e para copiar. */
  | { tipo: "serie"; titulo: string; rotulos: string[]; valores: number[]; textos: string[] }
  | { tipo: "lista"; titulo?: string; itens: { texto: string; href?: string }[]; vazio?: string }
  /** Incerteza ou limitação do dado, com link para a explicação. */
  | { tipo: "aviso"; texto: string; link?: Link }
  | { tipo: "escolha"; pergunta: string; opcoes: Opcao[] };

export interface Origem {
  /** Nomes legíveis das fontes (NOME_FONTE) ou do arquivo. */
  fontes: string[];
  /** Data de referência (AAAA-MM-DD ou AAAA-MM). */
  data: string | null;
  /** "dados de", "último pregão", "posição coletada em"… */
  rotulo: string;
}

export type TipoResposta = "resposta" | "escolha" | "nao_entendi" | "sem_dado" | "erro";

export interface Resposta {
  tipo: TipoResposta;
  consulta: IdConsulta | null;
  /** A resposta em linguagem natural, montada só com os campos que os blocos mostram. Com ela, os blocos viram
   * os detalhes (recolhidos no painel), menos avisos e escolhas, que seguem à vista. */
  frase?: string;
  blocos: Bloco[];
  origem: Origem | null;
  verNaTela: Link | null;
  /** Item que a estrela da "Minha lista" acompanha. */
  item: { tipo: TipoItem; chave: string; nome: string } | null;
  /** Perguntas sugeridas depois desta resposta. */
  sugestoes: string[];
  /** Entidade que a resposta tratou, para perguntas de seguimento. */
  entidade: Entidade | null;
  /** Termo que a busca global pode procurar ("Buscar «termo»"), quando não entendeu. */
  termoBusca?: string;
  /** Pedido que falhou ao carregar, para "tentar de novo". */
  repetir?: Pedido;
}

export interface ContextoExecucao {
  /** Hoje em Brasília (AAAA-MM-DD). */
  hoje: string;
}
