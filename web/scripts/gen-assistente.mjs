// Gera public/data/assistente.json, o índice do assistente de perguntas. Roda depois do copy-data, e a build falha
// acima do orçamento. Só reorganiza campos já publicados: nada é calculado aqui.
//   - relatorios: os meses com relatório mensal (o navegador não consegue listar a pasta);
//   - bdrs: ticker, depositária, fonte da depositária, tipo e volume de 24 meses de cada BDR, tirados de bdrs.json,
//     para responder "qual a depositária do AAPL34?" sem baixar os 200 KB do arquivo completo.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

export const LIMITE_GZIP_ASSISTENTE = 30 * 1024;

/** Valores repetidos (depositária, fonte) viram índices de uma lista. */
export function montarIndiceAssistente(bdrs, relatorios) {
  const depositarias = [...new Set(bdrs.map((b) => b.depositaria))].sort();
  const fontes = [...new Set(bdrs.map((b) => b.fonte_depositaria))].sort();
  return {
    relatorios: [...relatorios].sort(),
    bdrs: {
      depositarias,
      fontes,
      linhas: bdrs.map((b) => [
        b.ticker,
        depositarias.indexOf(b.depositaria),
        fontes.indexOf(b.fonte_depositaria),
        b.tipo,
        b.volume_24m,
      ]),
    },
  };
}

function principal() {
  const aqui = dirname(fileURLToPath(import.meta.url));
  const pub = join(aqui, "..", "public", "data");
  const pastaRel = join(pub, "relatorios");
  const relatorios = existsSync(pastaRel)
    ? readdirSync(pastaRel)
        .filter((n) => /^\d{4}-\d{2}\.json$/.test(n))
        .map((n) => n.slice(0, 7))
    : [];
  const indice = montarIndiceAssistente(
    JSON.parse(readFileSync(join(pub, "bdrs.json"), "utf8")).bdrs,
    relatorios,
  );
  const texto = `${JSON.stringify(indice)}\n`;
  const gz = gzipSync(texto, { level: 9 }).length;
  if (gz > LIMITE_GZIP_ASSISTENTE) {
    console.error(`gen-assistente: índice com ${(gz / 1024).toFixed(0)} KB gzip; orçamento: 30 KB`);
    process.exit(1);
  }
  writeFileSync(join(pub, "assistente.json"), texto);
  console.log(
    `gen-assistente: ${indice.bdrs.linhas.length} BDRs, ${relatorios.length} relatório(s), ${(gz / 1024).toFixed(1)} KB gzip`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
