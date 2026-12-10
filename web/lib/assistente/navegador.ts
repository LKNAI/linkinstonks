// `Dados` do assistente no navegador: os arquivos de /data pelo cache de lib/data.ts (cada um baixado uma vez por
// sessão e validado por zod) e os índices gerados na build. Cada consulta pede só o arquivo de que precisa.
import { carregar, carregarCaminho } from "@/lib/data";
import type { IndiceBusca } from "@/lib/busca";
import { carregarAcoes, carregarBdrs, carregarIndice } from "@/lib/snapshots";
import type { Categoria, Dados, IndiceAssistente } from "./tipos";

const schemas = () => import("@/lib/schemas");

const indices = new Map<string, Promise<unknown>>();
/** Índices gerados na build (sem contrato em schemas/): só confere que a resposta é JSON. */
function indiceDaBuild<T>(caminho: string): Promise<T> {
  let p = indices.get(caminho) as Promise<T> | undefined;
  if (!p) {
    p = fetch(`/data/${caminho}`).then((r) => {
      if (!r.ok) throw new Error(`${caminho}: HTTP ${r.status}`);
      return r.json() as Promise<T>;
    });
    p.catch(() => indices.delete(caminho));
    indices.set(caminho, p);
  }
  return p;
}

export const dadosDoNavegador: Dados = {
  meta: () => carregar("meta.json"),
  acoes: () => carregar("acoes.json").then((d) => d.companhias),
  resumoLiquidez: () => carregar("acoes_liquidez_resumo.json"),
  bdrs: () => carregar("bdrs.json"),
  historico: () => carregar("acoes_historico_escrituradores.json").then((d) => d.companhias),
  instituicoes: () => carregar("instituicoes.json").then((d) => d.instituicoes),
  eventos: () => carregar("eventos.json").then((d) => d.eventos),
  indice: () => indiceDaBuild<IndiceAssistente>("assistente.json"),
  busca: () => indiceDaBuild<IndiceBusca>("search-index.json"),
  relatorio: (mes) =>
    carregarCaminho(`relatorios/${mes}.json`, () => schemas().then((m) => m.relatorioSchema)),
  pregoesIndice: (cat: Categoria) =>
    carregarCaminho(`pregoes/${cat}/indice.json`, () => schemas().then((m) => m.pregoesIndiceSchema)),
  pregoesMes: (cat: Categoria, mes) =>
    carregarCaminho(`pregoes/${cat}/${mes}.json`, () => schemas().then((m) => m.pregoesMesSchema)),
  snapshots: carregarIndice,
  snapAcoes: carregarAcoes,
  snapBdrs: carregarBdrs,
};
