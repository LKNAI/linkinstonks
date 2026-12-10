// Carregamento dos JSON de /data com validação por zod. Cada arquivo é buscado uma vez por sessão.
"use client";

import { startTransition, useEffect, useState } from "react";
import type { ZodMiniType } from "zod/mini";

// Os schemas (zod) são baixados sob demanda, em paralelo com o fetch do JSON: ficam fora do JS inicial
// (orçamento de 200 KB gzip por rota) e ninguém espera por eles.
const SCHEMAS = {
  "acoes.json": () => import("@/lib/schemas").then((m) => m.acoesDocSchema),
  "acoes_liquidez_resumo.json": () => import("@/lib/schemas").then((m) => m.acoesResumoDocSchema),
  "bdrs.json": () => import("@/lib/schemas").then((m) => m.bdrsDocSchema),
  "meta.json": () => import("@/lib/schemas").then((m) => m.metaSchema),
  "eventos.json": () => import("@/lib/schemas").then((m) => m.eventosDocSchema),
  "acoes_historico_escrituradores.json": () => import("@/lib/schemas").then((m) => m.historicoDocSchema),
  "instituicoes.json": () => import("@/lib/schemas").then((m) => m.instituicoesDocSchema),
} as const;

export type Arquivo = keyof typeof SCHEMAS;
export type Doc<A extends Arquivo> =
  Awaited<ReturnType<(typeof SCHEMAS)[A]>> extends ZodMiniType<infer T> ? T : never;

export type Estado<T> =
  { estado: "carregando" } | { estado: "erro"; mensagem: string } | { estado: "ok"; dados: T };

const cache = new Map<string, Promise<unknown>>();

export function carregar<A extends Arquivo>(arquivo: A): Promise<Doc<A>> {
  return carregarCaminho(arquivo, SCHEMAS[arquivo] as unknown as () => Promise<ZodMiniType<Doc<A>>>);
}

/**
 * Qualquer arquivo de /data (por exemplo `relatorios/2026-11.json`), validado pelo schema que `schema()` traz
 * sob demanda. Mesmo cache de `carregar`: cada caminho é buscado uma vez por sessão.
 */
export function carregarCaminho<T>(caminho: string, schema: () => Promise<ZodMiniType<T>>): Promise<T> {
  let p = cache.get(caminho) as Promise<T> | undefined;
  if (!p) {
    const json = fetch(`/data/${caminho}`).then((r) => {
      if (!r.ok) throw new Error(`${caminho}: HTTP ${r.status}`);
      return r.json();
    });
    p = Promise.all([json, schema()]).then(([j, s]) => s.parse(j));
    p.catch(() => cache.delete(caminho)); // permite nova tentativa
    cache.set(caminho, p);
  }
  return p;
}

export function useDados<A extends Arquivo>(arquivo: A): Estado<Doc<A>> {
  const [estado, setEstado] = useState<Estado<Doc<A>>>({ estado: "carregando" });
  useEffect(() => {
    let vivo = true;
    carregar(arquivo).then(
      // Em transição o React renderiza o painel em fatias de ~5 ms, sem monopolizar a thread principal
      // (tarefas longas pesam no TBT do Lighthouse); o "carregando" continua visível até a troca.
      (dados) => vivo && startTransition(() => setEstado({ estado: "ok", dados })),
      (e: unknown) =>
        vivo && setEstado({ estado: "erro", mensagem: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      vivo = false;
    };
  }, [arquivo]);
  return estado;
}
