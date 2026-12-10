import * as z from "zod/mini";
import { formatDate } from "@/lib/format";
import type { Passagem } from "@/lib/schemas";
import { inst, lista, periodoEmTexto } from "../frase";
import { nova, origemDe } from "../resposta";
import type { Bloco } from "../tipos";
import {
  companhiaNaoEncontrada,
  definir,
  hrefCompanhia,
  nomeComTickers,
  nomeDe,
  plural,
  tituloCompanhia,
} from "./comum";

/** Mesmo texto da linha do tempo da página da companhia (components/paineis/Detalhe.tsx). */
export function periodoDaPassagem(p: Passagem, atual: boolean): string {
  const ini = p.inicio
    ? p.inicio_aproximado
      ? `aprox. ${formatDate(p.inicio).slice(3)}`
      : `desde ${formatDate(p.inicio)}`
    : `consta desde ${p.primeiro_ano}`;
  const fim = p.fim ? ` · até ${formatDate(p.fim)}` : atual ? "" : ` · consta até o FCA de ${p.ultimo_ano}`;
  return ini + fim;
}

/** A passagem atual é a que aparece no FCA mais recente (como na página da companhia). */
export const passagemAtual = (ps: readonly Passagem[]): Passagem | undefined =>
  ps.reduce<Passagem | undefined>((a, p) => (!a || p.ultimo_ano >= a.ultimo_ano ? p : a), undefined);

export const historicoEscrituradores = definir({
  id: "historico_escrituradores",
  descricao:
    "Passagens de escriturador de uma companhia segundo o Formulário Cadastral da CVM, de 2010 em diante.",
  params: z.object({ cvm: z.string() }),
  arquivos: () => ["acoes.json", "acoes_historico_escrituradores.json", "meta.json"],
  async executar({ cvm }, d) {
    const [acoes, historico, meta] = await Promise.all([d.acoes(), d.historico(), d.meta()]);
    const c = acoes.find((x) => x.codigo_cvm === cvm);
    if (!c) return companhiaNaoEncontrada(cvm);
    const ps = historico[cvm] ?? [];
    const base = {
      consulta: "historico_escrituradores" as const,
      origem: origemDe(meta, ["cvm_fca"]),
      verNaTela: { rotulo: "Ver a companhia", href: hrefCompanhia(cvm) },
      item: { tipo: "companhia" as const, chave: cvm, nome: nomeDe(c) },
      entidade: { tipo: "companhia" as const, cvm, nome: nomeDe(c) },
      sugestoes: [`Quem escritura a ${nomeDe(c)}?`, `Liquidez da ${nomeDe(c)}`],
    };
    if (!ps.length)
      return nova({
        ...base,
        tipo: "sem_dado",
        frase: `O Formulário Cadastral da CVM não traz escriturador da companhia ${nomeDe(c)}. O escriturador segundo a B3 está na página dela.`,
        blocos: [
          { tipo: "fato", titulo: tituloCompanhia(c), valor: "Sem histórico de escriturador na CVM" },
          {
            tipo: "texto",
            texto:
              "O Formulário Cadastral da CVM não traz escriturador desta companhia. O escriturador segundo a B3 está na página dela.",
          },
        ],
      });
    const atual = passagemAtual(ps);
    const trocas = ps.length - 1;
    const blocos: Bloco[] = [
      {
        tipo: "fato",
        titulo: tituloCompanhia(c),
        valor: trocas ? plural(trocas, "troca registrada", "trocas registradas") : "Nenhuma troca registrada",
        complemento: `${plural(ps.length, "escriturador", "escrituradores")} no Formulário Cadastral`,
      },
      {
        tipo: "tabela",
        colunas: [{ rotulo: "Escriturador" }, { rotulo: "Período" }],
        linhas: ps.map((p) => ({
          celulas: [`${p.instituicao}${p === atual ? " (atual)" : ""}`, periodoDaPassagem(p, p === atual)],
        })),
        total: ps.length,
      },
    ];
    if (ps.some((p) => p.inicio_aproximado || !p.inicio))
      blocos.push({
        tipo: "aviso",
        texto: "Quando o FCA não informa a data de início, vale o primeiro ano em que a instituição aparece.",
        link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia" },
      });
    const periodo = (p: Passagem) => periodoEmTexto({ ...p, atual: p === atual });
    const outros = ps.filter((p) => p !== atual);
    const frase = [
      trocas
        ? `${nomeComTickers(c)} registra ${plural(trocas, "troca", "trocas")} de escriturador no Formulário Cadastral da CVM, de 2010 em diante.`
        : `${nomeComTickers(c)} não registra troca de escriturador no Formulário Cadastral da CVM, de 2010 em diante.`,
      atual ? `O atual é ${inst(atual.instituicao)}, ${periodo(atual)}.` : "",
      outros.length ? `Antes, ${lista(outros.map((p) => `${inst(p.instituicao)} (${periodo(p)})`))}.` : "",
    ]
      .filter(Boolean)
      .join(" ");
    return nova({ ...base, frase, blocos });
  },
});
