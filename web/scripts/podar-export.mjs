// Depois da build: apaga do export (web/out) os arquivos de navegação do Next que o site não usa, para reduzir o
// tamanho de cada deploy (cerca de 290 MB antes, quase tudo em páginas de detalhe gravadas três vezes).
//   1. Pré-busca (`__next.*`, arquivos e pastas): todos os links usam prefetch={false} e, mesmo assim, o Next 16
//      grava esses arquivos em pastas e o cliente os pede com pontos, o que já dava 404 (ADR 0002).
//   2. `index.txt` das páginas de detalhe (/acoes/<cvm>/ e /bdrs/<ticker>/): só serviria à navegação sem recarregar.
//      Os links para elas abrem em nova aba ou são <a> comuns (components/layout/LinkInterno.tsx); se algum link
//      do Next pedir o arquivo, o Next recarrega a página inteira.
// Uso: node scripts/podar-export.mjs [pasta]  (padrão: web/out)
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = process.argv[2] ?? join(aqui, "..", "out");

/** Tamanho em bytes e número de arquivos de um caminho (arquivo ou pasta). */
function medir(caminho) {
  const st = statSync(caminho);
  if (!st.isDirectory()) return { bytes: st.size, arquivos: 1 };
  let bytes = 0;
  let arquivos = 0;
  for (const nome of readdirSync(caminho)) {
    const m = medir(join(caminho, nome));
    bytes += m.bytes;
    arquivos += m.arquivos;
  }
  return { bytes, arquivos };
}

/** Caminhos a apagar, sem apagar nada. Exportada para o teste. */
export function alvos(pasta) {
  const lista = [];
  const visitar = (dir, profundidade, secao) => {
    for (const nome of readdirSync(dir)) {
      const caminho = join(dir, nome);
      if (nome.startsWith("__next.")) {
        lista.push(caminho);
        continue;
      }
      const ehPasta = statSync(caminho).isDirectory();
      if (!ehPasta) {
        if (nome === "index.txt" && profundidade === 2 && (secao === "acoes" || secao === "bdrs")) {
          lista.push(caminho);
        }
        continue;
      }
      visitar(caminho, profundidade + 1, profundidade === 0 ? nome : secao);
    }
  };
  visitar(pasta, 0, null);
  return lista;
}

const mesmo = (a, b) => resolve(a).toLowerCase() === resolve(b).toLowerCase();
if (process.argv[1] && mesmo(fileURLToPath(import.meta.url), process.argv[1])) {
  if (!existsSync(raiz)) {
    console.error(`podar-export: pasta não encontrada: ${raiz}`);
    process.exit(1);
  }
  let bytes = 0;
  let arquivos = 0;
  for (const caminho of alvos(raiz)) {
    const m = medir(caminho);
    bytes += m.bytes;
    arquivos += m.arquivos;
    rmSync(caminho, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
  const resto = medir(raiz);
  const mb = (b) => (b / 1024 / 1024).toFixed(1);
  console.log(
    `podar-export: ${arquivos} arquivos apagados (${mb(bytes)} MB); ficam ${resto.arquivos} arquivos (${mb(resto.bytes)} MB)`,
  );
}
