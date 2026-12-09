"use client";

// Série diária: a linha de um valor com a faixa mínima–máxima de cada dia e, numa faixa própria abaixo, colunas de
// outra grandeza (sem eixo duplo). Um só SVG: o dia vem da posição do ponteiro ou das setas do teclado, e o tooltip
// global mostra o detalhe. Genérico: quem chama decide o que é valor, faixa, coluna e marca.
import { useId, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useTipApi } from "@/components/charts/Tooltip";

export interface PontoDiario {
  valor: number | null;
  min: number | null;
  max: number | null;
  coluna: number;
  /** Dia com selo: recebe um fundo de destaque. */
  marcado?: boolean;
}

const LARGURA = 1000; // unidades do viewBox; o SVG estica na horizontal
const ALTURA_LINHA = 168;
const VAO = 8;
const ALTURA_COLUNAS = 48;
const ALTURA = ALTURA_LINHA + VAO + ALTURA_COLUNAS;

export function SerieDiaria({
  pontos,
  cor,
  rotulo,
  eixoX,
  formatarEixo,
  dica,
  descrever,
}: {
  pontos: PontoDiario[];
  cor: string;
  /** Descrição do gráfico inteiro, para leitores de tela. */
  rotulo: string;
  /** Rótulos do eixo horizontal: índice do ponto e texto. */
  eixoX: { indice: number; texto: string }[];
  formatarEixo: (v: number) => string;
  dica: (i: number) => ReactNode;
  /** Frase anunciada ao percorrer os dias pelo teclado. */
  descrever: (i: number) => string;
}) {
  const [ativo, setAtivo] = useState<number | null>(null);
  const tip = useTipApi();
  const uid = useId();
  const n = pontos.length;
  const passo = LARGURA / Math.max(1, n);
  const xDe = (i: number) => (i + 0.5) * passo;

  const extremos = pontos
    .flatMap((p) => [p.min ?? p.valor, p.max ?? p.valor])
    .filter((v): v is number => v != null);
  const bruto = { lo: Math.min(...extremos), hi: Math.max(...extremos) };
  const folga = (bruto.hi - bruto.lo || Math.abs(bruto.hi) || 1) * 0.06;
  const lo = bruto.lo - folga;
  const hi = bruto.hi + folga;
  const yDe = (v: number) => ALTURA_LINHA - ((v - lo) / (hi - lo)) * ALTURA_LINHA;
  const grade = [0.2, 0.5, 0.8].map((f) => lo + (hi - lo) * f);
  const maxColuna = Math.max(1, ...pontos.map((p) => p.coluna));

  let linha = "";
  let aberta = false;
  pontos.forEach((p, i) => {
    if (p.valor == null) {
      aberta = false;
      return;
    }
    linha += `${aberta ? "L" : "M"}${Math.round(xDe(i) * 10) / 10} ${Math.round(yDe(p.valor) * 10) / 10}`;
    aberta = true;
  });

  // Cada camada num só path: a página traz centenas de dias e não deve crescer um elemento por dia.
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const selos = pontos
    .map((p, i) => (p.marcado ? `M${r1(i * passo)} 0h${r1(passo)}V${ALTURA_LINHA}H${r1(i * passo)}Z` : ""))
    .join("");
  const faixas = pontos
    .map((p, i) =>
      p.min != null && p.max != null && p.max > p.min
        ? `M${r1(xDe(i))} ${r1(yDe(p.max))}V${r1(yDe(p.min))}`
        : "",
    )
    .join("");
  const coluna = (i: number) => {
    const h = (pontos[i].coluna / maxColuna) * ALTURA_COLUNAS;
    return h > 0 ? `M${r1(i * passo + passo * 0.15)} ${ALTURA}v${-r1(h)}h${r1(passo * 0.7)}v${r1(h)}Z` : "";
  };
  const colunas = pontos.map((_p, i) => coluna(i)).join("");

  const mostrarEm = (i: number, x: number, y: number) => {
    setAtivo(i);
    tip?.mostrar(x, y, dica(i));
  };
  const aoMover = (ev: PointerEvent<SVGSVGElement>) => {
    const r = ev.currentTarget.getBoundingClientRect();
    const i = Math.min(n - 1, Math.max(0, Math.floor(((ev.clientX - r.left) / r.width) * n)));
    mostrarEm(i, ev.clientX, ev.clientY);
  };
  const aoTeclar = (ev: KeyboardEvent<HTMLDivElement>) => {
    const atual = ativo ?? n;
    const novo = { ArrowLeft: atual - 1, ArrowRight: atual + 1, Home: 0, End: n - 1 }[ev.key];
    if (novo === undefined || !n) return;
    ev.preventDefault();
    const i = Math.min(n - 1, Math.max(0, novo));
    const svg = ev.currentTarget.querySelector("svg");
    const r = svg?.getBoundingClientRect();
    if (r) mostrarEm(i, r.left + (xDe(i) / LARGURA) * r.width, r.top + yDe(pontos[i].valor ?? lo));
  };
  const sair = () => {
    setAtivo(null);
    tip?.esconder();
  };

  return (
    <div
      className={`serie-diaria${ativo === null ? "" : " ativo"}`}
      tabIndex={0}
      role="group"
      aria-label={`${rotulo} Use as setas para percorrer os dias.`}
      onKeyDown={aoTeclar}
      onBlur={sair}
    >
      <div className="sd-eixo-y" aria-hidden="true" style={{ height: ALTURA }}>
        {grade.map((v) => (
          <span key={v} style={{ top: yDe(v) }}>
            {formatarEixo(v)}
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${LARGURA} ${ALTURA}`}
        preserveAspectRatio="none"
        style={{ height: ALTURA }}
        role="img"
        aria-labelledby={`${uid}-t`}
        onPointerMove={aoMover}
        onPointerLeave={sair}
      >
        <title id={`${uid}-t`}>{rotulo}</title>
        <path className="selo" d={selos} />
        {grade.map((v) => (
          <line
            key={v}
            className="grade"
            x1={0}
            x2={LARGURA}
            y1={yDe(v)}
            y2={yDe(v)}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <path className="faixa" d={faixas} stroke={cor} vectorEffect="non-scaling-stroke" />
        <path className="linha" d={linha} stroke={cor} vectorEffect="non-scaling-stroke" />
        <path className="barras" d={colunas} fill={cor} />
        {ativo !== null ? <path className="barra-ativa" d={coluna(ativo)} fill={cor} /> : null}
        {ativo !== null ? (
          <line
            className="guia"
            x1={xDe(ativo)}
            x2={xDe(ativo)}
            y1={0}
            y2={ALTURA}
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
      </svg>
      <div className="sd-eixo-x" aria-hidden="true">
        {eixoX.map((e) => (
          <span key={e.indice} style={{ left: `${(e.indice / Math.max(1, n)) * 100}%` }}>
            {e.texto}
          </span>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {ativo === null ? "" : descrever(ativo)}
      </p>
    </div>
  );
}
