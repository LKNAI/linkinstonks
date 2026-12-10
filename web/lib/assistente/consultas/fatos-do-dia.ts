import * as z from "zod/mini";
import { formatBRL, formatDate, formatDinheiro, formatInt, formatVariacaoPct, rotuloMes } from "@/lib/format";
import { fatosDoDia, serieDaJanela, type FatoDoDia } from "@/lib/pregoes";
import type { PregoesMes } from "@/lib/schemas";
import { mesExtenso } from "../frase";
import { nova, origemDe, semDado } from "../resposta";
import type { Bloco, Par } from "../tipos";
import { definir, hrefBdr, hrefCompanhia } from "./comum";

const CRITERIOS = ["ultimo", "data", "maior_volume", "maior_alta", "maior_queda"] as const;

const FONTE = { acoes: "b3_cotahist_acoes", bdrs: "b3_cotahist" } as const;

const volumeNoMes = (doc: PregoesMes, t: string) =>
  (doc.tickers[t]?.dias ?? []).reduce((s, x) => s + x[5], 0);

export const fatosDoDiaConsulta = definir({
  id: "fatos_do_dia",
  descricao:
    "Fatos de um pregão de uma ação ou de um BDR: abertura, máxima, mínima, fechamento, variações, volume e negócios. Pode ser o último pregão, uma data ou o maior volume, a maior alta ou a maior queda de um mês.",
  params: z.object({
    categoria: z.enum(["acoes", "bdrs"]),
    tickers: z.array(z.string()).check(z.minLength(1)),
    cvm: z.optional(z.string()),
    nome: z.optional(z.string()),
    criterio: z.optional(z.enum(CRITERIOS)),
    data: z.optional(z.string()),
    mes: z.optional(z.string()),
  }),
  arquivos: (p) => {
    const base = [`pregoes/${p.categoria}/indice.json`, "meta.json"];
    const mes = p.data?.slice(0, 7) ?? p.mes;
    // Sem mês pedido, o do último pregão e, se o papel não negociou nele, até dois meses antes.
    return mes ? [...base, `pregoes/${p.categoria}/${mes}.json`] : [...base, `pregoes/${p.categoria}/*.json`];
  },
  async executar(p, d) {
    const { categoria, tickers, cvm } = p;
    const criterio = p.criterio ?? (p.data ? "data" : "ultimo");
    const [ind, meta] = await Promise.all([d.pregoesIndice(categoria), d.meta()]);
    const verNaTela = cvm
      ? { rotulo: "Ver os pregões", href: hrefCompanhia(cvm, "pregoes") }
      : { rotulo: "Ver os pregões", href: hrefBdr(tickers[0], "pregoes") };
    const base = {
      consulta: "fatos_do_dia" as const,
      verNaTela,
      item: cvm
        ? { tipo: "companhia" as const, chave: cvm, nome: p.nome ?? tickers[0] }
        : { tipo: "bdr" as const, chave: tickers[0], nome: tickers[0] },
      entidade: cvm
        ? { tipo: "companhia" as const, cvm, nome: p.nome ?? tickers[0] }
        : { tipo: "bdr" as const, ticker: tickers[0], nome: p.nome ?? tickers[0] },
    };
    const janela = `de ${formatDate(ind.desde)} a ${formatDate(ind.ultimo_pregao)}`;
    if (p.data && p.data > ind.ultimo_pregao)
      return semDado(`O último pregão publicado é o de ${formatDate(ind.ultimo_pregao)}.`, base);
    const pedido = p.data?.slice(0, 7) ?? p.mes ?? null;
    if (pedido && !ind.meses.includes(pedido))
      return semDado(
        `Os fatos do dia cobrem os pregões ${janela}; ${rotuloMes(pedido)} fica fora da janela.`,
        base,
      );

    // Mês e ticker: o pedido ou, sem mês, o do último pregão (voltando até dois meses se o papel não negociou).
    const meses = pedido ? [pedido] : ind.meses.slice(-3).reverse();
    let doc: PregoesMes | null = null;
    let ticker: string | null = null;
    for (const m of meses) {
      const atual = await d.pregoesMes(categoria, m);
      const com = tickers.filter((t) => atual.tickers[t]?.dias.length);
      if (com.length) {
        doc = atual;
        ticker = com.reduce((a, t) => (volumeNoMes(atual, t) > volumeNoMes(atual, a) ? t : a), com[0]);
        break;
      }
    }
    if (!doc || !ticker)
      return semDado(
        `${tickers.join(", ")} não ${tickers.length > 1 ? "negociaram" : "negociou"} em ${pedido ? rotuloMes(pedido) : "nenhum pregão recente"}, entre os pregões publicados (${janela}).`,
        base,
      );
    const serie = serieDaJanela([doc], ticker, "");
    const fatos = serie ? fatosDoDia(serie, ind.limite_salto_abertura) : [];
    let f: FatoDoDia | undefined;
    if (criterio === "data") {
      f = fatos.find((x) => x.data === p.data);
      if (!f)
        return semDado(
          doc.pregoes.includes(p.data!)
            ? `${ticker} não teve negócio em ${formatDate(p.data!)}.`
            : `${formatDate(p.data!)} não teve pregão na B3.`,
          base,
        );
    } else if (criterio === "maior_volume")
      f = fatos.reduce((a, x) => (x.volume > a.volume ? x : a), fatos[0]);
    else if (criterio === "maior_alta" || criterio === "maior_queda") {
      const com = fatos.filter((x) => x.varDia != null);
      const sinal = criterio === "maior_alta" ? 1 : -1;
      f = com.reduce<FatoDoDia | undefined>(
        (a, x) => (!a || sinal * x.varDia! > sinal * a.varDia! ? x : a),
        undefined,
      );
      if (!f)
        return semDado(`Nenhum pregão de ${ticker} em ${rotuloMes(doc.mes)} tem variação no dia.`, base);
    } else f = fatos.at(-1);
    if (!f) return semDado(`${ticker} não negociou em ${rotuloMes(doc.mes)}.`, base);

    const titulo = {
      ultimo: "último pregão",
      data: "pregão",
      maior_volume: `maior volume de ${rotuloMes(doc.mes)}`,
      maior_alta: `maior alta de ${rotuloMes(doc.mes)}`,
      maior_queda: `maior queda de ${rotuloMes(doc.mes)}`,
    }[criterio];
    const preco = (v: number | null) => (v == null ? "—" : formatBRL(v));
    const pct = (v: number | null) => (v == null ? "—" : formatVariacaoPct(v));
    const pares: Par[] = [];
    if (f.fechamento != null)
      pares.push(
        { chave: "Abertura", valor: preco(f.abertura) },
        { chave: "Máxima", valor: preco(f.maxima) },
        { chave: "Mínima", valor: preco(f.minima) },
        {
          chave: "Variação no dia",
          valor: f.anterior
            ? `${pct(f.varDia)} sobre ${formatBRL(f.anterior.preco)} de ${formatDate(f.anterior.data)}`
            : "—",
        },
        { chave: "Variação na abertura", valor: pct(f.varAbertura) },
        { chave: "Variação no pregão", valor: pct(f.varPregao) },
        {
          chave: "Fechamento no intervalo",
          valor: f.posicao == null ? "— (máxima igual à mínima)" : `${Math.round(f.posicao * 100)}%`,
        },
      );
    pares.push(
      { chave: "Volume", valor: formatDinheiro(f.volume) },
      { chave: "Negócios", valor: formatInt(f.negocios) },
    );
    const blocos: Bloco[] = [
      {
        tipo: "fato",
        titulo: `${ticker} · ${titulo} · ${formatDate(f.data)}`,
        ...(criterio === "maior_volume"
          ? { valor: formatDinheiro(f.volume), complemento: "volume" }
          : {
              valor: f.fechamento != null ? formatBRL(f.fechamento) : "Sem preço no lote padrão",
              complemento: f.fechamento != null ? "fechamento" : "dia só com negócios no fracionário",
            }),
      },
      { tipo: "pares", itens: pares },
    ];
    if (f.salto)
      blocos.push({
        tipo: "aviso",
        texto:
          "Variação na abertura de 40% ou mais: pode refletir desdobramento, grupamento ou outro evento; os preços não são ajustados.",
        link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia-pregoes" },
      });
    if (f.anteriorDistante && f.anterior)
      blocos.push({
        tipo: "aviso",
        texto: `O papel não negociou no lote padrão entre ${formatDate(f.anterior.data)} e este pregão; as variações usam o fechamento daquele dia.`,
      });
    const dia = formatDate(f.data);
    const mes = mesExtenso(doc.mes);
    const negocios = `${formatDinheiro(f.volume)} em ${formatInt(f.negocios)} ${f.negocios === 1 ? "negócio" : "negócios"}`;
    const partes: string[] = [];
    if (f.fechamento == null)
      partes.push(
        `Em ${dia}, ${ticker} só teve negócios no mercado fracionário, sem preço no lote padrão: ${negocios}.`,
      );
    else {
      const abertura =
        criterio === "maior_volume"
          ? `O maior volume de ${ticker} em ${mes} foi em ${dia}: ${negocios}.`
          : criterio === "maior_alta" || criterio === "maior_queda"
            ? `A maior ${criterio === "maior_alta" ? "alta" : "queda"} de ${ticker} em ${mes} foi em ${dia}, com variação de ${pct(f.varDia)} no dia.`
            : `${criterio === "ultimo" ? `No último pregão publicado, em ${dia}` : `Em ${dia}`}, ${ticker} fechou a ${formatBRL(f.fechamento)}` +
              (f.anterior && f.varDia != null
                ? `, variação de ${pct(f.varDia)} sobre o fechamento de ${formatBRL(f.anterior.preco)} em ${formatDate(f.anterior.data)}.`
                : ".");
      partes.push(abertura);
      const oscilou = `Abriu a ${preco(f.abertura)}, oscilou entre ${preco(f.minima)} e ${preco(f.maxima)}`;
      partes.push(
        criterio === "maior_volume"
          ? `${oscilou} e fechou a ${formatBRL(f.fechamento)}.`
          : criterio === "maior_alta" || criterio === "maior_queda"
            ? `${oscilou} e fechou a ${formatBRL(f.fechamento)}, com ${negocios}.`
            : `${oscilou} e somou ${negocios}.`,
      );
    }
    return nova({
      ...base,
      frase: partes.join(" "),
      blocos,
      origem: {
        ...origemDe(meta, [FONTE[categoria]]),
        data: ind.ultimo_pregao,
        rotulo: "último pregão publicado",
      },
      sugestoes:
        criterio === "maior_volume"
          ? [`Como foi o último pregão de ${ticker}?`]
          : [`Maior volume de ${ticker} no mês`, `Maior alta de ${ticker} no mês`],
    });
  },
});
