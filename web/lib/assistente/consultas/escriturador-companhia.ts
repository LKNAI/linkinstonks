import * as z from "zod/mini";
import { derivar, detalheAnterior, textoDesde } from "@/lib/acoes";
import { nova, origemDe } from "../resposta";
import type { Bloco, Par } from "../tipos";
import { companhiaNaoEncontrada, definir, hrefCompanhia, nomeDe, tituloCompanhia } from "./comum";

export const escrituradorCompanhia = definir({
  id: "escriturador_companhia",
  descricao:
    "Escriturador atual de uma companhia segundo a B3 e segundo a CVM, a divergência entre as duas, o anterior e desde quando.",
  params: z.object({ cvm: z.string() }),
  arquivos: () => ["acoes.json", "meta.json"],
  async executar({ cvm }, d) {
    const [acoes, meta] = await Promise.all([d.acoes(), d.meta()]);
    const c = acoes.find((x) => x.codigo_cvm === cvm);
    if (!c) return companhiaNaoEncontrada(cvm);
    const [row] = derivar([c]);
    const b3 = c.escriturador_b3.on ?? c.escriturador_b3.pn;
    const fca = c.escriturador_cvm?.atual ?? null;
    const atual = b3 ?? fca ?? "Não informado";
    const blocos: Bloco[] = [
      {
        tipo: "fato",
        titulo: tituloCompanhia(c),
        valor: atual,
        marca: atual,
        complemento:
          b3 && fca
            ? b3 === fca
              ? "segundo a B3 e a CVM"
              : "segundo a B3"
            : b3
              ? "segundo a B3"
              : fca
                ? "segundo a CVM"
                : undefined,
      },
    ];
    if (b3 && fca && c.divergente_b3_cvm)
      blocos.push({
        tipo: "aviso",
        texto: `A CVM indica ${fca}. As fontes divergem, e nenhuma corrige a outra.`,
        link: { rotulo: "Ver a metodologia", href: "/sobre/#metodologia" },
      });
    const pares: Par[] = [];
    const { on, pn } = c.escriturador_b3;
    if (on && pn && on !== pn)
      pares.push({ chave: "Ações ON (B3)", valor: on }, { chave: "Ações PN (B3)", valor: pn });
    const desde = textoDesde(row);
    if (c.escriturador_cvm)
      pares.push({
        chave: "Desde (CVM)",
        valor: desde.tipo === "aprox" ? `aprox. ${desde.texto.slice(1)}` : desde.texto,
      });
    const ant = detalheAnterior(row);
    if (ant) pares.push({ chave: "Anterior (CVM)", valor: `${ant.nome} (${ant.quando})` });
    else if (c.escriturador_cvm)
      pares.push({ chave: "Anterior (CVM)", valor: "nenhuma troca registrada desde 2010" });
    else pares.push({ chave: "CVM", valor: "sem dados de escriturador no Formulário Cadastral" });
    if (pares.length) blocos.push({ tipo: "pares", itens: pares });
    return nova({
      consulta: "escriturador_companhia",
      blocos,
      origem: origemDe(meta, ["b3_listed", "cvm_fca"]),
      verNaTela: { rotulo: "Ver a companhia", href: hrefCompanhia(cvm) },
      item: { tipo: "companhia", chave: cvm, nome: nomeDe(c) },
      entidade: { tipo: "companhia", cvm, nome: nomeDe(c) },
      sugestoes: [
        `A ${nomeDe(c)} já trocou de escriturador?`,
        `Liquidez da ${nomeDe(c)}`,
        ...(atual !== "Não informado" && atual !== "Própria empresa"
          ? [`Quantas companhias o ${atual} escritura?`]
          : []),
      ],
    });
  },
});
