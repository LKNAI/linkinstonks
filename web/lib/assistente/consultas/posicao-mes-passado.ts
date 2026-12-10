import * as z from "zod/mini";
import { derivar, filtrar, FILTROS_PADRAO, normalizar } from "@/lib/acoes";
import { formatDate, formatInt, formatPct, rotuloMes } from "@/lib/format";
import { descreverPosicao, diferenca, UNIDADE_BDR, UNIDADE_COMPANHIA } from "@/lib/snapshots";
import { cap, inst, lista, mesExtenso } from "../frase";
import { nova, origemDe, semDado } from "../resposta";
import type { Bloco, Dados, Origem, Resposta } from "../tipos";
import { escrituradorCompanhia } from "./escriturador-companhia";
import { passagemAtual } from "./historico-escrituradores";
import { PAPEIS } from "./ranking-instituicoes";
import { contarPor, definir, hrefLista, linhasAcoes, nomeDe, plural, SEM_INSTITUICAO } from "./comum";

const ultimoDia = (mes: string): string => {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
};

const AVISO_RECONSTITUIDA_ACOES =
  "Posição reconstituída: escriturador vigente no último dia do mês, pelo histórico da CVM, só para companhias do cadastro atual.";
const AVISO_RECONSTITUIDA_BDRS =
  "Posição reconstituída: depositária e tipo vêm do primeiro snapshot guardado, não da época.";

export const posicaoMesPassado = definir({
  id: "posicao_mes_passado",
  descricao:
    "Quem escriturava uma companhia, qual a depositária de um BDR ou quantas companhias e BDRs cada instituição tinha num mês passado.",
  params: z.object({
    mes: z.string(),
    papel: z.enum(PAPEIS),
    cvm: z.optional(z.string()),
    ticker: z.optional(z.string()),
    instituicao: z.optional(z.string()),
  }),
  arquivos: (p) => [
    "snapshots/index.json",
    "meta.json",
    ...(p.papel === "escriturador"
      ? [`snapshots/${p.mes}/acoes.json`, "acoes.json", "acoes_historico_escrituradores.json"]
      : [`snapshots/${p.mes}/bdrs.json`]),
  ],
  async executar(p, d, ctx) {
    const { mes, papel } = p;
    if (mes >= ctx.hoje.slice(0, 7)) {
      if (p.cvm) return escrituradorCompanhia.executar({ cvm: p.cvm }, d, ctx);
      return semDado(`${rotuloMes(mes)} é o mês corrente: a posição de hoje responde.`, {
        sugestoes: [papel === "escriturador" ? "Ranking de escrituradores" : "Maiores depositárias de BDR"],
      });
    }
    const [indice, meta] = await Promise.all([d.snapshots(), d.meta()]);
    const info = indice.meses.find((m) => m.mes === mes);
    const guardado = papel === "escriturador" ? info?.acoes : info?.bdrs;
    const meses = indice.meses.map((m) => m.mes).sort();
    if (!guardado) {
      if (p.cvm) return pelaHistoria(p.cvm, mes, d);
      return semDado(
        `Não há posição guardada de ${rotuloMes(mes)}. O linkinstonks tem posições de ${rotuloMes(meses[0])} a ${rotuloMes(meses.at(-1)!)}.`,
      );
    }
    const posicao = descreverPosicao({ mes, ...guardado });
    const origem: Origem = guardado.reconstituido
      ? {
          fontes: [
            papel === "escriturador"
              ? "CVM · Formulário Cadastral (reconstituída)"
              : "B3 · COTAHIST (reconstituída)",
          ],
          data: ultimoDia(mes),
          rotulo: "posição de",
        }
      : { ...origemDe(meta, ["b3_listed"]), data: guardado.coletado_em, rotulo: "posição coletada em" };
    const blocos: Bloco[] = [];
    let frase = "";
    const emMes = `Em ${mesExtenso(mes)}`;
    /** "o Banco Bradesco liderava, com 150 companhias (26%); depois vinham …" */
    const lideranca = (cont: [string, number][], total: number, u: readonly [string, string]) => {
      const [p1, ...seg] = cont.filter(([k]) => !SEM_INSTITUICAO.has(k)).slice(0, 3);
      if (!p1) return "";
      return (
        `${emMes}, ${inst(p1[0])} liderava, com ${plural(p1[1], u[0], u[1])} (${formatPct(p1[1], total)})` +
        (seg.length
          ? `; depois ${seg.length > 1 ? "vinham" : "vinha"} ${lista(seg.map(([k, n]) => `${inst(k)} (${formatInt(n)})`))}.`
          : ".")
      );
    };
    let verNaTela;
    let item: Resposta["item"] = null;
    let entidade: Resposta["entidade"] = null;

    if (papel === "escriturador") {
      const [snap, hoje] = await Promise.all([d.snapAcoes(mes), d.acoes()]);
      if (p.cvm) {
        const c = snap.acoes.find((x) => x.codigo_cvm === p.cvm);
        if (!c) return pelaHistoria(p.cvm, mes, d);
        const atual = hoje.find((x) => x.codigo_cvm === p.cvm);
        const entao = c.escriturador_b3.on ?? c.escriturador_cvm?.atual ?? "Não informado";
        const agora = atual
          ? (atual.escriturador_b3.on ?? atual.escriturador_b3.pn ?? "Não informado")
          : null;
        blocos.push({
          tipo: "fato",
          titulo: `${nomeDe(c)} em ${rotuloMes(mes)}`,
          valor: entao,
          marca: entao,
          complemento: posicao,
        });
        if (agora)
          blocos.push({
            tipo: "pares",
            itens: [{ chave: "Hoje", valor: agora === entao ? `${agora} (o mesmo)` : agora }],
          });
        frase =
          (entao === "Não informado"
            ? `${emMes}, ${nomeDe(c)} não tinha escriturador informado.`
            : `${emMes}, ${nomeDe(c)} tinha as ações escrituradas ${inst(entao, "por")}.`) +
          (agora && agora !== "Não informado"
            ? agora === entao
              ? " É o mesmo escriturador de hoje."
              : ` Hoje, segundo a B3, é ${inst(agora)}.`
            : "");
        verNaTela = {
          rotulo: `Ver Ações em ${rotuloMes(mes)}`,
          href: hrefLista("/acoes/", { em: mes, q: normalizar(nomeDe(c)) }),
        };
        item = { tipo: "companhia", chave: p.cvm, nome: nomeDe(c) };
        entidade = { tipo: "companhia", cvm: p.cvm, nome: nomeDe(c) };
      } else {
        const rows = filtrar(derivar(snap.acoes), FILTROS_PADRAO);
        const cont = contarPor(rows, (r) => r.b);
        if (p.instituicao) {
          const n = cont.find(([k]) => k === p.instituicao)?.[1] ?? 0;
          const nHoje = linhasAcoes(hoje, { bank: p.instituicao }).length;
          blocos.push(
            {
              tipo: "fato",
              titulo: `${p.instituicao} em ${rotuloMes(mes)}`,
              valor: plural(n, "companhia", "companhias"),
              marca: p.instituicao,
              complemento: `${formatPct(n, rows.length)} das companhias com código de negociação · ${posicao}`,
            },
            {
              tipo: "pares",
              itens: [
                {
                  chave: "Hoje",
                  valor: `${plural(nHoje, "companhia", "companhias")} (${diferenca(nHoje, n, UNIDADE_COMPANHIA)})`,
                },
              ],
            },
          );
          frase =
            `${emMes}, ${inst(p.instituicao)} escriturava ${plural(n, "companhia", "companhias")}, ${formatPct(n, rows.length)} das companhias com código de negociação. ` +
            `Hoje, são ${plural(nHoje, "companhia", "companhias")}.`;
          item = { tipo: "instituicao", chave: p.instituicao, nome: p.instituicao };
          entidade = { tipo: "instituicao", nome: p.instituicao };
        } else {
          frase = lideranca(cont, rows.length, ["companhia", "companhias"]);
          blocos.push({
            tipo: "tabela",
            colunas: [
              { rotulo: "Escriturador" },
              { rotulo: "Companhias", numero: true },
              { rotulo: "%", numero: true },
            ],
            linhas: cont
              .slice(0, 10)
              .map(([k, n]) => ({ celulas: [k, formatInt(n), formatPct(n, rows.length)] })),
            total: cont.length,
          });
        }
        verNaTela = {
          rotulo: `Ver Ações em ${rotuloMes(mes)}`,
          href: hrefLista("/acoes/", { em: mes, bank: p.instituicao }),
        };
      }
      if (guardado.reconstituido)
        blocos.push({
          tipo: "aviso",
          texto: AVISO_RECONSTITUIDA_ACOES,
          link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia-passado" },
        });
    } else {
      const snap = await d.snapBdrs(mes);
      if (p.ticker) {
        const b = snap.bdrs.find((x) => x.ticker === p.ticker);
        if (!b) return semDado(`${p.ticker} não está na posição de BDRs de ${rotuloMes(mes)}.`);
        frase =
          b.depositaria === "Não identificado"
            ? `${emMes}, a depositária do ${b.ticker} não estava identificada.`
            : `${emMes}, a depositária do ${b.ticker} era ${inst(b.depositaria)}.`;
        blocos.push({
          tipo: "fato",
          titulo: `${b.ticker} em ${rotuloMes(mes)}`,
          valor: b.depositaria,
          marca: b.depositaria,
          complemento: posicao,
        });
        verNaTela = {
          rotulo: `Ver BDRs em ${rotuloMes(mes)}`,
          href: hrefLista("/bdrs/", { em: mes, q: b.ticker.toLowerCase() }),
        };
        item = { tipo: "bdr", chave: b.ticker, nome: b.ticker };
        entidade = { tipo: "bdr", ticker: b.ticker, nome: b.nome };
      } else {
        const cont = contarPor(snap.bdrs, (b) => b.depositaria);
        const total = snap.bdrs.length;
        if (p.instituicao) {
          const n = cont.find(([k]) => k === p.instituicao)?.[1] ?? 0;
          frase = `${emMes}, ${inst(p.instituicao)} era a depositária de ${plural(n, ...UNIDADE_BDR)}, ${formatPct(n, total)} de ${plural(total, ...UNIDADE_BDR)}.`;
          blocos.push({
            tipo: "fato",
            titulo: `${p.instituicao} em ${rotuloMes(mes)}`,
            valor: plural(n, ...UNIDADE_BDR),
            marca: p.instituicao,
            complemento: `${formatPct(n, total)} de ${plural(total, ...UNIDADE_BDR)} · ${posicao}`,
          });
        } else {
          frase = lideranca(cont, total, UNIDADE_BDR);
          blocos.push({
            tipo: "tabela",
            colunas: [
              { rotulo: "Depositária" },
              { rotulo: "BDRs", numero: true },
              { rotulo: "%", numero: true },
            ],
            linhas: cont.map(([k, n]) => ({ celulas: [k, formatInt(n), formatPct(n, total)] })),
            total: cont.length,
          });
        }
        verNaTela = {
          rotulo: `Ver BDRs em ${rotuloMes(mes)}`,
          href: hrefLista("/bdrs/", { em: mes, dep: p.instituicao }),
        };
      }
      if (guardado.reconstituido)
        blocos.push({
          tipo: "aviso",
          texto: AVISO_RECONSTITUIDA_BDRS,
          link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia-passado" },
        });
    }
    return nova({
      consulta: "posicao_mes_passado",
      frase: cap(frase) || undefined,
      blocos,
      origem,
      verNaTela,
      item,
      entidade,
      sugestoes: [],
    });
  },
});

/** Mês sem posição guardada (ou companhia fora dela): a passagem do histórico da CVM que cobre o fim do mês. */
async function pelaHistoria(cvm: string, mes: string, d: Dados): Promise<Resposta> {
  const [historico, acoes, meta] = await Promise.all([d.historico(), d.acoes(), d.meta()]);
  const c = acoes.find((x) => x.codigo_cvm === cvm);
  const nome = c ? nomeDe(c) : `CVM ${cvm}`;
  const ps = historico[cvm] ?? [];
  const atual = passagemAtual(ps);
  const fim = ultimoDia(mes);
  const p = ps.find((x) => {
    const de = x.inicio ?? `${x.primeiro_ano}-01-01`;
    const ate = x === atual ? "9999-12-31" : (x.fim ?? `${x.ultimo_ano}-12-31`);
    return de <= fim && fim <= ate;
  });
  const base = {
    consulta: "posicao_mes_passado" as const,
    origem: origemDe(meta, ["cvm_fca"]),
    verNaTela: { rotulo: "Ver a companhia", href: `/acoes/${cvm}/` },
    item: c ? { tipo: "companhia" as const, chave: cvm, nome } : null,
    entidade: c ? { tipo: "companhia" as const, cvm, nome } : null,
  };
  if (!p)
    return semDado(`O histórico da CVM não informa o escriturador da ${nome} em ${rotuloMes(mes)}.`, base);
  const blocos: Bloco[] = [
    {
      tipo: "fato",
      titulo: `${nome} em ${rotuloMes(mes)}`,
      valor: p.instituicao,
      marca: p.instituicao,
      complemento: "pelo histórico do Formulário Cadastral da CVM",
    },
  ];
  if (!p.inicio || p.inicio_aproximado)
    blocos.push({
      tipo: "aviso",
      texto: `O FCA não informa a data exata de início: a passagem consta desde ${p.inicio ? `aprox. ${formatDate(p.inicio).slice(3)}` : p.primeiro_ano}.`,
      link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia" },
    });
  return nova({
    ...base,
    frase: `Pelo histórico da CVM, em ${mesExtenso(mes)} a companhia ${nome} tinha as ações escrituradas ${inst(p.instituicao, "por")}.`,
    blocos,
  });
}
