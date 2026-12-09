import { Estrela } from "@/components/acompanhamento/Estrela";
import type { Metadata } from "next";
import { LinkNovaAba } from "@/components/layout/LinkNovaAba";
import { notFound } from "next/navigation";
import { GraficoTicket } from "@/components/charts/GraficosMensais";
import { GraficoVolume } from "@/components/charts/GraficoVolume";
import { FonteVolume } from "@/components/paineis/FonteVolume";
import { Pregoes } from "@/components/paineis/Pregoes";
import { Cartao, Lista, Migalhas } from "@/components/paineis/Detalhe";
import { corDepositaria } from "@/lib/colors";
import { formatBRL, formatDate, formatDinheiro, formatInt, rotuloMes } from "@/lib/format";
import { FAIXA_NOME, TIPO_GRUPO_NOME, grupoDoTipo } from "@/lib/palette";
import { pregoesDe, todosBdrs } from "@/lib/servidor";

export const dynamicParams = false;

export function generateStaticParams() {
  return todosBdrs().bdrs.map((b) => ({ ticker: b.ticker }));
}

type Props = { params: Promise<{ ticker: string }> };

const buscar = (ticker: string) => todosBdrs().bdrs.find((b) => b.ticker === ticker);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const b = buscar((await params).ticker);
  if (!b) return {};
  return {
    title: `${b.ticker}: ${b.nome}`,
    description: `${b.nome} (${b.ticker}): BDR ${TIPO_GRUPO_NOME[grupoDoTipo(b.tipo)].toLowerCase()}, depositária ${b.depositaria}, volume mensal e negócios na B3.`,
  };
}

export default async function Page({ params }: Props) {
  const b = buscar((await params).ticker);
  if (!b) notFound();
  const { meses, mesParcial, fontes, paginaFonte, quartis, minNegocios } = todosBdrs();
  const cor = corDepositaria(b.depositaria);
  const grupo = grupoDoTipo(b.tipo);
  const pregoes = pregoesDe("bdrs", [b.ticker]);

  return (
    <div className="dash">
      <div className="wrap">
        <Migalhas
          itens={[{ href: "/", texto: "Início" }, { href: "/bdrs/", texto: "BDRs" }, { texto: b.ticker }]}
        />
        <h1 className="page-title">
          {b.ticker} <span style={{ fontWeight: 600, color: "var(--text-muted)" }}>· {b.nome}</span>
        </h1>
        <Estrela comTexto item={{ tipo: "bdr", chave: b.ticker, nome: b.ticker }} />
        <p className="page-sub">
          BDR {TIPO_GRUPO_NOME[grupo].toLowerCase()} ({b.tipo})
          {b.qualificado ? " · restrito a investidores qualificados" : ""} ·{" "}
          <LinkNovaAba
            href={`/bdrs/?q=${b.ticker.toLowerCase()}#tabela-bdrs`}
            style={{ color: "var(--accent-hover)", fontWeight: 600 }}
          >
            ver na lista
          </LinkNovaAba>
        </p>

        <div className="grid">
          <Cartao coluna="c4" titulo="Depositária" descricao="Banco emissor do programa">
            <Lista
              linhas={[
                [
                  "Instituição",
                  <span className="dep" key="d">
                    <i style={{ background: cor }} />
                    {b.depositaria}
                  </span>,
                ],
                [
                  "Fonte",
                  b.fonte_depositaria || (
                    <span className="badge warn">Não encontrada nas listas consultadas</span>
                  ),
                ],
              ]}
            />
          </Cartao>
          <Cartao coluna="c4" titulo="Programa" descricao="Cadastro">
            <Lista
              linhas={[
                ["Tipo", `${TIPO_GRUPO_NOME[grupo]} (${b.tipo})`],
                ...(b.categoria ? ([["Classe do ETF", b.categoria]] as [string, React.ReactNode][]) : []),
                [
                  "ISIN",
                  <span className="mono" key="i">
                    {b.isin}
                  </span>,
                ],
                ["Investidor", b.qualificado ? "Somente qualificado" : "Geral"],
              ]}
            />
          </Cartao>
          <Cartao coluna="c4" titulo="Negociação" descricao="Mercado à vista e fracionário">
            <Lista
              linhas={[
                ["Último preço", b.ultimo_preco ? formatBRL(b.ultimo_preco) : "—"],
                ["Último pregão", formatDate(b.ultimo_pregao)],
                ["Negócios em 24 meses", formatInt(b.negocios_24m)],
                ["Volume em 24 meses", formatDinheiro(b.volume_24m)],
                ...(b.perfil
                  ? ([
                      ["Faixa de ticket (estimativa)", FAIXA_NOME[b.perfil.faixa]],
                      [
                        "Ticket médio em 12 meses",
                        b.perfil.ticket_medio_janela == null ? "—" : formatBRL(b.perfil.ticket_medio_janela),
                      ],
                    ] as [string, React.ReactNode][])
                  : []),
                ...(mesParcial
                  ? ([
                      [
                        `Volume em ${rotuloMes(mesParcial)} (parcial)`,
                        formatDinheiro(b.volume_mes_parcial ?? 0),
                      ],
                    ] as [string, React.ReactNode][])
                  : []),
              ]}
            />
          </Cartao>

          <GraficoVolume
            ticker={b.ticker}
            fontes={fontes}
            pagina={paginaFonte}
            meses={meses}
            volumes={b.volume_mensal}
            mesParcial={mesParcial}
            volumeParcial={b.volume_mes_parcial}
            cor={cor}
          />
          {b.negocios_mensal ? (
            <GraficoTicket
              ticker={b.ticker}
              meses={meses}
              volumes={b.volume_mensal}
              negocios={b.negocios_mensal}
              suspeitos={b.meses_negocios_suspeitos}
              quartis={quartis}
              minNegocios={minNegocios}
            />
          ) : null}
          {pregoes ? <Pregoes dados={pregoes} cor={cor} /> : null}
          <FonteVolume
            ticker={b.ticker}
            meses={meses}
            mesParcial={mesParcial}
            fontes={fontes}
            pagina={paginaFonte}
          />
        </div>
        <div style={{ height: 40 }} />
      </div>
    </div>
  );
}
