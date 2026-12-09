"""Fatos do dia (ADR 0013): preços e volume por papel e pregão, publicados mês a mês para a janela do site.

Entrada: partições `data/history/pregoes_<categoria>/AAAA-MM.json`, gravadas por `sources/b3_cotahist.py`.
Saída, por categoria: `data/public/pregoes/<categoria>/indice.json` (janela) e um `AAAA-MM.json` por mês que a janela
toca. Um mês fechado não muda mais: o commit diário só mexe no mês corrente e no índice.

Definições e fórmulas em `docs/metodologia.md` ("Fatos do dia"). O site calcula as variações a partir destes campos;
aqui só se escolhe a janela, se filtram os papéis com página no site e se acha o fechamento anterior de cada papel.
"""

from __future__ import annotations

import calendar
import datetime as dt
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from painel_etl.core import io as pio
from painel_etl.core import quality
from painel_etl.indicadores import Pregoes
from painel_etl.sources.b3_cotahist import COLUNAS_PREGAO, meses_entre

ABERTURA, MAXIMA, MINIMA, FECHAMENTO = (COLUNAS_PREGAO.index(c) for c in ("abertura", "maxima", "minima", "fechamento"))
VOLUME = COLUNAS_PREGAO.index("volume")
CATEGORIAS = {"acao": "acoes", "bdr": "bdrs"}  # categoria do COTAHIST -> pasta em data/public/pregoes


def inicio_janela(ultimo: str, meses: int) -> str:
    """Primeiro dia da janela: o dia seguinte ao mesmo dia, `meses` antes do último pregão.

    Sem esse dia no mês (31/08 menos 6 meses), vale o último dia do mês: a janela começa em 01/03.
    """
    d = dt.date.fromisoformat(ultimo)
    anos, m0 = divmod(d.month - 1 - meses, 12)
    ano, mes = d.year + anos, m0 + 1
    base = dt.date(ano, mes, min(d.day, calendar.monthrange(ano, mes)[1]))
    return (base + dt.timedelta(days=1)).isoformat()


def ler_particoes(pasta: Path, desde: str, ate: str) -> dict[str, dict[str, Any]]:
    """Partições existentes de `desde` a `ate` (AAAA-MM)."""
    saida = {}
    for ano, mes in meses_entre(desde, ate):
        chave = f"{ano}-{mes:02d}"
        if doc := pio.read_json(pasta / f"{chave}.json"):
            saida[chave] = doc
    return saida


def construir(
    particoes: Mapping[str, Mapping[str, Any]],
    tickers: set[str],
    cfg: Pregoes,
    pagina_fonte: str,
    schema_version: str,
) -> tuple[dict[str, Any], dict[str, dict[str, Any]]]:
    """Índice da janela e um documento por mês que ela toca, só com os `tickers` que têm página no site.

    `anterior` de um papel num mês: data e fechamento do último pregão anterior ao mês em que ele negociou no lote
    padrão, procurado em todas as partições guardadas. Nulo quando não há nenhum.
    """
    datas = sorted({d for p in particoes.values() for d in p["pregoes"]})
    ultimo = datas[-1] if datas else None
    desde = inicio_janela(ultimo, cfg.janela_meses) if ultimo else None
    meses = [m for m in sorted(particoes) if desde and m >= desde[:7]]
    ultimo_fechamento: dict[str, list[Any]] = {}
    docs: dict[str, dict[str, Any]] = {}
    for mes in sorted(particoes):
        p = particoes[mes]
        if mes in meses:
            docs[mes] = {
                "colunas": list(COLUNAS_PREGAO),
                "fonte": p["fonte"],
                "mes": mes,
                "pregoes": p["pregoes"],
                "schema_version": schema_version,
                "tickers": {
                    t: {"anterior": ultimo_fechamento.get(t), "dias": linhas}
                    for t, linhas in sorted(p["tickers"].items())
                    if t in tickers
                },
            }
        for t, linhas in p["tickers"].items():
            com_preco = [r for r in linhas if r[FECHAMENTO] is not None]
            if com_preco:
                ultimo_fechamento[t] = [com_preco[-1][0], com_preco[-1][FECHAMENTO]]
    indice = {
        "desde": desde,
        "limite_salto_abertura": cfg.limite_salto_abertura,
        "meses": meses,
        "pagina_fonte": pagina_fonte,
        "schema_version": schema_version,
        "ultimo_pregao": ultimo,
    }
    return indice, docs


def contagem(docs: Mapping[str, Mapping[str, Any]]) -> int:
    """Papéis com pelo menos um pregão nos meses publicados."""
    return len({t for d in docs.values() for t in d["tickers"]})


def validar(
    nome: str,
    indice: Mapping[str, Any],
    particoes: Mapping[str, Mapping[str, Any]],
    docs: Mapping[str, Mapping[str, Any]],
    anterior: int | None,
) -> quality.Relatorio:
    rel = quality.Relatorio(nome)
    if not indice["ultimo_pregao"]:
        rel.erro("sem_pregoes", "nenhuma partição de pregões (rode `painel-etl backfill pregoes`)")
        return rel
    esperados = [f"{a}-{m:02d}" for a, m in meses_entre(indice["desde"][:7], indice["ultimo_pregao"][:7])]
    if faltando := [m for m in esperados if m not in particoes]:
        rel.erro("meses_ausentes", f"partições de pregões ausentes: {faltando} (rode `painel-etl backfill pregoes`)")
    for mes in indice["meses"]:
        p = particoes[mes]
        com_linha = {r[0] for linhas in p["tickers"].values() for r in linhas}
        if vazios := [d for d in p["pregoes"] if d not in com_linha]:
            rel.erro("pregao_sem_registros", f"{mes}: pregões sem nenhuma linha {vazios[:3]} (rode o backfill)")
    quality.checar_queda(rel, contagem(docs), anterior, 0.10)
    fora = 0
    for d in docs.values():
        for item in d["tickers"].values():
            for r in item["dias"]:
                if r[VOLUME] < 0:
                    rel.erro("volume_negativo", f"{d['mes']}: volume negativo em {r[0]}")
                if r[FECHAMENTO] is not None and not (
                    r[MINIMA] <= r[ABERTURA] <= r[MAXIMA] and r[MINIMA] <= r[FECHAMENTO] <= r[MAXIMA]
                ):
                    fora += 1
    if fora:  # a fonte não é corrigida: o pregão é publicado como veio
        rel.aviso(
            "preco_fora_do_intervalo",
            f"{fora} pregões com abertura ou fechamento fora do intervalo entre mínima e máxima",
        )
    return rel


def publicar(destino: Path, indice: Mapping[str, Any], docs: Mapping[str, Mapping[str, Any]]) -> bool:
    """Grava o índice e os meses da janela; apaga os meses que saíram dela. Devolve True se algo mudou."""
    mudou = False
    for mes, doc in docs.items():
        mudou |= pio.write_json_por_item(destino / f"{mes}.json", doc, "tickers")
    for velho in sorted(destino.glob("[0-9][0-9][0-9][0-9]-[0-9][0-9].json")):
        if velho.stem not in docs:
            velho.unlink()
            mudou = True
    mudou |= pio.write_json(destino / "indice.json", indice, 2)
    return mudou
