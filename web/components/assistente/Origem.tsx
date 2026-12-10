"use client";

// Rodapé de uma resposta do assistente: fonte e data, "ver na tela", copiar e a estrela da "Minha lista".
// Separado do painel para o catálogo /design mostrá-lo sem baixar o motor.
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Estrela } from "@/components/acompanhamento/Estrela";
import { dataLegivel, paraTexto } from "@/lib/assistente/resposta";
import type { Resposta } from "@/lib/assistente/tipos";
import { LinkInterno } from "@/components/layout/LinkInterno";

function Copiar({ texto }: { texto: string }) {
  const [copiou, setCopiou] = useState<boolean | null>(null);
  useEffect(() => {
    if (copiou === null) return;
    const t = window.setTimeout(() => setCopiou(null), 2000);
    return () => window.clearTimeout(t);
  }, [copiou]);
  const copiar = () =>
    navigator.clipboard?.writeText(texto).then(
      () => setCopiou(true),
      () => setCopiou(false),
    ) ?? setCopiou(false);
  return (
    <>
      <button type="button" className="assist-acao" onClick={() => void copiar()}>
        {copiou ? (
          <Check size={16} strokeWidth={1.5} aria-hidden />
        ) : (
          <Copy size={16} strokeWidth={1.5} aria-hidden />
        )}
        {copiou ? "Copiado" : "Copiar"}
      </button>
      <span className="sr-only" role="status">
        {copiou === true ? "Resposta copiada." : copiou === false ? "Não foi possível copiar." : ""}
      </span>
    </>
  );
}

export function Origem({ r }: { r: Resposta }) {
  const acoes = r.tipo === "resposta";
  if (!r.origem && !r.verNaTela && !acoes) return null;
  const o = r.origem;
  const fontes = o
    ? o.fontes.length > 1
      ? `${o.fontes.slice(0, -1).join(", ")} e ${o.fontes.at(-1)}`
      : (o.fontes[0] ?? "")
    : "";
  return (
    <footer className="assist-origem">
      {o ? (
        <p>
          Fonte: {fontes}
          {o.data ? ` · ${o.rotulo} ${dataLegivel(o.data)}` : ""}
        </p>
      ) : null}
      <div className="assist-acoes">
        {r.verNaTela ? (
          <LinkInterno href={r.verNaTela.href} className="assist-ver">
            {r.verNaTela.rotulo}
          </LinkInterno>
        ) : null}
        {acoes ? <Copiar texto={paraTexto(r)} /> : null}
        {acoes && r.item ? <Estrela item={r.item} /> : null}
      </div>
    </footer>
  );
}
