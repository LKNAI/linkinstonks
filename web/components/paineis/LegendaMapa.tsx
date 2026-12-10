// Legenda do mapa de calor de BDRs, num módulo próprio: o catálogo /design a mostra sem baixar o mapa inteiro
// (orçamento de 200 KB gzip por rota).
import { LIMITE_VARIACAO, PASSOS_INTENSIDADE, type ModoMapa } from "@/lib/mapa";

export function LegendaMapa({ modo }: { modo: ModoMapa }) {
  return (
    <div className="mapa-legenda">
      {modo === "intensidade" ? (
        <>
          <span>menor</span>
          <span className="mapa-esc" aria-hidden="true">
            {Array.from({ length: PASSOS_INTENSIDADE }, (_, i) => (
              <i key={i} style={{ background: `var(--seq-${i + 1})` }} />
            ))}
          </span>
          <span>pico do próprio BDR</span>
        </>
      ) : (
        <>
          <span>×0,25</span>
          <span className="mapa-esc" aria-hidden="true">
            {["frio-3", "frio-2", "frio-1", "neutro", "quente-1", "quente-2", "quente-3"].map((c) => (
              <i key={c} style={{ background: `var(--div-${c})` }} />
            ))}
          </span>
          <span>×{LIMITE_VARIACAO}</span>
          <span>×1 = igual à média dos 12 meses anteriores</span>
          <span className="mapa-chave">
            <i className="mapa-chave-semref" aria-hidden="true" /> sem os 12 meses anteriores
          </span>
        </>
      )}
      <span className="mapa-chave">
        <i className="mapa-chave-vazia" aria-hidden="true" /> sem negócios
      </span>
    </div>
  );
}
