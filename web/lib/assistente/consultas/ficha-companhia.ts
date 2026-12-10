import * as z from "zod/mini";
import { formatDate } from "@/lib/format";
import { SEGMENTO_NOME } from "@/lib/palette";
import { cap, lista } from "../frase";
import { nova, origemDe } from "../resposta";
import type { Bloco, Par } from "../tipos";
import {
  companhiaNaoEncontrada,
  definir,
  hrefCompanhia,
  nomeComTickers,
  nomeDe,
  tituloCompanhia,
} from "./comum";

export const CAMPOS_FICHA = [
  "cnpj",
  "codigo_cvm",
  "segmento",
  "setor",
  "listagem",
  "tickers",
  "situacao",
  "razao",
] as const;

export const fichaCompanhia = definir({
  id: "ficha_companhia",
  descricao:
    "Cadastro de uma companhia: razão social, CNPJ, código CVM, tickers, segmento, setor, situação na CVM e data de listagem.",
  params: z.object({ cvm: z.string(), campo: z.optional(z.enum(CAMPOS_FICHA)) }),
  arquivos: () => ["acoes.json", "meta.json"],
  async executar({ cvm, campo }, d) {
    const [acoes, meta] = await Promise.all([d.acoes(), d.meta()]);
    const c = acoes.find((x) => x.codigo_cvm === cvm);
    if (!c) return companhiaNaoEncontrada(cvm);
    const l = c.listagem;
    const listada = l?.desde
      ? `${formatDate(l.desde)}${l.desde_incerto ? " (incerta)" : ""}${l.fonte_desde ? `, segundo ${l.fonte_desde === "B3" ? "a B3" : "a CVM (FCA)"}` : ""}`
      : "não informada";
    const tickers = c.tickers.map((t) => t.ticker).join(" ") || "nenhum código de negociação na B3";
    const segmento = SEGMENTO_NOME[c.segmento] ?? c.segmento;
    const valores: Record<(typeof CAMPOS_FICHA)[number], Par> = {
      razao: { chave: "Razão social", valor: c.razao_social },
      cnpj: { chave: "CNPJ", valor: c.cnpj, mono: true },
      codigo_cvm: { chave: "Código CVM", valor: c.codigo_cvm, mono: true },
      tickers: { chave: "Tickers", valor: tickers, mono: c.tickers.length > 0 },
      segmento: { chave: "Segmento (B3)", valor: segmento },
      setor: { chave: "Setor", valor: c.setor },
      situacao: { chave: "Situação na CVM", valor: c.situacao_cvm ?? "não informada" },
      listagem: { chave: "Listada desde", valor: listada },
    };
    const principal = campo ? valores[campo] : null;
    const blocos: Bloco[] = [
      {
        tipo: "fato",
        titulo: tituloCompanhia(c),
        valor: principal ? principal.valor : nomeDe(c),
        complemento: principal ? principal.chave : c.razao_social,
        mono: principal?.mono,
      },
      { tipo: "pares", itens: CAMPOS_FICHA.filter((k) => k !== campo).map((k) => valores[k]) },
    ];
    if (l?.segmento_divergente && l.segmento_cvm)
      blocos.push({
        tipo: "aviso",
        texto: `Segundo a CVM, o segmento é ${l.segmento_cvm}. As fontes divergem, e nenhuma corrige a outra.`,
        link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia-listagem" },
      });
    if (l?.desde_incerto)
      blocos.push({
        tipo: "aviso",
        texto: "A data de listagem está marcada como incerta.",
        link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia-listagem" },
      });
    const fontes = ["b3_listed", "cvm_cad", ...(l?.fonte_desde === "CVM FCA" ? ["cvm_fca"] : [])];
    const nome = nomeDe(c);
    const negocia = c.tickers.length
      ? `negocia na B3 com ${c.tickers.length > 1 ? "os códigos" : "o código"} ${lista(c.tickers.map((t) => t.ticker))}`
      : "não tem código de negociação na B3";
    const desde = l?.desde
      ? `está listada desde ${formatDate(l.desde)}${l.desde_incerto ? " (data incerta)" : ""}${l.fonte_desde ? `, segundo ${l.fonte_desde === "B3" ? "a B3" : "a CVM (FCA)"}` : ""}`
      : "não tem data de listagem informada";
    const situacao = c.situacao_cvm
      ? `tem situação ${c.situacao_cvm} na CVM`
      : "não tem situação informada na CVM";
    const FRASE: Record<(typeof CAMPOS_FICHA)[number], string> = {
      razao: `A razão social da companhia ${nome} é ${c.razao_social}.`,
      cnpj: `O CNPJ da companhia ${nome} é ${c.cnpj}.`,
      codigo_cvm: `O código CVM da companhia ${nome} é ${c.codigo_cvm}.`,
      tickers: `${nome} ${negocia}.`,
      segmento: `${nomeComTickers(c)} está no segmento ${segmento} da B3.`,
      setor: `O setor da companhia ${nomeComTickers(c)} é ${c.setor}.`,
      situacao: `${nomeComTickers(c)} ${situacao}.`,
      listagem: `${nomeComTickers(c)} ${desde}.`,
    };
    const frase = campo
      ? FRASE[campo]
      : `${nome} (razão social ${c.razao_social}) tem CNPJ ${c.cnpj} e código CVM ${c.codigo_cvm}. ` +
        `Está no segmento ${segmento} da B3, no setor ${c.setor}, e ${negocia}. ` +
        `${cap(desde)} e ${situacao}.`;
    return nova({
      consulta: "ficha_companhia",
      frase,
      blocos,
      origem: origemDe(meta, fontes),
      verNaTela: { rotulo: "Ver a companhia", href: hrefCompanhia(cvm) },
      item: { tipo: "companhia", chave: cvm, nome: nomeDe(c) },
      entidade: { tipo: "companhia", cvm, nome: nomeDe(c) },
      sugestoes: [`Quem escritura a ${nomeDe(c)}?`, `Liquidez da ${nomeDe(c)}`],
    });
  },
});
