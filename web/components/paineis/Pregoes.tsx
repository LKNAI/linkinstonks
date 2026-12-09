"use client";

// Seção "Pregões" das páginas de BDR e de companhia: fatos do dia (ADR 0013). A build entrega as linhas compactas da
// janela; as medidas saem de lib/pregoes.ts. A tabela é a alternativa do gráfico e começa pelos pregões recentes.
import { useId, useMemo, useState } from "react";
import { SerieDiaria } from "@/components/charts/SerieDiaria";
import { TipConteudo } from "@/components/charts/Tooltip";
import { abreviaMes, formatBRL, formatDate, formatInt, formatTicket, formatVariacaoPct } from "@/lib/format";
import { fatosDoDia, type FatoDoDia } from "@/lib/pregoes";
import type { Pregoes as DadosPregoes } from "@/lib/servidor";

const RECENTES = 10; // linhas da tabela antes de "mostrar todos": o HTML de cada página fica pequeno

const pct = (v: number | null) => (v === null ? "—" : formatVariacaoPct(v));
const preco = (v: number | null) => (v === null ? "—" : formatBRL(v));
const posicaoTexto = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);

function Posicao({ valor }: { valor: number | null }) {
  if (valor === null) return <span className="muted">—</span>;
  return (
    <>
      <span className="posbar" aria-hidden="true">
        <i style={{ left: `${valor * 100}%` }} />
      </span>
      {posicaoTexto(valor)}
    </>
  );
}

function dica(f: FatoDoDia, ticker: string) {
  if (f.fechamento === null)
    return (
      <TipConteudo
        titulo={`${ticker} · ${formatDate(f.data)}`}
        linhas={[
          ["Só no fracionário", "sem preço do lote padrão"],
          ["Volume", formatTicket(f.volume)],
          ["Negócios", formatInt(f.negocios)],
        ]}
      />
    );
  return (
    <TipConteudo
      titulo={`${ticker} · ${formatDate(f.data)}`}
      linhas={[
        ["Fechamento", preco(f.fechamento)],
        ["No dia", pct(f.varDia)],
        ["Na abertura", `${pct(f.varAbertura)}${f.salto ? " (sem ajuste)" : ""}`],
        ["No pregão", pct(f.varPregao)],
        ["Mínima – máxima", `${preco(f.minima)} – ${preco(f.maxima)}`],
        ["Fechamento no intervalo", posicaoTexto(f.posicao)],
        ["Volume", formatTicket(f.volume)],
        ["Negócios", formatInt(f.negocios)],
        ...(f.anteriorDistante && f.anterior
          ? ([["Fechamento anterior", `${formatDate(f.anterior.data)}`]] as [string, string][])
          : []),
      ]}
    />
  );
}

export function Pregoes({
  dados,
  inicial,
  cor,
}: {
  dados: DadosPregoes;
  /** Ticker mostrado primeiro (o mais negociado da companhia, por exemplo). */
  inicial?: string | null;
  cor: string;
}) {
  const uid = useId();
  const [ticker, setTicker] = useState(
    dados.series.some((s) => s.ticker === inicial) ? (inicial as string) : dados.series[0].ticker,
  );
  const [todos, setTodos] = useState(false);
  const serie = dados.series.find((s) => s.ticker === ticker) ?? dados.series[0];
  const fatos = useMemo(() => fatosDoDia(serie, dados.limite), [serie, dados.limite]);
  const recentes = [...fatos].reverse().slice(0, todos ? undefined : RECENTES);
  const saltos = fatos.filter((f) => f.salto).length;
  const eixoX = fatos.flatMap((f, i) =>
    i === 0 || f.data.slice(0, 7) !== fatos[i - 1].data.slice(0, 7)
      ? [{ indice: i, texto: abreviaMes(f.data.slice(0, 7)) }]
      : [],
  );
  const limite = `${Math.round(dados.limite * 100)}%`;

  return (
    <section className="card c12 pregoes" aria-labelledby={`${uid}-t`} id="pregoes">
      <div className="card-head">
        <div>
          <h2 id={`${uid}-t`}>Pregões</h2>
          <p className="desc">
            Preços do lote padrão; volume e negócios somam o fracionário · de {formatDate(fatos[0].data)} a{" "}
            {formatDate(fatos[fatos.length - 1].data)} · preços sem ajuste
          </p>
        </div>
        <div className="card-tools">
          {dados.series.length > 1 ? (
            <div className="seg-ctl" role="group" aria-label="Ticker">
              {dados.series.map((s) => (
                <button
                  type="button"
                  key={s.ticker}
                  aria-pressed={s.ticker === ticker}
                  onClick={() => setTicker(s.ticker)}
                >
                  {s.ticker}
                </button>
              ))}
            </div>
          ) : null}
          <span className="tag">{formatInt(fatos.length)} pregões</span>
        </div>
      </div>

      <SerieDiaria
        pontos={fatos.map((f) => ({
          valor: f.fechamento,
          min: f.minima,
          max: f.maxima,
          coluna: f.volume,
          marcado: f.salto,
        }))}
        cor={cor}
        rotulo={`${ticker}: fechamento, mínima e máxima de cada pregão e volume diário, de ${formatDate(fatos[0].data)} a ${formatDate(fatos[fatos.length - 1].data)}. Os mesmos dados estão na tabela abaixo.`}
        eixoX={eixoX}
        formatarEixo={formatBRL}
        dica={(i) => dica(fatos[i], ticker)}
        descrever={(i) => {
          const f = fatos[i];
          return f.fechamento === null
            ? `${formatDate(f.data)}: só no fracionário, volume ${formatTicket(f.volume)}`
            : `${formatDate(f.data)}: fechamento ${preco(f.fechamento)}, ${pct(f.varDia)} no dia, volume ${formatTicket(f.volume)}`;
        }}
      />
      <p className="legenda-serie" aria-hidden="true">
        <span>
          <i className="l" style={{ background: cor }} />
          fechamento
        </span>
        <span>
          <i className="f" style={{ background: cor }} />
          mínima–máxima do dia
        </span>
        <span>
          <i className="c" style={{ background: cor }} />
          volume
        </span>
        {saltos ? (
          <span>
            <i className="s" />
            abertura com variação de {limite} ou mais
          </span>
        ) : null}
      </p>

      <div
        className="tbl-wrap"
        style={{ maxHeight: 420 }}
        tabIndex={0}
        role="region"
        aria-label={`Tabela de pregões de ${ticker}`}
      >
        <table className="dtable pregoes-tab">
          <caption className="sr-only">
            Pregões de {ticker}, do mais recente ao mais antigo
            {todos ? "" : ` (os ${Math.min(RECENTES, fatos.length)} mais recentes de ${fatos.length})`}
          </caption>
          <thead>
            <tr>
              <th scope="col" className="sticky">
                Data
              </th>
              <th scope="col" className="r">
                Fechamento
              </th>
              <th scope="col" className="r">
                No dia
              </th>
              <th scope="col" className="r">
                Na abertura
              </th>
              <th scope="col" className="r">
                No pregão
              </th>
              <th scope="col" className="r">
                Fechamento no intervalo
              </th>
              <th scope="col" className="r">
                Volume
              </th>
              <th scope="col" className="r">
                Negócios
              </th>
            </tr>
          </thead>
          <tbody>
            {recentes.map((f) => (
              <tr key={f.data}>
                <th scope="row" className="sticky">
                  {formatDate(f.data)}
                  {f.anteriorDistante && f.anterior ? (
                    <span className="sub">anterior: {formatDate(f.anterior.data)}</span>
                  ) : null}
                </th>
                <td className="r">
                  {f.fechamento === null ? (
                    <span className="muted">só fracionário</span>
                  ) : (
                    preco(f.fechamento)
                  )}
                </td>
                <td className="r">{pct(f.varDia)}</td>
                <td className="r">
                  {f.salto ? <span className="badge warn">sem ajuste</span> : null} {pct(f.varAbertura)}
                </td>
                <td className="r">{pct(f.varPregao)}</td>
                <td className="r">
                  <Posicao valor={f.posicao} />
                </td>
                <td className="r">{formatTicket(f.volume)}</td>
                <td className="r">{formatInt(f.negocios)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {fatos.length > RECENTES ? (
        <button
          type="button"
          className="as-table mais-pregoes"
          aria-expanded={todos}
          onClick={() => setTodos((v) => !v)}
        >
          {todos
            ? `Mostrar só os ${RECENTES} mais recentes`
            : `Mostrar os ${formatInt(fatos.length)} pregões`}
        </button>
      ) : null}
      <p className="note">
        Variação na abertura: abertura ÷ fechamento anterior. No pregão: fechamento ÷ abertura. Fechamento no
        intervalo: 0% quando fecha na mínima do dia e 100% na máxima. Essas medidas descrevem o preço e não
        dizem quanto foi comprado ou vendido: todo negócio tem um comprador e um vendedor. Os preços não são
        ajustados por desdobramento, grupamento ou proventos; o selo “sem ajuste” marca aberturas com variação
        de {limite} ou mais, que podem refletir um desses eventos. Fonte:{" "}
        <a href={dados.paginaFonte} target="_blank" rel="noopener noreferrer" className="fonte-link">
          séries históricas da B3 (COTAHIST)
        </a>
        .
      </p>
    </section>
  );
}
