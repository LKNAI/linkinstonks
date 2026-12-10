// Estado da conversa: mensagens, contexto de seguimento e gravação em sessionStorage (a conversa não sai do
// navegador e some ao fechar a aba). Funções puras: o armazenamento chega como parâmetro.
import { executar } from "./consultas";
import { interpretar, type ContextoConversa, type Interpretacao } from "./intencoes";
import type { Reconhecedor } from "./entidades";
import { nova } from "./resposta";
import {
  NOME_DO_DADO,
  type ContextoExecucao,
  type Dados,
  type Entidade,
  type Pedido,
  type Resposta,
} from "./tipos";

export type Mensagem =
  { id: number; autor: "pessoa"; texto: string } | { id: number; autor: "assistente"; resposta: Resposta };

export interface Conversa {
  mensagens: Mensagem[];
  ultimo: Pedido | null;
  entidade: Entidade | null;
  proximo: number;
}

export const CONVERSA_VAZIA: Conversa = { mensagens: [], ultimo: null, entidade: null, proximo: 1 };
export const CHAVE_CONVERSA = "painelb3:assistente:conversa:v1";
export const CHAVE_ABERTO = "painelb3:assistente:aberto:v1";
export const MAX_MENSAGENS = 60;

type Leitor = Pick<Storage, "getItem">;
type Gravador = Pick<Storage, "setItem" | "removeItem">;

export function lerConversa(s: Leitor | null): Conversa {
  try {
    const v = JSON.parse(s?.getItem(CHAVE_CONVERSA) ?? "null") as Conversa | null;
    if (!v || !Array.isArray(v.mensagens) || typeof v.proximo !== "number") return CONVERSA_VAZIA;
    return v;
  } catch {
    return CONVERSA_VAZIA;
  }
}

/** Grava as últimas mensagens; sem armazenamento (modo privado, cota), a conversa segue só na memória. */
export function gravarConversa(s: Gravador | null, c: Conversa): void {
  try {
    if (!c.mensagens.length) s?.removeItem(CHAVE_CONVERSA);
    else s?.setItem(CHAVE_CONVERSA, JSON.stringify({ ...c, mensagens: c.mensagens.slice(-MAX_MENSAGENS) }));
  } catch {
    // sem armazenamento
  }
}

// ------------------------------------------------------------------------------------------- erros de carga
export class ErroDeCarga extends Error {
  constructor(public dado: string) {
    super(`Não foi possível carregar ${dado}.`);
  }
}

/** Envolve os dados para que uma falha diga qual dado não carregou. */
export function rotularErros(d: Dados): Dados {
  const r = {} as Record<keyof Dados, unknown>;
  for (const k of Object.keys(NOME_DO_DADO) as (keyof Dados)[]) {
    r[k] = (...a: string[]) =>
      (d[k] as (...x: string[]) => Promise<unknown>)(...a).catch(() => {
        throw new ErroDeCarga(NOME_DO_DADO[k]);
      });
  }
  return r as unknown as Dados;
}

export async function executarPedido(pedido: Pedido, d: Dados, ctx: ContextoExecucao): Promise<Resposta> {
  try {
    return await executar(pedido, rotularErros(d), ctx);
  } catch (e) {
    const carga = e instanceof ErroDeCarga;
    return nova({
      tipo: "erro",
      consulta: pedido.id,
      blocos: [
        {
          tipo: "texto",
          texto: carga
            ? `${e.message} A resposta não foi montada; tente de novo.`
            : "Não foi possível montar a resposta. Tente de novo.",
        },
      ],
      repetir: pedido,
    });
  }
}

export function respostaDaInterpretacao(i: Exclude<Interpretacao, { tipo: "pedido" }>): Resposta {
  if (i.tipo === "escolha")
    return nova({ tipo: "escolha", blocos: [{ tipo: "escolha", pergunta: i.pergunta, opcoes: i.opcoes }] });
  return nova({
    tipo: "nao_entendi",
    blocos: [{ tipo: "texto", texto: i.mensagem }],
    sugestoes: i.sugestoes,
    termoBusca: i.termo,
  });
}

export interface Ambiente {
  reconhecedor: Reconhecedor;
  dados: Dados;
  hoje: string;
  /** Página aberta: rota, item e mês passado. */
  pagina: Pick<ContextoConversa, "pagina" | "mesEm" | "rota">;
}

/** Uma pergunta escrita ou um pedido pronto (opção de escolha, sugestão, "tentar de novo"). */
export type Entrada = { texto: string } | { pedido: Pedido; rotulo: string };

/** Acrescenta a pergunta e a resposta à conversa e atualiza o contexto de seguimento. */
export async function perguntar(c: Conversa, entrada: Entrada, amb: Ambiente): Promise<Conversa> {
  const texto = "texto" in entrada ? entrada.texto.trim() : entrada.rotulo;
  let resposta: Resposta;
  let pedido: Pedido | null = null;
  if ("pedido" in entrada) pedido = entrada.pedido;
  else {
    const i = interpretar(
      texto,
      amb.reconhecedor,
      { ...amb.pagina, ultimo: c.ultimo, entidade: c.entidade },
      amb.hoje,
    );
    if (i.tipo === "pedido") pedido = i.pedido;
    else resposta = respostaDaInterpretacao(i);
  }
  if (pedido) resposta = await executarPedido(pedido, amb.dados, { hoje: amb.hoje });
  const r = resposta!;
  const respondeu = r.tipo === "resposta" || r.tipo === "sem_dado";
  return {
    mensagens: [
      ...c.mensagens,
      { id: c.proximo, autor: "pessoa", texto },
      { id: c.proximo + 1, autor: "assistente", resposta: r },
    ],
    ultimo: respondeu && pedido ? pedido : c.ultimo,
    entidade: r.entidade ?? c.entidade,
    proximo: c.proximo + 2,
  };
}
