// O export publicado vai sem a pré-busca do Next e sem o index.txt das páginas de detalhe (scripts/podar-export.mjs).
// Os links da mesma aba para essas páginas precisam ser <a> comuns (LinkInterno), senão o Next pediria o arquivo apagado.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { ehPaginaDeDetalhe } from "@/components/layout/LinkInterno";
import { alvos } from "../../scripts/podar-export.mjs";

describe("podar-export", () => {
  const raiz = mkdtempSync(join(tmpdir(), "out-"));
  afterAll(() => rmSync(raiz, { recursive: true, force: true }));
  const criar = (caminho: string) => {
    mkdirSync(join(raiz, caminho, ".."), { recursive: true });
    writeFileSync(join(raiz, caminho), "x");
  };

  it("apaga a pré-busca em qualquer nível e o index.txt só das páginas de detalhe", () => {
    for (const c of [
      "index.html",
      "index.txt",
      "__next._tree.txt",
      "__next.__PAGE__.txt",
      "acoes/index.html",
      "acoes/index.txt",
      "acoes/__next.acoes/__PAGE__.txt",
      "acoes/9512/index.html",
      "acoes/9512/index.txt",
      "acoes/9512/__next._tree.txt",
      "acoes/9512/__next.acoes/$d$codigoCvm/__PAGE__.txt",
      "bdrs/AAPL34/index.html",
      "bdrs/AAPL34/index.txt",
      "relatorios/2026-11/index.txt",
      "data/acoes.json",
    ]) {
      criar(c);
    }
    const apagar = alvos(raiz)
      .map((c: string) => relative(raiz, c).split(sep).join("/"))
      .sort();
    expect(apagar).toEqual([
      "__next.__PAGE__.txt",
      "__next._tree.txt",
      "acoes/9512/__next._tree.txt",
      "acoes/9512/__next.acoes",
      "acoes/9512/index.txt",
      "acoes/__next.acoes",
      "bdrs/AAPL34/index.txt",
    ]);
  });
});

describe("ehPaginaDeDetalhe", () => {
  it("reconhece só as páginas de detalhe de ações e BDRs", () => {
    for (const h of [
      "/acoes/9512/",
      "/bdrs/AAPL34/",
      "/bdrs/AAPL34",
      "/acoes/9512/#volume",
      "/bdrs/X/?a=1",
    ]) {
      expect(ehPaginaDeDetalhe(h), h).toBe(true);
    }
    for (const h of [
      "/acoes/",
      "/bdrs/",
      "/acoes/?bank=Itaú",
      "/bdrs/?dep=X",
      "/relatorios/2026-11/",
      "/",
      "/acoes/9512/x/",
    ]) {
      expect(ehPaginaDeDetalhe(h), h).toBe(false);
    }
  });
});
