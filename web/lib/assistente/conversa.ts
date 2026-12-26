// Estado da conversa: mensagens, contexto de seguimento e gravação em sessionStorage (a conversa não sai do
// navegador e some ao fechar a aba). Funções puras: o armazenamento chega como parâmetro.
import { rotuloMes } from "@/lib/format";
import { executar } from "./consultas";
import { plural } from "./consultas/comum";
import { contagemDoPapel } from "./consultas/ranking-instituicoes";
import { corrigirIntencoes, interpretar, type ContextoConversa, type Interpretacao } from "./intencoes";
import { extrair, nomeAnteriorUsado, type Reconhecedor } from "./entidades";
import { nova } from "./resposta";
import { extrairTempo } from "./texto";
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
export { CHAVE_ABERTO } from "./aberto";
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

type Escolha = Extract<Interpretacao, { tipo: "escolha" }>;

/** Nas opções de instituição, o número de companhias ou de BDRs de hoje ajuda a escolher ("Itaú Corretora · 177"). */
export async function comContagens(i: Escolha, d: Dados): Promise<Escolha> {
  const papeis = i.opcoes.map((o) =>
    typeof o.pedido.params.instituicao !== "string"
      ? null
      : o.pedido.params.papel === "depositaria"
        ? ("depositaria" as const)
        : ("escriturador" as const),
  );
  // Num mês passado, a contagem de hoje confundiria: as opções ficam sem número.
  if (papeis.some((p) => p === null) || i.opcoes.some((o) => o.pedido.params.mes)) return i;
  try {
    const contagens = new Map<string, Map<string, number>>();
    for (const p of new Set(papeis)) contagens.set(p!, new Map(await contagemDoPapel(p!, d)));
    return {
      ...i,
      opcoes: i.opcoes.map((o, k) => {
        const n = contagens.get(papeis[k]!)!.get(o.pedido.params.instituicao as string) ?? 0;
        return {
          ...o,
          detalhe:
            papeis[k] === "escriturador" ? plural(n, "companhia", "companhias") : plural(n, "BDR", "BDRs"),
        };
      }),
    };
  } catch {
    return i; // sem a contagem, as opções continuam valendo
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
    else resposta = respostaDaInterpretacao(i.tipo === "escolha" ? await comContagens(i, amb.dados) : i);
  }
  if (pedido) resposta = await executarPedido(pedido, amb.dados, { hoje: amb.hoje });
  const ent = resposta!.entidade;
  if ("texto" in entrada && ent?.tipo === "companhia" && resposta!.tipo !== "erro") {
    // Achada por um nome anterior ("Eletrobras"): a resposta diz o nome de hoje antes de tudo.
    const achado = extrair(corrigirIntencoes(entrada.texto), amb.reconhecedor, amb.hoje).companhia;
    const anterior =
      achado?.alvos[0].ent.tipo === "companhia" && achado.alvos[0].ent.cvm === ent.cvm
        ? nomeAnteriorUsado(achado)
        : null;
    if (anterior)
      resposta = {
        ...resposta!,
        blocos: [
          { tipo: "aviso", texto: `${anterior} é um nome anterior (FCA da CVM). Hoje: ${ent.nome}.` },
          ...resposta!.blocos,
        ],
      };
  }
  const mesEm = amb.pagina.mesEm;
  if (
    pedido?.params.mes === mesEm &&
    mesEm &&
    "texto" in entrada &&
    !Object.keys(extrairTempo(entrada.texto, amb.hoje).tempo).length &&
    resposta!.tipo === "resposta"
  )
    // O mês veio da tela, não da pergunta: a resposta diz isso antes de tudo.
    resposta = {
      ...resposta!,
      blocos: [
        { tipo: "aviso", texto: `Posição de ${rotuloMes(mesEm)}, o mês aberto em «Ver como em».` },
        ...resposta!.blocos,
      ],
    };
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
