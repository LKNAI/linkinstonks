// O glossário do assistente não escreve definições: cada trecho é cópia literal da origem que declara.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GLOSSARIO, verbeteDe, type OrigemTrecho } from "@/lib/assistente/glossario";
import { normalizar } from "@/lib/assistente/texto";

const raiz = join(__dirname, "..", "..", "..");
const ler = (...p: string[]) => readFileSync(join(raiz, ...p), "utf8");

/** Texto corrido, sem marcação de Markdown nem de JSX, com os espaços colapsados. */
const plano = (s: string) =>
  s
    .replace(/\{" "\}/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&")
    .replace(/[*`]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ");

const FONTES: Record<OrigemTrecho, string> = {
  metodologia: plano(ler("docs", "metodologia.md")),
  sobre: plano(ler("web", "app", "sobre", "page.tsx")),
  // Só as seções com os textos aprovados pelo dono: a 3 da Etapa 0 e a 6 da Etapa 1.
  aprovado: plano(
    ler("docs", "assistente-etapa0.md").split("## 3. Glossário")[1].split("## 4.")[0] +
      ler("docs", "assistente-etapa1.md").split("## 6. Decisões para o dono")[1].split("## 7.")[0],
  ),
};

describe("glossário do assistente", () => {
  const trechos = GLOSSARIO.flatMap((v) => v.trechos.map((t) => ({ id: v.id, ...t })));

  it.each(trechos.map((t) => [`${t.id}: ${t.texto.slice(0, 50)}`, t] as const))(
    "trecho copiado da origem: %s",
    (_, t) => {
      expect(FONTES[t.origem], `${t.origem} não contém o trecho`).toContain(plano(t.texto).trim());
    },
  );

  it("ids únicos e links para /sobre", () => {
    const ids = GLOSSARIO.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const v of GLOSSARIO) expect(v.link.href.startsWith("/sobre/"), v.id).toBe(true);
  });

  it("as âncoras dos links existem em /sobre", () => {
    const sobre = ler("web", "app", "sobre", "page.tsx");
    for (const v of GLOSSARIO) {
      const ancora = v.link.href.split("#")[1];
      if (ancora) expect(sobre, `${v.id} → #${ancora}`).toContain(`"${ancora}"`);
    }
  });

  it.each([
    ["o que é escriturador", "escriturador"],
    ["o que significa presença alta", "categorias"],
    ["o que é ticket médio", "ticket_medio"],
    ["o que é BDR não patrocinado", "patrocinado"],
    ["o que é depositária", "depositaria"],
    ["o que é o mapa de calor", "mapa"],
    ["o que é variação na abertura", "fatos_do_dia"],
    ["o que é o FCA", "fca"],
  ])("«%s» → %s", (pergunta, id) => {
    expect(verbeteDe(` ${normalizar(pergunta)} `)?.id).toBe(id);
  });
});
