// Montagem das respostas: origem (fonte e data), resposta "sem dado" e o texto puro para copiar.
import { formatDate, rotuloMes } from "@/lib/format";
import { NOME_FONTE } from "@/lib/rotulos";
import type { Meta } from "@/lib/schemas";
import type { Bloco, Origem, Resposta } from "./tipos";

export function nova(r: Partial<Resposta> & Pick<Resposta, "blocos">): Resposta {
  return {
    tipo: "resposta",
    consulta: null,
    origem: null,
    verNaTela: null,
    item: null,
    sugestoes: [],
    entidade: null,
    ...r,
  };
}

/** Fontes do meta.json pelos ids (`b3_listed`, `cvm_fca`…), com a data mais antiga entre elas: a resposta não
 * se diz mais nova do que a fonte mais velha que usou. */
export function origemDe(meta: Meta | null, ids: readonly string[], rotulo = "dados de"): Origem {
  const datas = ids
    .map((id) => meta?.fontes[id]?.ultimo_sucesso)
    .filter((d): d is string => !!d)
    .sort();
  return { fontes: ids.map((id) => NOME_FONTE[id] ?? id), data: datas[0] ?? null, rotulo };
}

export const dataLegivel = (d: string): string => (d.length === 7 ? rotuloMes(d) : formatDate(d));

/** "Fonte: B3 · Empresas listadas e CVM · Formulário Cadastral · dados de 09/12/2026" */
export function textoOrigem(o: Origem): string {
  const fontes =
    o.fontes.length > 1 ? `${o.fontes.slice(0, -1).join(", ")} e ${o.fontes.at(-1)}` : (o.fontes[0] ?? "");
  return `Fonte: ${fontes}${o.data ? ` · ${o.rotulo} ${dataLegivel(o.data)}` : ""}`;
}

/** Quando o dado não existe no linkinstonks: diz isso e aponta o caminho mais próximo. */
export function semDado(motivo: string, extra: Partial<Resposta> = {}): Resposta {
  return nova({
    tipo: "sem_dado",
    blocos: [{ tipo: "texto", texto: motivo }],
    ...extra,
  });
}

function blocoEmTexto(b: Bloco): string[] {
  switch (b.tipo) {
    case "fato":
      return [[b.titulo, [b.valor, b.complemento].filter(Boolean).join(" · ")].filter(Boolean).join(": ")];
    case "texto":
      return [b.texto];
    case "pares":
      return b.itens.map((p) => `${p.chave}: ${p.valor}`);
    case "tabela":
      return [
        b.colunas.map((c) => c.rotulo).join(" | "),
        ...b.linhas.map((l) => l.celulas.join(" | ")),
        ...(b.total > b.linhas.length ? [`(${b.linhas.length} de ${b.total})`] : []),
      ];
    case "lista":
      return [
        ...(b.titulo ? [b.titulo] : []),
        ...(b.itens.length ? b.itens.map((i) => `- ${i.texto}`) : b.vazio ? [b.vazio] : []),
      ];
    case "serie":
      return [`${b.titulo}: ${b.rotulos.map((r, i) => `${r} ${b.textos[i]}`).join(", ")}`];
    case "aviso":
      return [`Nota: ${b.texto}`];
    case "escolha":
      return [b.pergunta, ...b.opcoes.map((o) => `- ${o.rotulo}`)];
  }
}

/** Texto puro da resposta, com a origem, para o botão "copiar". */
export function paraTexto(r: Resposta): string {
  return [
    ...(r.frase ? [r.frase, ""] : []),
    ...r.blocos.flatMap(blocoEmTexto),
    ...(r.origem ? [textoOrigem(r.origem)] : []),
  ].join("\n");
}
