// Link na mesma aba, sem pré-busca. As páginas de detalhe (/acoes/<cvm>/ e /bdrs/<ticker>/) são publicadas sem o
// arquivo de navegação do Next (index.txt, apagado por scripts/podar-export.mjs para reduzir o deploy): para elas,
// um <a> comum carrega a página inteira, sem pedir antes um arquivo que não existe.
import Link from "next/link";
import type { ComponentProps } from "react";

/** /acoes/<cvm>/ ou /bdrs/<ticker>/, com ou sem consulta e âncora; não pega as listas (/acoes/?bank=...). */
export function ehPaginaDeDetalhe(href: string): boolean {
  return /^\/(acoes|bdrs)\/[^/?#]+\/?(?:[?#].*)?$/.test(href);
}

type Props = Omit<ComponentProps<"a">, "href"> & { href: string };

export function LinkInterno({ href, ...resto }: Props) {
  if (ehPaginaDeDetalhe(href)) return <a href={href} {...resto} />;
  return <Link href={href} prefetch={false} {...resto} />;
}
