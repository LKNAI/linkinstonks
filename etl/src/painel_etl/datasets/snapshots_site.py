"""Versão compacta dos snapshots para o site (item 8.6). Critérios e limites: ADR 0011.

Um mês é "real" quando há `data/history/snapshots/AAAA-MM/`. Os demais são reconstituídos e sempre marcados:
ações pelo histórico de escrituradores da CVM; BDRs pelo volume do COTAHIST, com depositária e tipo do primeiro snapshot.

Liquidez das ações e faixa de ticket dos BDRs (item 3, revisão do ADR 0011): as mesmas regras da posição de hoje, com as
janelas terminando no mês, calculadas das partições do COTAHIST, também nos meses reais.
"""

from __future__ import annotations

import calendar
import datetime as dt
import re
from collections.abc import Mapping, Sequence
from typing import Any

from painel_etl.datasets import acoes_liquidez as ds_liquidez
from painel_etl.datasets import perfil_bdr
from painel_etl.indicadores import Liquidez, PerfilBdr
from painel_etl.indicadores import carregar as carregar_indicadores
from painel_etl.sources import FONTES_DEPOSITARIA_RENOMEADAS

RX_TICKER = re.compile(r"[A-Z0-9]+")


def compactar(doc: Mapping[str, Any], lista: str) -> dict[str, Any]:
    """Grava `lista` como colunas + linhas, sem repetir os nomes dos campos: o site expande na leitura (orçamento)."""
    registros = doc[lista]
    colunas = sorted(registros[0]) if registros else []
    return {
        **{k: v for k, v in doc.items() if k != lista},
        "colunas": colunas,
        "linhas": [[r[c] for c in colunas] for r in registros],
    }


def fim_do_mes(mes: str) -> str:
    ano, m = int(mes[:4]), int(mes[5:7])
    return f"{mes}-{calendar.monthrange(ano, m)[1]:02d}"


def acoes_real(
    linhas: Sequence[Mapping[str, str]], atuais: Sequence[Mapping[str, Any]], mes: str, coletado_em: str, versao: str
) -> dict[str, Any]:
    """Do `acoes.csv.gz` do snapshot. Classe do ticker e `inicio_aproximado` não estão no CSV: vêm do cadastro atual."""
    classes = {t["ticker"]: t["classe"] for c in atuais for t in c["tickers"]}
    aprox = {c["codigo_cvm"]: bool((c["escriturador_cvm"] or {}).get("inicio_aproximado")) for c in atuais}
    companhias = []
    for x in linhas:
        cvm = x["escriturador_cvm"] or None
        companhias.append(
            {
                "cnpj": x["cnpj"],
                "codigo_cvm": x["codigo_cvm"],
                "emissor": x["codigo_emissor"],
                "escriturador": x["escriturador_b3"] or None,
                "escriturador_cvm": (
                    {
                        "anterior": x["escriturador_anterior"] or None,
                        "anterior_fim": x["anterior_fim"] or None,
                        "anterior_inicio": x["anterior_inicio"] or None,
                        "atual": cvm,
                        "inicio": x["escriturador_desde"],
                        "inicio_aproximado": aprox.get(x["codigo_cvm"], False),
                    }
                    if cvm
                    else None
                ),
                "pregao": x["pregao"],
                "razao_social": x["razao_social"],
                "segmento": x["segmento"],
                "setor": x["setor"],
                "tickers": [{"classe": classes.get(t, "Outros"), "ticker": t} for t in RX_TICKER.findall(x["tickers"])],
            }
        )
    return {
        "coletado_em": coletado_em,
        "companhias": companhias,
        "mes": mes,
        "reconstituido": False,
        "schema_version": versao,
    }


def _passagem_em(passagens: Sequence[Mapping[str, Any]], dia: str) -> Mapping[str, Any] | None:
    vigentes = [p for p in passagens if p["inicio"] and p["inicio"] <= dia and (not p["fim"] or p["fim"] >= dia)]
    return max(vigentes, key=lambda p: p["inicio"]) if vigentes else None


def acoes_reconstituido(
    atuais: Sequence[Mapping[str, Any]], historico: Mapping[str, Sequence[Mapping[str, Any]]], mes: str, versao: str
) -> dict[str, Any]:
    """Só companhias do cadastro atual com escriturador conhecido na data: quem saiu da bolsa antes de hoje não aparece."""
    dia = fim_do_mes(mes)
    companhias = []
    for c in atuais:
        passagens = historico.get(c["codigo_cvm"], [])
        p = _passagem_em(passagens, dia)
        desde = (c.get("listagem") or {}).get("desde")
        if p is None or (desde and desde > dia):
            continue
        anteriores = [q for q in passagens if q["inicio"] and q["inicio"] < p["inicio"]]
        ant = max(anteriores, key=lambda q: q["inicio"]) if anteriores else None
        companhias.append(
            {
                "cnpj": c["cnpj"],
                "codigo_cvm": c["codigo_cvm"],
                "emissor": c["emissor"],
                "escriturador": p["instituicao"],
                "escriturador_cvm": {
                    "anterior": ant["instituicao"] if ant else None,
                    "anterior_fim": ant["fim"] if ant else None,
                    "anterior_inicio": ant["inicio"] if ant else None,
                    "atual": p["instituicao"],
                    "inicio": p["inicio"],
                    "inicio_aproximado": p["inicio_aproximado"],
                },
                "pregao": c["pregao"],
                "razao_social": c["razao_social"],
                "segmento": c["segmento"],
                "setor": c["setor"],
                "tickers": [{"classe": t["classe"], "ticker": t["ticker"]} for t in c["tickers"]],
            }
        )
    return {"coletado_em": None, "companhias": companhias, "mes": mes, "reconstituido": True, "schema_version": versao}


def com_liquidez(
    doc: dict[str, Any],
    atuais: Sequence[Mapping[str, Any]],
    historicos: Mapping[str, str],
    particoes: Mapping[str, Mapping[str, Any]],
    meses: Sequence[str],
    cfg: Liquidez,
) -> None:
    """Preenche `liquidez` de cada companhia do mês. `meses`: os 24 meses fechados até o mês do snapshot.

    Sem todas as partições da janela, fica nula: a tela diz que não há liquidez para o mês, em vez de inventar.
    """
    completo = bool(meses) and all(m in particoes for m in meses)
    fim = dt.date.fromisoformat(fim_do_mes(doc["mes"]))
    por_cvm = {c["codigo_cvm"]: c for c in atuais}
    for c in doc["companhias"]:
        if not completo:
            c["liquidez"] = None
            continue
        atual = por_cvm.get(c["codigo_cvm"])
        tickers = [t["ticker"] for t in c["tickers"]]
        c["liquidez"] = ds_liquidez.classificar(
            tickers,
            ds_liquidez.tickers_da_companhia(atual, historicos) if atual else tickers,
            ((atual or {}).get("listagem") or {}).get("desde"),
            particoes,
            meses,
            fim,
            cfg,
        )


def bdrs_do_mes(
    particoes: Mapping[str, Mapping[str, Any]],
    meses: Sequence[str],
    cadastro: Sequence[Mapping[str, str]],
    mes: str,
    reconstituido: bool,
    coletado_em: str | None,
    versao: str,
    cfg_perfil: PerfilBdr | None = None,
) -> dict[str, Any]:
    """Volume sempre das partições; `cadastro` é a lista de BDRs do snapshot (do próprio mês, se real, ou do primeiro).

    `perfil` e `ticket_quartis` seguem as regras de hoje (`perfil_bdr`), com a janela terminando no mês.
    """
    cfg = cfg_perfil or carregar_indicadores().perfil_bdr
    quartis = {m: perfil_bdr.quartis_do_mes(particoes[m]["tickers"], cfg) for m in meses}
    por_ticker = {b["ticker"]: b for b in cadastro}
    bdrs = []
    for tk in sorted({t for m in meses for t in particoes[m]["tickers"]}):
        serie = [particoes[m]["tickers"].get(tk) for m in meses]
        volumes = [s["volume"] if s else 0 for s in serie]
        presentes = [s for s in serie if s]
        ultimo = presentes[-1]
        cad = por_ticker.get(tk, {})
        bdrs.append(
            {
                "categoria": cad.get("categoria", ""),
                "depositaria": cad.get("depositaria", "Não identificado"),
                "fonte_depositaria": FONTES_DEPOSITARIA_RENOMEADAS.get(
                    cad.get("fonte_depositaria", ""), cad.get("fonte_depositaria", "")
                ),
                "isin": ultimo.get("isin", ""),
                "negocios_24m": sum(s["negocios"] for s in presentes),
                "nome": cad.get("nome") or ultimo.get("nome", tk),
                "perfil": perfil_bdr.perfil(volumes, [s["negocios"] if s else 0 for s in serie], meses, quartis, cfg),
                "primeiro_pregao": presentes[0].get("primeiro_pregao"),
                "qualificado": cad.get("qualificado") == "1",
                "ticker": tk,
                "tipo": cad.get("tipo") or ultimo.get("tipo") or "DRN",
                "ultimo_pregao": ultimo.get("ultimo_pregao", ""),
                "ultimo_preco": ultimo.get("ultimo_preco", 0),
                "volume_24m": sum(volumes),
                "volume_mensal": volumes,
            }
        )
    return {
        "bdrs": bdrs,
        "coletado_em": coletado_em,
        "mes": mes,
        "meses": list(meses),
        "min_negocios_mes": cfg.min_negocios_mes,
        "reconstituido": reconstituido,
        "schema_version": versao,
        "ticket_quartis": {m: q for m, q in quartis.items() if q},
    }
