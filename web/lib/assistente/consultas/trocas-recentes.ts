import * as z from "zod/mini";
import { formatDate, rotuloMes } from "@/lib/format";
import { nomeDoItem } from "@/lib/rotulos";
import type { Evento } from "@/lib/schemas";
import { inst, mesExtenso } from "../frase";
import { nova, origemDe, semDado } from "../resposta";
import type { Bloco, Dados, Resposta } from "../tipos";
import { PAPEIS } from "./ranking-instituicoes";
import { definir, hrefBdr, hrefCompanhia, hrefLista, nomeDe, plural } from "./comum";

const MAX_LINHAS = 10;
const TIPOS = { escriturador: ["troca_escriturador"], depositaria: ["troca_depositaria"] } as const;

const fimDoPeriodo = (mes?: string, ano?: string): string | null =>
  mes ? `${mes}-31` : ano ? `${ano}-12-31` : null;

const rotuloPeriodo = (mes?: string, ano?: string): string =>
  mes ? `em ${rotuloMes(mes)}` : ano ? `em ${ano}` : "recentes";

export const trocasRecentes = definir({
  id: "trocas_recentes",
  descricao:
    "Trocas de escriturador e de depositária: as recentes (novidades) ou as de um mês ou ano, com filtro por instituição que ganhou ou perdeu.",
  params: z.object({
    papel: z.optional(z.enum(PAPEIS)),
    mes: z.optional(z.string()),
    ano: z.optional(z.string()),
    instituicao: z.optional(z.string()),
    sentido: z.optional(z.enum(["ganhou", "perdeu"])),
  }),
  arquivos: () => ["eventos.json", "acoes.json", "acoes_historico_escrituradores.json", "meta.json"],
  async executar(p, d) {
    const [eventos, meta] = await Promise.all([d.eventos(), d.meta()]);
    const inicio = eventos.map((e) => e.data).sort()[0] ?? null;
    const fim = fimDoPeriodo(p.mes, p.ano);
    // Antes das novidades, só o histórico da CVM responde (e só para escrituradores).
    if (fim && inicio && fim < inicio) return pelaCvm(p, d, inicio);

    const tipos: readonly string[] = p.papel ? TIPOS[p.papel] : [...TIPOS.escriturador, ...TIPOS.depositaria];
    const prefixo = p.mes ?? p.ano ?? "";
    const lista = eventos.filter(
      (e) =>
        tipos.includes(e.tipo) &&
        e.data.startsWith(prefixo) &&
        (!p.instituicao ||
          (p.sentido === "ganhou"
            ? e.para === p.instituicao
            : p.sentido === "perdeu"
              ? e.de === p.instituicao
              : e.para === p.instituicao || e.de === p.instituicao)),
    );
    const acoes = lista.some((e) => e.dataset === "acoes") ? await d.acoes() : [];
    const oque =
      p.papel === "escriturador"
        ? "troca de escriturador"
        : p.papel === "depositaria"
          ? "troca de depositária"
          : "troca";
    const quem = p.instituicao
      ? p.sentido === "ganhou"
        ? ` para ${p.instituicao}`
        : p.sentido === "perdeu"
          ? ` saindo de ${p.instituicao}`
          : ` com ${p.instituicao}`
      : "";
    const blocos: Bloco[] = [
      {
        tipo: "fato",
        titulo: `Trocas ${rotuloPeriodo(p.mes, p.ano)}${quem}`,
        valor: lista.length
          ? plural(
              lista.length,
              oque.replace("troca", "troca registrada"),
              oque.replace("troca", "trocas registradas"),
            )
          : `Nenhuma ${oque} registrada`,
        complemento: inicio ? `nas novidades, que começam em ${formatDate(inicio)}` : undefined,
      },
    ];
    if (lista.length)
      blocos.push({
        tipo: "tabela",
        colunas: [{ rotulo: "Data" }, { rotulo: "Item" }, { rotulo: "De → para" }, { rotulo: "Fonte" }],
        linhas: lista.slice(0, MAX_LINHAS).map((e: Evento) => ({
          celulas: [
            formatDate(e.data),
            nomeDoItem(e, acoes),
            `${e.de ?? "—"} → ${e.para ?? "—"}`,
            e.fonte || "B3",
          ],
          href: e.dataset === "acoes" ? hrefCompanhia(e.chave) : hrefBdr(e.chave),
        })),
        total: lista.length,
      });
    const periodo = p.mes ? ` em ${mesExtenso(p.mes)}` : p.ano ? ` em ${p.ano}` : " nas novidades";
    const quemFrase = p.instituicao
      ? p.sentido === "ganhou"
        ? ` para ${inst(p.instituicao)}`
        : p.sentido === "perdeu"
          ? ` saindo ${inst(p.instituicao, "de")}`
          : ` com ${inst(p.instituicao)}`
      : "";
    const recente = [...lista].sort((a, b) => b.data.localeCompare(a.data))[0];
    const frase = lista.length
      ? `Há ${plural(lista.length, `${oque} registrada`, `${oque.replace("troca", "trocas")} registradas`)}${periodo}${quemFrase}.` +
        (recente?.de && recente.para
          ? ` A mais recente, detectada em ${formatDate(recente.data)}, foi a de ${nomeDoItem(recente, acoes)}: ${inst(recente.de, "de")} para ${inst(recente.para)}.`
          : "")
      : `Não há ${oque} registrada${periodo}${quemFrase}.` +
        (inicio ? ` As novidades começam em ${formatDate(inicio)}.` : "");
    blocos.push({
      tipo: "aviso",
      texto:
        "A data é a da detecção pela coleta, não a do fato. Uma troca de escriturador pode aparecer duas vezes: pela B3 e pela CVM.",
      link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia-relatorio" },
    });
    return nova({
      consulta: "trocas_recentes",
      frase,
      blocos,
      origem: origemDe(meta, ["b3_listed", "cvm_fca"]),
      verNaTela: { rotulo: "Ver em Novidades", href: "/novidades/" },
      item: p.instituicao ? { tipo: "instituicao", chave: p.instituicao, nome: p.instituicao } : null,
      entidade: p.instituicao ? { tipo: "instituicao", nome: p.instituicao } : null,
      sugestoes: ["Ranking de escrituradores", "Resumo do mês passado"],
    });
  },
});

/** Trocas de escriturador de um mês ou ano anterior às novidades, pelo histórico do Formulário Cadastral. */
async function pelaCvm(
  p: { papel?: string; mes?: string; ano?: string; instituicao?: string; sentido?: string },
  d: Dados,
  inicio: string,
): Promise<Resposta> {
  if (p.papel === "depositaria")
    return semDado(
      `Não há registro de trocas de depositária antes de ${formatDate(inicio)} no linkinstonks.`,
      {
        verNaTela: { rotulo: "Ver em Novidades", href: "/novidades/" },
      },
    );
  const [historico, acoes, meta] = await Promise.all([d.historico(), d.acoes(), d.meta()]);
  const nomes = new Map(acoes.map((c) => [c.codigo_cvm, nomeDe(c)]));
  const prefixo = p.mes ?? p.ano ?? "";
  const trocas: { data: string; cvm: string; de: string; para: string }[] = [];
  for (const [cvm, ps] of Object.entries(historico))
    ps.forEach((x, i) => {
      if (i === 0 || !x.inicio || x.inicio_aproximado || !x.inicio.startsWith(prefixo)) return;
      const t = { data: x.inicio, cvm, de: ps[i - 1].instituicao, para: x.instituicao };
      if (p.instituicao && p.sentido === "ganhou" && t.para !== p.instituicao) return;
      if (p.instituicao && p.sentido === "perdeu" && t.de !== p.instituicao) return;
      if (p.instituicao && !p.sentido && t.de !== p.instituicao && t.para !== p.instituicao) return;
      trocas.push(t);
    });
  trocas.sort((a, b) => a.data.localeCompare(b.data));
  const blocos: Bloco[] = [
    {
      tipo: "fato",
      titulo: `Trocas de escriturador ${rotuloPeriodo(p.mes, p.ano)}${p.instituicao ? ` com ${p.instituicao}` : ""}`,
      valor: trocas.length
        ? plural(trocas.length, "troca registrada", "trocas registradas")
        : "Nenhuma troca registrada",
      complemento: "pela data de início no Formulário Cadastral da CVM",
    },
  ];
  if (trocas.length)
    blocos.push({
      tipo: "tabela",
      colunas: [{ rotulo: "Início" }, { rotulo: "Companhia" }, { rotulo: "De → para" }],
      linhas: trocas.slice(0, MAX_LINHAS).map((t) => ({
        celulas: [formatDate(t.data), nomes.get(t.cvm) ?? `CVM ${t.cvm}`, `${t.de} → ${t.para}`],
        href: hrefCompanhia(t.cvm),
      })),
      total: trocas.length,
    });
  blocos.push({
    tipo: "aviso",
    texto: `As novidades começam em ${formatDate(inicio)}; antes disso, vale a data de início informada no FCA, sem as passagens de data aproximada.`,
    link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia" },
  });
  const ano = (p.mes ?? p.ano ?? "").slice(0, 4);
  const periodo = p.mes ? `em ${mesExtenso(p.mes)}` : p.ano ? `em ${p.ano}` : "";
  const com = p.instituicao ? ` com ${inst(p.instituicao)}` : "";
  const ultima = trocas.at(-1);
  const frase = trocas.length
    ? `Pelo Formulário Cadastral da CVM, há ${plural(trocas.length, "troca de escriturador com início", "trocas de escriturador com início")} ${periodo}${com}.` +
      (ultima
        ? ` A mais recente foi a da companhia ${nomes.get(ultima.cvm) ?? `CVM ${ultima.cvm}`}, ${inst(ultima.de, "de")} para ${inst(ultima.para)}, em ${formatDate(ultima.data)}.`
        : "")
    : `Pelo Formulário Cadastral da CVM, não há troca de escriturador com início ${periodo}${com}.`;
  return nova({
    consulta: "trocas_recentes",
    frase,
    blocos,
    origem: origemDe(meta, ["cvm_fca"]),
    verNaTela: ano
      ? {
          rotulo: `Ver em Ações (escriturador atual desde ${ano})`,
          href: hrefLista("/acoes/", { yr: ano, inE: p.sentido === "ganhou" ? p.instituicao : undefined }),
        }
      : null,
    sugestoes: ["Ranking de escrituradores"],
  });
}
