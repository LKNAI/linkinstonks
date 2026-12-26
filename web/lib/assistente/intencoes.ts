// Da pergunta ao pedido: palavras de intenção + entidades + contexto da conversa → { consulta, params }, uma
// escolha (entidade ambígua) ou "não entendi". Regras fixas, sem modelo de linguagem: a mesma pergunta, no mesmo
// contexto, sempre dá o mesmo pedido.
import { distancia } from "@/lib/busca";
import { semAcento } from "./texto";
import {
  comPapel,
  extrair,
  type Achado,
  type Alvo,
  type Extraido,
  type Papel,
  type Reconhecedor,
} from "./entidades";
import { verbeteDe } from "./glossario";
import { MOTIVOS } from "./consultas/fora-do-escopo";
import { parecidas } from "./sugestoes";
import type { Entidade, IdConsulta, Opcao, Pedido } from "./tipos";

export interface ContextoConversa {
  /** Companhia ou BDR da página aberta (/acoes/<cvm>/, /bdrs/<ticker>/). */
  pagina: Entidade | null;
  /** Mês passado aberto na tela (?em=AAAA-MM). */
  mesEm: string | null;
  /** Último pedido respondido e a entidade dele, para as perguntas de seguimento. */
  ultimo: Pedido | null;
  entidade: Entidade | null;
  /** Rota atual, para as sugestões. */
  rota: string;
}

export const CONTEXTO_VAZIO: ContextoConversa = {
  pagina: null,
  mesEm: null,
  ultimo: null,
  entidade: null,
  rota: "/",
};

export type Interpretacao =
  | { tipo: "pedido"; pedido: Pedido }
  | { tipo: "escolha"; pergunta: string; opcoes: Opcao[] }
  | { tipo: "nao_entendi"; mensagem: string; termo: string; sugestoes: string[] };

// ------------------------------------------------------------------------------------------- gatilhos
const G = {
  escritur: /\bescritur|\bcuida\s+d[aoe]s?\s+acoes\b/,
  passado: /\bescriturav|\bera\b|\beram\b|\bestava\b|\btinha\b|\bcomo\s+estava\b/,
  deposit: /\bdepositari|\bcustodi|\bemite\b|\bemissora?\s+do\s+bdr\b/,
  historico:
    /\bhistoric|\bao\s+longo\b|\btrocou\b|\btrocaram\b|\bja\s+(teve|trocou|mudou)\b|\banterior(es)?\b|\bpassagens?\b|\bmudou\b|\bdesde\s+quando\b|\bantes\b|\bquantas\s+vezes\b/,
  ranking:
    /\branking\b|\btop\b|\bmais\s+(?:companhias|empresas|bdrs)\b|\bmaiores\b|\bmaior\s+(escriturador|depositaria)\b|\blider|\bparticipac|\bmarket\s+share\b|\bprincipais\b/,
  quantos: /\bquant[oa]s\b|\bnumero\s+de\b|\btotal\s+de\b|\bcontagem\b/,
  lista: /\bquais\b|\blist[ae]\b|\blistar\b|\bmostr|\brelacao\s+d/,
  trocas:
    /\btrocas?\b|\bnovidades?\b|\beventos?\b|\bganhou\b|\bperdeu\b|\bconquist|\bmudancas?\b|\bo\s+que\s+mudou\b/,
  ganhou: /\bganhou\b|\bganharam\b|\bconquist|\bentrou\b|\bassumiu\b/,
  perdeu: /\bperdeu\b|\bperderam\b|\bsaiu\b|\bdeixou\b/,
  liquidez:
    /\bliquid|\bnegociad|\bnegocia\b|\bpresenc|\bticket\b|\bvolume\b|\bnegocios\b|\btodo\s+dia\b|\btodos\s+os\s+dias\b|\bnegociacao\b|\bnegociam\b/,
  preco: /\bprec[oa]s?\b|\bcotac|\bfaixa\b|\bvale\s+quanto\b|\bcusta\b/,
  pregao:
    /\bpregao\b|\bfech|\babert|\babriu\b|\bmaxim|\bminim|\bvariac|\bsubiu\b|\bcaiu\b|\bsessao\b|\bmaior\s+(alta|queda|volume)\b|\bmais\s+(subiu|caiu)\b/,
  relatorio: /\brelatorio|\bresumo\b|\bboletim\b/,
  atualiz:
    /\batualiz|\bcoleta|\bdesatualiz|\bde\s+quando\s+sao\b|\bsao\s+de\s+quando\b|\bdata\s+dos\s+dados\b|\bfontes?\b|\bstatus\b|\bem\s+dia\b/,
  glossario:
    /\bo\s+que\s+(e|eh|sao|significa|quer\s+dizer)\b|\bsignific|\bdefin|\bexplic|\bcomo\s+(e|eh)\s+calculad|\bglossario\b|\bpara\s+que\s+serve\b/,
  ficha:
    /\bcnpj\b|\bcodigo\s+cvm\b|\bsegmento\b|\bsetor\b|\brazao\s+social\b|\btickers?\b|\bcodigos?\s+de\s+negociacao\b|\blistad|\blistagem\b|\bsituacao\b|\bregistro\b|\bcadastro\b/,
  /** "me fala da Vale", "informações da Petrobras": a ficha da companhia. */
  geral: /\bfal[ae]\s+(?:d[aoe]s?|sobre)\b|\binformac(?:ao|oes)\b|\bdetalhes\b|\bresumo\s+d[ao]\b/,
  bdrs: /\bbdrs?\b/,
  companhias: /\bcompanhias?\b|\bempresas?\b|\bacoes\b|\bemissoras?\b/,
  /** Plural de companhia ou BDR: "BDRs do Bradesco" é um pedido sobre a instituição; "ações do Bradesco", não. */
  plural: /\bcompanhias\b|\bempresas\b|\bbdrs\b/,
  demonstrativo: /\b(?:est[ea]|dest[ea]|nest[ea])\b/,
  /** "esta empresa", "deste BDR", "ela": o ativo da página ou da conversa (e não "neste mês"). */
  doContexto:
    /\b(?:est[ea]|dest[ea]|nest[ea]|ess[ea]|dess[ea]|ness[ea])\s+(?:empresa|companhia|bdr|acao|ativo|papel)\b|\b(?:ela|dela)\b/,
  seguimento: /^e\s|^e$|^(?:tambem|e\s+quanto|e\s+sobre)\b/,
};

const FORA: [RegExp, (typeof MOTIVOS)[number]][] = [
  [
    /\bcompra\s+e\s+(?:a\s+)?venda\b|\bquem\s+(?:comprou|vendeu)\b|\bcompradores?\b|\bvendedores?\b|\bagressor|\bvolume\s+de\s+(?:compra|venda)\b/,
    "compra_venda",
  ],
  [
    /\bdevo\b|\bdeveria\b|\bvale\s+a\s+pena\b|\brecomend|\bcomprar\b|\bvender\b|\binvestir\b|\bboa\s+compra\b|\bbom\s+investimento\b|\bonde\s+aplicar\b/,
    "recomendacao",
  ],
  [/\bdividend|\bprovent|\bjcp\b|\bjuros\s+sobre\s+capital|\byield\b|\brendimentos?\b/, "proventos"],
  [
    /\blucro|\bbalanco|\breceita\b|\bebitda\b|\bdivida\b|\bfaturamento\b|\bresultados?\s+trimestra|\bvaluation\b/,
    "financeiro",
  ],
  [
    /\btempo\s+real\b|\bintraday\b|\bao\s+vivo\b|\b(?:cotacao|preco)\s+(?:de\s+)?agora\b|\bneste\s+momento\b/,
    "tempo_real",
  ],
  [
    /\bvai\s+(?:subir|cair|valorizar|desvalorizar)\b|\bprevis|\bprojec|\bpreco\s+alvo\b|\bamanha\b/,
    "previsao",
  ],
  [
    /\bdolar\b|\beuro\b|\bcambio\b|\bbitcoin\b|\bcripto|\bibovespa\b|\bselic\b|\bcdi\b|\bjuros\b|\bfundos?\s+imobiliario|\bfiis?\b|\btesouro\s+direto\b/,
    "outros_mercados",
  ],
];

const CAMPOS_FICHA: [RegExp, string][] = [
  [/\bcnpj\b/, "cnpj"],
  [/\bcodigo\s+(?:cvm|da\s+cvm)\b/, "codigo_cvm"],
  [/\bsegmento\b/, "segmento"],
  [/\bsetor\b/, "setor"],
  [/\blistad|\blistagem\b/, "listagem"],
  [/\btickers?\b|\bcodigos?\s+de\s+negociacao\b/, "tickers"],
  [/\bsituacao\b|\bregistro\b/, "situacao"],
  [/\brazao\s+social\b/, "razao"],
];

/** Consultas equivalentes quando um seguimento troca companhia por BDR ("e o AAPL34?") ou o contrário. */
const PARA_COMPANHIA: Partial<Record<IdConsulta, IdConsulta>> = {
  depositaria_bdr: "escriturador_companhia",
  negociacao_bdr: "liquidez_companhia",
};
const PARA_BDR: Partial<Record<IdConsulta, IdConsulta>> = {
  escriturador_companhia: "depositaria_bdr",
  historico_escrituradores: "depositaria_bdr",
  ficha_companhia: "depositaria_bdr",
  liquidez_companhia: "negociacao_bdr",
};

// ------------------------------------------------------------------------------------------- planos
type Precisa = "companhia" | "bdr" | "papel" | "instituicao" | null;

interface Plano {
  /** Nenhuma palavra pediu esta consulta: é o padrão para um nome sozinho ("Petrobras"). */
  padrao?: boolean;
  id: IdConsulta;
  precisa: Precisa;
  params: Record<string, unknown>;
  /** Papel da instituição (escriturador ou depositária), quando o plano pede uma. */
  papel?: Papel;
}

const semIndefinidos = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ""));

/** Parâmetros que dependem da entidade escolhida. */
function paramsDaEntidade(plano: Plano, e: Entidade, r: Reconhecedor): Pedido | null {
  const p = plano.params;
  const id = plano.id;
  if (e.tipo === "instituicao") return { id, params: semIndefinidos({ ...p, instituicao: e.nome }) };
  if (e.tipo === "companhia") {
    const destino = PARA_COMPANHIA[id] ?? id;
    switch (destino) {
      case "fatos_do_dia": {
        const tickers = e.ticker
          ? [e.ticker]
          : (r.porCvm.get(e.cvm)?.codigos ?? []).map((t) => t.toUpperCase());
        if (!tickers.length) return null;
        return {
          id: destino,
          params: semIndefinidos({ ...p, categoria: "acoes", tickers, cvm: e.cvm, nome: e.nome }),
        };
      }
      case "posicao_mes_passado":
        return { id: destino, params: semIndefinidos({ ...p, papel: "escriturador", cvm: e.cvm }) };
      case "fora_do_escopo":
        return { id: destino, params: semIndefinidos({ ...p, cvm: e.cvm, nome: e.nome, ticker: e.ticker }) };
      case "liquidez_companhia":
        return {
          id: destino,
          params: semIndefinidos({ cvm: e.cvm, janela: p.janela === "24m" ? undefined : p.janela }),
        };
      case "ficha_companhia":
        return { id: destino, params: semIndefinidos({ cvm: e.cvm, campo: p.campo }) };
      case "escriturador_companhia":
      case "historico_escrituradores":
        return { id: destino, params: { cvm: e.cvm } };
      default:
        return { id: "escriturador_companhia", params: { cvm: e.cvm } };
    }
  }
  const destino = PARA_BDR[id] ?? id;
  switch (destino) {
    case "fatos_do_dia":
      return {
        id: destino,
        params: semIndefinidos({ ...p, categoria: "bdrs", tickers: [e.ticker], nome: e.nome }),
      };
    case "posicao_mes_passado":
      return { id: destino, params: semIndefinidos({ ...p, papel: "depositaria", ticker: e.ticker }) };
    case "fora_do_escopo":
      return { id: destino, params: semIndefinidos({ ...p, ticker: e.ticker, nome: e.nome }) };
    case "negociacao_bdr":
    case "depositaria_bdr":
      return { id: destino, params: { ticker: e.ticker } };
    default:
      return { id: "depositaria_bdr", params: { ticker: e.ticker } };
  }
}

const NOME_TIPO: Record<Entidade["tipo"], [string, string]> = {
  companhia: ["companhia", "Qual destas companhias?"],
  bdr: ["BDR", "Qual destes BDRs?"],
  instituicao: ["instituição", "Qual destas instituições?"],
};

function opcaoDe(a: Alvo, plano: Plano, r: Reconhecedor): Opcao | null {
  const pedido = paramsDaEntidade(plano, a.ent, r);
  if (!pedido) return null;
  const detalhe =
    a.ent.tipo === "companhia"
      ? a.codigos.slice(0, 3).join(" ").toUpperCase() || "sem código de negociação"
      : a.ent.tipo === "bdr"
        ? a.nomes[0]
        : undefined;
  return { rotulo: a.ent.tipo === "bdr" ? a.ent.ticker : a.ent.nome, detalhe, pedido };
}

// ------------------------------------------------------------------------------------------- contexto
function entidadeDoContexto(ctx: ContextoConversa, texto: string, aceita: Precisa): Entidade | null {
  const ok = (e: Entidade | null): e is Entidade =>
    !!e &&
    (aceita === e.tipo ||
      (aceita === "papel" && (e.tipo === "companhia" || e.tipo === "bdr")) ||
      aceita === null);
  const ordem = G.demonstrativo.test(texto) ? [ctx.pagina, ctx.entidade] : [ctx.entidade, ctx.pagina];
  return ordem.find(ok) ?? null;
}

/**
 * Com um mês passado aberto na tela (?em=AAAA-MM), uma pergunta sobre a posição (quem escritura, depositária,
 * ranking) sem data própria vale para esse mês. Liquidez, pregões, trocas e histórico seguem sem mês.
 */
function comMesDaTela(ex: Extraido, mesEm: string | null, mesAtual: string): Extraido {
  const { tempo } = ex;
  const t = ` ${ex.texto} `;
  if (!mesEm || mesEm >= mesAtual) return ex;
  if (tempo.mes || tempo.ano || tempo.data || tempo.ultimoPregao || tempo.janela) return ex;
  if (!G.escritur.test(t) && !G.deposit.test(t) && !G.ranking.test(t)) return ex;
  if (
    [G.historico, G.trocas, G.liquidez, G.preco, G.pregao, G.atualiz, G.relatorio, G.glossario].some((re) =>
      re.test(t),
    )
  )
    return ex;
  return { ...ex, tempo: { ...tempo, mes: mesEm } };
}

// ------------------------------------------------------------------------------------------- decisão
function papelDaPergunta(t: string, ex: Extraido): Papel | null {
  if (G.deposit.test(t) || G.bdrs.test(t) || ex.filtros.tipoBdr) return "depositaria";
  if (G.escritur.test(t) || G.companhias.test(t) || ex.filtros.segmento || ex.filtros.liquidez)
    return "escriturador";
  return null;
}

function criterioDosFatos(t: string, ex: Extraido): string | undefined {
  if (/\bmaior\s+volume\b|\bmais\s+negociad/.test(t)) return "maior_volume";
  if (/\bmaior\s+alta\b|\bmais\s+subiu\b|\bsubiu\s+mais\b/.test(t)) return "maior_alta";
  if (/\bmaior\s+queda\b|\bmais\s+caiu\b|\bcaiu\s+mais\b/.test(t)) return "maior_queda";
  if (ex.tempo.data) return "data";
  return undefined;
}

/** Plano para perguntas sobre uma companhia ou um BDR. */
function planoDeAtivo(t: string, ex: Extraido, mesAtual: string): Plano {
  const { tempo } = ex;
  const passado =
    !!tempo.mes &&
    tempo.mes < mesAtual &&
    !G.pregao.test(t) &&
    !G.liquidez.test(t) &&
    !criterioDosFatos(t, ex);
  const anoPassado = !!tempo.ano && !tempo.mes && tempo.ano < mesAtual.slice(0, 4);
  if (
    (G.passado.test(t) && (tempo.mes || tempo.ano)) ||
    ((passado || anoPassado) && (G.escritur.test(t) || G.deposit.test(t)))
  )
    return {
      id: "posicao_mes_passado",
      precisa: "papel",
      params: { mes: tempo.mes ?? `${tempo.ano}-12` },
    };
  const crit = criterioDosFatos(t, ex);
  if (G.pregao.test(t) || tempo.data || tempo.ultimoPregao || crit)
    return {
      id: "fatos_do_dia",
      precisa: "papel",
      params: { criterio: crit, data: tempo.data, mes: crit && crit !== "data" ? tempo.mes : undefined },
    };
  const campo = CAMPOS_FICHA.find(([re]) => re.test(t))?.[1];
  // "escriturador do CNPJ …": o CNPJ identifica a companhia, não é o campo pedido. "Código de negociação" é o ticker.
  if (campo && (campo === "tickers" || !G.liquidez.test(t)) && !G.escritur.test(t) && !G.deposit.test(t))
    return { id: "ficha_companhia", precisa: "companhia", params: { campo } };
  if ((G.historico.test(t) || /\bescrituradores\b/.test(t)) && !G.deposit.test(t))
    return { id: "historico_escrituradores", precisa: "companhia", params: {} };
  if (G.liquidez.test(t) || G.preco.test(t))
    return { id: "liquidez_companhia", precisa: "papel", params: { janela: tempo.janela } };
  if (G.deposit.test(t)) return { id: "depositaria_bdr", precisa: "papel", params: {} };
  if (G.glossario.test(t) || G.geral.test(t))
    return { id: "ficha_companhia", precisa: "companhia", params: {} };
  return { id: "escriturador_companhia", precisa: "papel", params: {}, padrao: !G.escritur.test(t) };
}

/** Plano para perguntas sobre uma instituição. */
function planoDeInstituicao(t: string, ex: Extraido, mesAtual: string): Plano {
  const { tempo, filtros } = ex;
  const papel = papelDaPergunta(t, ex) ?? undefined;
  if (G.trocas.test(t) || (G.historico.test(t) && !tempo.mes))
    return {
      id: "trocas_recentes",
      precisa: "instituicao",
      papel,
      params: {
        papel,
        mes: tempo.mes,
        ano: tempo.mes ? undefined : tempo.ano,
        sentido: G.ganhou.test(t) ? "ganhou" : G.perdeu.test(t) ? "perdeu" : undefined,
      },
    };
  if ((tempo.mes && tempo.mes < mesAtual) || (G.passado.test(t) && tempo.ano))
    return {
      id: "posicao_mes_passado",
      precisa: "instituicao",
      papel,
      params: { mes: tempo.mes ?? `${tempo.ano}-12`, papel },
    };
  if (G.lista.test(t) || (G.plural.test(t) && !G.quantos.test(t) && !G.ranking.test(t)))
    return {
      id: "lista_instituicao",
      precisa: "instituicao",
      papel,
      params: { papel, segmento: filtros.segmento, liquidez: filtros.liquidez, tipoBdr: filtros.tipoBdr },
    };
  return {
    id: "ranking_instituicoes",
    precisa: "instituicao",
    papel,
    params: { papel, segmento: filtros.segmento, tipoBdr: filtros.tipoBdr },
  };
}

/** Plano para perguntas sem companhia, BDR nem instituição. */
function planoSemEntidade(t: string, ex: Extraido, mesAtual: string, ctx: ContextoConversa): Plano | null {
  const { tempo, filtros } = ex;
  const papel = papelDaPergunta(t, ex);
  if (
    G.relatorio.test(t) ||
    (G.liquidez.test(t) && /\bvolume\b/.test(t) && tempo.mes && !ctx.entidade && !ctx.pagina)
  )
    return {
      id: "relatorio_mensal",
      precisa: null,
      params: {
        mes: tempo.mes,
        foco: /\bvolume\b/.test(t)
          ? G.bdrs.test(t)
            ? "volume_bdrs"
            : G.companhias.test(t)
              ? "volume_acoes"
              : undefined
          : undefined,
      },
    };
  if (G.atualiz.test(t) && !G.trocas.test(t))
    return {
      id: "atualizacao_fontes",
      precisa: null,
      params: { fonte: /\bcvm\b/.test(t) ? "cvm" : /\bb3\b/.test(t) ? "b3" : undefined },
    };
  if (G.trocas.test(t) || (G.historico.test(t) && (tempo.mes || tempo.ano) && !G.passado.test(t)))
    return {
      id: "trocas_recentes",
      precisa: null,
      params: { papel: papel ?? undefined, mes: tempo.mes, ano: tempo.mes ? undefined : tempo.ano },
    };
  const mesPassado =
    tempo.mes && tempo.mes < mesAtual ? tempo.mes : tempo.ano && G.passado.test(t) ? `${tempo.ano}-12` : null;
  if (mesPassado && (papel || G.passado.test(t) || G.ranking.test(t)))
    return {
      id: "posicao_mes_passado",
      precisa: null,
      params: { mes: mesPassado, papel: papel ?? "escriturador" },
    };
  if (
    G.ranking.test(t) ||
    (G.quantos.test(t) && (G.escritur.test(t) || G.deposit.test(t)) && !filtros.segmento && !filtros.tipoBdr)
  )
    return {
      id: "ranking_instituicoes",
      precisa: null,
      params: { papel: papel ?? "escriturador", segmento: filtros.segmento, tipoBdr: filtros.tipoBdr },
    };
  if (G.quantos.test(t) || ((G.lista.test(t) || G.plural.test(t)) && Object.keys(filtros).length))
    return {
      id: "contagens",
      precisa: null,
      params: {
        dataset: G.bdrs.test(t) || filtros.tipoBdr ? "bdrs" : "acoes",
        segmento: filtros.segmento,
        liquidez: filtros.liquidez,
        divergente: filtros.divergente,
        semTicker: filtros.semTicker,
        tipoBdr: filtros.tipoBdr,
      },
    };
  if (tempo.ultimoPregao && !entidadeDoContexto(ctx, t, "papel"))
    return { id: "atualizacao_fontes", precisa: null, params: {} };
  return null;
}

function temGatilho(t: string): boolean {
  const chaves: (keyof typeof G)[] = [
    "escritur",
    "deposit",
    "historico",
    "ranking",
    "quantos",
    "lista",
    "trocas",
    "liquidez",
    "preco",
    "pregao",
    "relatorio",
    "atualiz",
    "glossario",
    "ficha",
    "geral",
  ];
  return chaves.some((k) => G[k].test(t));
}

/** Achado de companhia ou BDR na pergunta; com os dois, o de nível melhor (o BDR, se a pergunta fala em BDR). */
function ativoDoTexto(ex: Extraido, t: string): Achado | undefined {
  const { companhia: c, bdr: b } = ex;
  if (c && b) {
    if (G.bdrs.test(t) || G.deposit.test(t)) return b;
    return b.nivel < c.nivel ? b : c;
  }
  return c ?? b;
}

/** A instituição é o assunto (e não a companhia de mesmo nome, como Bradesco ou BTG Pactual)? */
function falaDeInstituicao(t: string, ex: Extraido): boolean {
  if (!ex.instituicao) return false;
  const pedeInst =
    G.quantos.test(t) ||
    G.ranking.test(t) ||
    G.lista.test(t) ||
    G.trocas.test(t) ||
    (G.escritur.test(t) && G.companhias.test(t)) ||
    (G.deposit.test(t) && G.bdrs.test(t));
  const ativo = ativoDoTexto(ex, t);
  if (!ativo) return true;
  if (G.plural.test(t) && ex.instituicao.trecho === ativo.trecho) return true;
  // "quais os tickers do Itaú Unibanco?": campos de cadastro são da companhia.
  if (ativo.alvos[0].ent.tipo === "companhia" && CAMPOS_FICHA.some(([re]) => re.test(t))) return false;
  if (pedeInst) return true;
  // "quem escritura o Bradesco?": o mesmo nome vale pela companhia.
  return ex.instituicao.nivel < ativo.nivel && ex.instituicao.trecho !== ativo.trecho;
}

function resolver(
  plano: Plano,
  achado: Achado | undefined,
  entCtx: Entidade | null,
  r: Reconhecedor,
): Interpretacao | null {
  if (achado) {
    let alvos = achado.alvos;
    if (plano.precisa === "instituicao" && plano.papel) {
      const comP = comPapel(achado, plano.papel);
      if (comP.length) alvos = comP;
    }
    if (alvos.length === 1) {
      const pedido = paramsDaEntidade(plano, alvos[0].ent, r);
      return pedido ? { tipo: "pedido", pedido } : null;
    }
    const opcoes = alvos
      .slice(0, 6)
      .map((a) => opcaoDe(a, plano, r))
      .filter((o): o is Opcao => !!o);
    if (opcoes.length === 1) return { tipo: "pedido", pedido: opcoes[0].pedido };
    return { tipo: "escolha", pergunta: NOME_TIPO[alvos[0].ent.tipo][1], opcoes };
  }
  if (entCtx) {
    const pedido = paramsDaEntidade(plano, entCtx, r);
    return pedido ? { tipo: "pedido", pedido } : null;
  }
  return null;
}

/** Papel padrão de uma instituição sem papel na pergunta: escriturador, se ela for um. */
function completarPapel(i: Interpretacao, r: Reconhecedor): Interpretacao {
  const ajustar = (p: Pedido): Pedido => {
    if (!("instituicao" in p.params) || p.params.papel) return p;
    const alvo = r.alvos.find((a) => a.ent.tipo === "instituicao" && a.ent.nome === p.params.instituicao);
    const papel = alvo && !alvo.papeis.includes("escriturador") ? "depositaria" : "escriturador";
    return p.id === "trocas_recentes" ? p : { ...p, params: { ...p.params, papel } };
  };
  if (i.tipo === "pedido") return { ...i, pedido: ajustar(i.pedido) };
  if (i.tipo === "escolha")
    return { ...i, opcoes: i.opcoes.map((o) => ({ ...o, pedido: ajustar(o.pedido) })) };
  return i;
}

/** Palavras de intenção longas que aceitam erro de digitação ("escritorador", "depositaira"). */
const INTENCOES_LONGAS = [
  "escriturador",
  "escrituradores",
  "escriturada",
  "escritura",
  "depositaria",
  "depositarias",
  "historico",
  "liquidez",
  "relatorio",
  "negociacao",
];

/** Corrige erro de digitação nas palavras de intenção, antes de tudo (os nomes têm a própria tolerância). */
export function corrigirIntencoes(pergunta: string): string {
  return pergunta.replace(/\p{L}+/gu, (w) => {
    const n = semAcento(w);
    if (n.length < 8 || INTENCOES_LONGAS.includes(n)) return w;
    const certa = INTENCOES_LONGAS.find((p) => p[0] === n[0] && distancia(n, p, 2) <= 2);
    return certa ?? w;
  });
}

export function interpretar(
  pergunta: string,
  r: Reconhecedor,
  ctx: ContextoConversa,
  hoje: string,
): Interpretacao {
  pergunta = corrigirIntencoes(pergunta);
  const mesAtual = hoje.slice(0, 7);
  const ex = comMesDaTela(extrair(pergunta, r, hoje), ctx.mesEm, mesAtual);
  const t = ` ${ex.texto} `;
  const naoEntendi = (mensagem: string): Interpretacao => ({
    tipo: "nao_entendi",
    mensagem,
    termo: ex.tickerDesconhecido ?? (ex.termo || pergunta.trim()),
    sugestoes: parecidas(ex.texto, ctx),
  });
  if (!ex.texto) return naoEntendi("Escreva uma pergunta sobre os dados do linkinstonks.");

  // 1. Pedidos que o site não atende.
  const fora = FORA.find(([re]) => re.test(t));
  if (fora) {
    const ativo = ativoDoTexto(ex, t);
    const plano: Plano = { id: "fora_do_escopo", precisa: null, params: { motivo: fora[1] } };
    if (ativo?.alvos.length === 1) {
      const pedido = paramsDaEntidade(plano, ativo.alvos[0].ent, r);
      if (pedido) return { tipo: "pedido", pedido };
    }
    return { tipo: "pedido", pedido: { id: "fora_do_escopo", params: { motivo: fora[1] } } };
  }

  // 2. Glossário: "o que é…", quando a pergunta não é sobre uma companhia ou um BDR.
  const ativo = ativoDoTexto(ex, t);
  if (G.glossario.test(t) && (!ativo || ativo.nivel >= 3)) {
    const v = verbeteDe(t);
    if (v) return { tipo: "pedido", pedido: { id: "glossario", params: { termo: v.id } } };
  }

  // 3. Seguimento sem palavra de intenção: repete o último pedido com o que mudou ("e a VALE3?", "e em 12 meses?").
  const ultimo = ctx.ultimo;
  if (ultimo && !temGatilho(t) && (G.seguimento.test(ex.texto) || ex.texto.split(" ").length <= 4)) {
    const mudou = semIndefinidos({
      mes: ex.tempo.mes,
      ano: ex.tempo.ano,
      data: ex.tempo.data,
      janela: ex.tempo.janela === "24m" ? undefined : ex.tempo.janela,
      segmento: ex.filtros.segmento,
      tipoBdr: ex.filtros.tipoBdr,
      liquidez: ex.filtros.liquidez,
    });
    // Depois de uma pergunta sobre instituição, "e o Bradesco?" fala da instituição, não da companhia de mesmo nome.
    const novo = ex.instituicao && (!ativo || "instituicao" in ultimo.params) ? ex.instituicao : ativo;
    if (novo) {
      const base: Plano = {
        id: ultimo.id,
        precisa: null,
        params: { ...ultimo.params, ...mudou },
        papel: ultimo.params.papel as Papel | undefined,
      };
      // A entidade nova substitui a velha: tira os campos de entidade do pedido anterior.
      for (const k of ["cvm", "ticker", "tickers", "nome", "instituicao"]) delete base.params[k];
      if (
        novo.alvos[0].ent.tipo === "instituicao" &&
        !("instituicao" in ultimo.params) &&
        ultimo.id !== "trocas_recentes"
      )
        return completarPapel(
          resolver(planoDeInstituicao(t, ex, mesAtual), novo, null, r) ?? naoEntendi(""),
          r,
        );
      const res = resolver({ ...base, precisa: "instituicao" }, novo, null, r);
      if (res) return completarPapel(res, r);
    } else if (Object.keys(mudou).length) {
      return { tipo: "pedido", pedido: { id: ultimo.id, params: { ...ultimo.params, ...mudou } } };
    }
  }

  // 4. Instituição como assunto.
  if (falaDeInstituicao(t, ex)) {
    const plano = planoDeInstituicao(t, ex, mesAtual);
    const res = resolver(plano, ex.instituicao, null, r);
    if (res) return completarPapel(res, r);
  }

  // 5. Companhia ou BDR na pergunta. Sem palavra de intenção, as palavras precisam formar o nome ("Apple"), e
  // não só conter uma palavra dele ("qual a capital da França?").
  const sobra = (a: Achado) => ex.termo.split(" ").filter((p) => p && !a.trecho.split(" ").includes(p));
  if (ativo && !temGatilho(t) && !G.demonstrativo.test(t) && ativo.nivel > 0 && sobra(ativo).length)
    return naoEntendi("Não entendi a pergunta.");
  if (ativo) {
    const plano = planoDeAtivo(t, ex, mesAtual);
    // "quantos funcionários tem a Vale?": nenhuma consulta pedida e palavras que não são do nome.
    if (plano.padrao && temGatilho(t) && sobra(ativo).length)
      return naoEntendi("Não há esse dado no linkinstonks.");
    const res = resolver(plano, ativo, null, r);
    if (res) return res;
  }

  // 6. Sem entidade: perguntas gerais ("esta empresa" vai para o passo 7, com o ativo da página ou da conversa).
  const doContexto = G.doContexto.test(t) && !!(ctx.pagina || ctx.entidade);
  const geral = doContexto ? null : planoSemEntidade(t, ex, mesAtual, ctx);
  if (geral)
    return completarPapel(
      { tipo: "pedido", pedido: { id: geral.id, params: semIndefinidos(geral.params) } },
      r,
    );

  // 7. Pergunta sobre um ativo sem dizer qual: o da página ou o da conversa ("e o anterior?", "esta empresa").
  if (temGatilho(t) || G.demonstrativo.test(t)) {
    const plano = planoDeAtivo(t, ex, mesAtual);
    const ent = entidadeDoContexto(ctx, t, plano.precisa);
    const res = ent ? resolver(plano, undefined, ent, r) : null;
    if (res) return res;
    if (ex.tickerDesconhecido)
      return naoEntendi(
        `Não há ${ex.tickerDesconhecido} entre os tickers de ações e BDRs publicados no linkinstonks.`,
      );
    if (G.glossario.test(t)) return naoEntendi("Não há essa definição no linkinstonks.");
    if (ex.termo)
      return naoEntendi(
        `Não encontrei «${ex.termo}» entre as companhias, os BDRs e as instituições do linkinstonks. Procuro pelos nomes de hoje, pelos nomes anteriores registrados na CVM e por alguns apelidos de marca.`,
      );
    return naoEntendi("De qual companhia ou BDR? Por exemplo: «Quem escritura PETR4?».");
  }
  if (ex.tickerDesconhecido)
    return naoEntendi(
      `Não há ${ex.tickerDesconhecido} entre os tickers de ações e BDRs publicados no linkinstonks.`,
    );
  return naoEntendi("Não entendi a pergunta.");
}
