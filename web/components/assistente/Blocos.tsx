"use client";

// Blocos de uma resposta do assistente: componentes sem lógica de domínio, que só desenham o que o núcleo
// (lib/assistente) montou. A cor de marca acompanha o nome da instituição, num ponto ao lado do texto.
import { Info } from "lucide-react";
import { LinkInterno } from "@/components/layout/LinkInterno";
import { corDepositaria, corEscriturador } from "@/lib/colors";
import type { Bloco, Opcao } from "@/lib/assistente/tipos";

function Serie({ b }: { b: Extract<Bloco, { tipo: "serie" }> }) {
  const w = 240;
  const h = 40;
  const max = Math.max(1, ...b.valores);
  const n = Math.max(1, b.valores.length - 1);
  const pts = b.valores.map((x, i) => [(i / n) * w, h - 2 - (x / max) * (h - 4)] as const);
  const linha = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("");
  const iMax = b.valores.indexOf(Math.max(...b.valores));
  const resumo =
    `${b.titulo}, de ${b.rotulos[0]} a ${b.rotulos.at(-1)}: ` +
    `maior em ${b.rotulos[iMax]} (${b.textos[iMax]}), último ${b.textos.at(-1)}.`;
  return (
    <figure className="assist-serie">
      <figcaption>{b.titulo}</figcaption>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={resumo}>
        <title>{resumo}</title>
        <path d={`${linha}L${w} ${h}L0 ${h}Z`} className="assist-serie-area" />
        <path d={linha} className="assist-serie-linha" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="assist-serie-eixo" aria-hidden>
        <span>{b.rotulos[0]}</span>
        <span>{b.rotulos.at(-1)}</span>
      </div>
    </figure>
  );
}

export function Blocos({
  blocos,
  deBdr,
  aoEscolher,
}: {
  blocos: readonly Bloco[];
  /** A marca é de depositária (cor do painel de BDRs). */
  deBdr: boolean;
  aoEscolher: (o: Opcao) => void;
}) {
  const cor = deBdr ? corDepositaria : corEscriturador;
  return (
    <>
      {blocos.map((b, i) => {
        switch (b.tipo) {
          case "fato":
            return (
              <div key={i} className="assist-fato">
                {b.titulo ? <p className="assist-fato-titulo">{b.titulo}</p> : null}
                <p className={b.mono ? "assist-fato-valor mono" : "assist-fato-valor"}>
                  {b.marca ? <i className="dot" style={{ background: cor(b.marca) }} aria-hidden /> : null}
                  {b.valor}
                </p>
                {b.complemento ? <p className="assist-fato-comp">{b.complemento}</p> : null}
              </div>
            );
          case "texto":
            return (
              <p key={i} className="assist-texto">
                {b.texto}
              </p>
            );
          case "pares":
            return (
              <dl key={i} className="assist-pares">
                {b.itens.map((p) => (
                  <div key={p.chave}>
                    <dt>{p.chave}</dt>
                    <dd className={p.mono ? "mono" : undefined}>{p.valor}</dd>
                  </div>
                ))}
              </dl>
            );
          case "tabela":
            return (
              <div key={i} className="assist-tabela">
                <table>
                  <thead>
                    <tr>
                      {b.colunas.map((c) => (
                        <th key={c.rotulo} scope="col" className={c.numero ? "num" : undefined}>
                          {c.rotulo}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.linhas.map((l, j) => (
                      <tr key={j}>
                        {l.celulas.map((c, k) => {
                          const col = b.colunas[k];
                          const cls = [col?.numero ? "num" : "", col?.mono ? "mono" : ""]
                            .filter(Boolean)
                            .join(" ");
                          return (
                            <td key={k} className={cls || undefined}>
                              {k === 0 && l.href ? <LinkInterno href={l.href}>{c}</LinkInterno> : c}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {b.total > b.linhas.length ? (
                  <p className="assist-nota">
                    {b.linhas.length} de {b.total.toLocaleString("pt-BR")}; a lista completa está em «ver na
                    tela».
                  </p>
                ) : null}
              </div>
            );
          case "serie":
            return <Serie key={i} b={b} />;
          case "lista":
            return (
              <div key={i} className="assist-lista">
                {b.titulo ? <p className="assist-lista-titulo">{b.titulo}</p> : null}
                {b.itens.length ? (
                  <ul>
                    {b.itens.map((it, j) => (
                      <li key={j}>
                        {it.href ? <LinkInterno href={it.href}>{it.texto}</LinkInterno> : it.texto}
                      </li>
                    ))}
                  </ul>
                ) : b.vazio ? (
                  <p className="assist-nota">{b.vazio}</p>
                ) : null}
              </div>
            );
          case "aviso":
            return (
              <p key={i} className="assist-aviso">
                <Info size={16} strokeWidth={1.5} aria-hidden />
                <span>
                  {b.texto}
                  {b.link ? (
                    <>
                      {" "}
                      <LinkInterno href={b.link.href}>{b.link.rotulo}</LinkInterno>
                    </>
                  ) : null}
                </span>
              </p>
            );
          case "escolha":
            return (
              <div key={i} className="assist-escolha" role="group" aria-label={b.pergunta}>
                <p className="assist-texto">{b.pergunta}</p>
                <ul>
                  {b.opcoes.map((o) => (
                    <li key={`${o.rotulo}-${o.detalhe ?? ""}`}>
                      <button type="button" className="assist-opcao" onClick={() => aoEscolher(o)}>
                        <b>{o.rotulo}</b>
                        {o.detalhe ? (
                          <span className={/^[A-Z0-9 ]+$/.test(o.detalhe) ? "mono" : undefined}>
                            {o.detalhe}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
        }
      })}
    </>
  );
}

/** Avisos (incerteza) e escolhas seguem à vista; o resto vira os detalhes da frase. */
const AVISTA = new Set<Bloco["tipo"]>(["aviso", "escolha"]);

/**
 * Corpo de uma resposta. Com frase, ela vem primeiro, em linguagem natural; os blocos que só a detalham ficam
 * num "Ver detalhes" fechado. Sem frase (glossário, "não entendi", erro), os blocos aparecem como antes.
 */
export function CorpoResposta({
  frase,
  blocos,
  deBdr,
  aoEscolher,
}: {
  frase?: string;
  blocos: readonly Bloco[];
  deBdr: boolean;
  aoEscolher: (o: Opcao) => void;
}) {
  if (!frase) return <Blocos blocos={blocos} deBdr={deBdr} aoEscolher={aoEscolher} />;
  const avista = blocos.filter((b) => AVISTA.has(b.tipo));
  const detalhes = blocos.filter((b) => !AVISTA.has(b.tipo));
  return (
    <>
      <p className="assist-frase">{frase}</p>
      <Blocos blocos={avista} deBdr={deBdr} aoEscolher={aoEscolher} />
      {detalhes.length ? (
        <details className="assist-detalhes">
          <summary>Ver detalhes</summary>
          <div className="assist-detalhes-corpo">
            <Blocos blocos={detalhes} deBdr={deBdr} aoEscolher={aoEscolher} />
          </div>
        </details>
      ) : null}
    </>
  );
}
