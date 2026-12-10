// `Dados` do assistente para os testes: lê data/public e data/snapshots_site do disco, como o navegador leria
// /data, e registra cada arquivo lido. Os índices gerados na build (search-index.json, assistente.json e o índice
// dos snapshots) são montados aqui com as mesmas funções dos scripts.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { montarIndice } from "../scripts/gen-busca.mjs";
import { montarIndiceAssistente } from "../scripts/gen-assistente.mjs";
import { prepararReconhecedor, type Reconhecedor } from "@/lib/assistente/entidades";
import { ARQUIVO_DE, type Dados } from "@/lib/assistente/tipos";
import type { IndiceBusca } from "@/lib/busca";
import {
  acoesDocSchema,
  acoesResumoDocSchema,
  bdrsDocSchema,
  eventosDocSchema,
  historicoDocSchema,
  instituicoesDocSchema,
  metaSchema,
  pregoesIndiceSchema,
  pregoesMesSchema,
  relatorioSchema,
  snapshotAcoesSchema,
  snapshotBdrsSchema,
} from "@/lib/schemas";
import { expandirAcoes, expandirLinhas, type IndiceSnapshots } from "@/lib/snapshots";

const raiz = join(__dirname, "..", "..", "data");
const ler = (...p: string[]): unknown => JSON.parse(readFileSync(join(raiz, ...p), "utf8"));
const pub = (...p: string[]) => ler("public", ...p);

let cacheBusca: IndiceBusca | null = null;
export function indiceBusca(): IndiceBusca {
  cacheBusca ??= montarIndice(
    acoesDocSchema.parse(pub("acoes.json")).companhias,
    bdrsDocSchema.parse(pub("bdrs.json")).bdrs,
    instituicoesDocSchema.parse(pub("instituicoes.json")).instituicoes,
  ) as IndiceBusca;
  return cacheBusca;
}

let cacheRec: Reconhecedor | null = null;
export function reconhecedor(): Reconhecedor {
  cacheRec ??= prepararReconhecedor(
    indiceBusca(),
    instituicoesDocSchema.parse(pub("instituicoes.json")).instituicoes,
  );
  return cacheRec;
}

function indiceSnapshots(): IndiceSnapshots {
  const pasta = join(raiz, "snapshots_site");
  const meses = existsSync(pasta) ? readdirSync(pasta).sort().slice(-36) : [];
  return {
    meses: meses.toReversed().map((mes) => {
      const info = (nome: string) => {
        if (!existsSync(join(pasta, mes, `${nome}.json`))) return null;
        const doc = ler("snapshots_site", mes, `${nome}.json`) as {
          reconstituido: boolean;
          coletado_em: string | null;
          linhas: unknown[];
        };
        return { reconstituido: doc.reconstituido, coletado_em: doc.coletado_em, n: doc.linhas.length };
      };
      return { mes, acoes: info("acoes"), bdrs: info("bdrs") };
    }),
  };
}

const memo = new Map<string, unknown>();
const uma = <T>(chave: string, f: () => T): Promise<T> => {
  if (!memo.has(chave)) memo.set(chave, f());
  return Promise.resolve(memo.get(chave) as T);
};

export const dadosDoDisco: Dados = {
  meta: () => uma("meta", () => metaSchema.parse(pub("meta.json"))),
  acoes: () => uma("acoes", () => acoesDocSchema.parse(pub("acoes.json")).companhias),
  resumoLiquidez: () => uma("resumo", () => acoesResumoDocSchema.parse(pub("acoes_liquidez_resumo.json"))),
  bdrs: () => uma("bdrs", () => bdrsDocSchema.parse(pub("bdrs.json"))),
  historico: () =>
    uma("hist", () => historicoDocSchema.parse(pub("acoes_historico_escrituradores.json")).companhias),
  instituicoes: () => uma("inst", () => instituicoesDocSchema.parse(pub("instituicoes.json")).instituicoes),
  eventos: () => uma("eventos", () => eventosDocSchema.parse(pub("eventos.json")).eventos),
  indice: () =>
    uma("indice", () => {
      const rel = readdirSync(join(raiz, "public", "relatorios"))
        .filter((n) => n.endsWith(".json"))
        .map((n) => n.slice(0, 7));
      return montarIndiceAssistente(bdrsDocSchema.parse(pub("bdrs.json")).bdrs, rel);
    }),
  busca: () => uma("busca", indiceBusca),
  relatorio: (mes) => uma(`rel:${mes}`, () => relatorioSchema.parse(pub("relatorios", `${mes}.json`))),
  pregoesIndice: (cat) =>
    uma(`pi:${cat}`, () => pregoesIndiceSchema.parse(pub("pregoes", cat, "indice.json"))),
  pregoesMes: (cat, mes) =>
    uma(`pm:${cat}:${mes}`, () => pregoesMesSchema.parse(pub("pregoes", cat, `${mes}.json`))),
  snapshots: () => uma("snaps", indiceSnapshots),
  snapAcoes: (mes) =>
    uma(`sa:${mes}`, () =>
      expandirAcoes(
        snapshotAcoesSchema.parse(expandirLinhas(ler("snapshots_site", mes, "acoes.json"), "companhias")),
      ),
    ),
  snapBdrs: (mes) =>
    uma(`sb:${mes}`, () => {
      const d = snapshotBdrsSchema.parse(expandirLinhas(ler("snapshots_site", mes, "bdrs.json"), "bdrs"));
      return {
        mes: d.mes,
        reconstituido: d.reconstituido,
        coletado_em: d.coletado_em,
        meses: d.meses,
        quartis: d.ticket_quartis ?? {},
        minNegocios: d.min_negocios_mes ?? null,
        bdrs: d.bdrs.map((b) => ({
          ...b,
          negocios_mensal: null,
          meses_negocios_suspeitos: [],
          perfil: b.perfil ?? null,
          volume_mes_parcial: null,
        })),
      };
    }),
};

/** Os mesmos dados, anotando cada arquivo lido (os caminhos de /data). */
export function comRegistro(d: Dados = dadosDoDisco): { dados: Dados; lidos: Set<string> } {
  const lidos = new Set<string>();
  const dados = Object.fromEntries(
    (Object.keys(ARQUIVO_DE) as (keyof Dados)[]).map((k) => [
      k,
      (...a: string[]) => {
        lidos.add(ARQUIVO_DE[k](...a));
        return (d[k] as (...x: string[]) => Promise<unknown>)(...a);
      },
    ]),
  ) as unknown as Dados;
  return { dados, lidos };
}

/** Dados que falham num arquivo, para testar a mensagem de erro de carga. */
export function falhandoEm(metodo: keyof Dados): Dados {
  return {
    ...dadosDoDisco,
    [metodo]: () => Promise.reject(new Error("HTTP 500")),
  };
}
