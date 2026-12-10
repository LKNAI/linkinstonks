import * as z from "zod/mini";
import { GLOSSARIO, verbetePorId } from "../glossario";
import { nova, semDado } from "../resposta";
import type { Bloco } from "../tipos";
import { definir } from "./comum";

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const glossario = definir({
  id: "glossario",
  descricao: "Definição de um termo usado no linkinstonks, com o texto da metodologia ou de Sobre.",
  params: z.object({ termo: z.enum(GLOSSARIO.map((v) => v.id) as [string, ...string[]]) }),
  arquivos: () => [],
  async executar({ termo }) {
    const v = verbetePorId(termo);
    if (!v) return semDado("Não há essa definição no linkinstonks.");
    const blocos: Bloco[] = [
      { tipo: "fato", valor: v.titulo },
      ...v.trechos.map((t): Bloco =>
        t.rotulo
          ? { tipo: "pares", itens: [{ chave: t.rotulo, valor: maiuscula(t.texto) }] }
          : { tipo: "texto", texto: t.texto },
      ),
    ];
    return nova({
      consulta: "glossario",
      blocos,
      origem: {
        fontes: [
          v.trechos.every((t) => t.origem === "aprovado")
            ? "Glossário do linkinstonks"
            : "Metodologia do linkinstonks",
        ],
        data: null,
        rotulo: "",
      },
      verNaTela: v.link,
      sugestoes: [
        "O que é escriturador?",
        "O que significa presença alta?",
        "O que é faixa de ticket?",
      ].filter((s) => !v.termos.test(s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase())),
    });
  },
});
