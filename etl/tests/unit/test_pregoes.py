"""Fatos do dia (ADR 0013): parser, partições, janela, fechamento anterior, validação e publicação."""

from __future__ import annotations

import datetime as dt
from pathlib import Path
from typing import Any

import httpx
import pytest
import respx

from painel_etl import pipeline
from painel_etl.core import io as pio
from painel_etl.core.state import State
from painel_etl.datasets import pregoes as ds
from painel_etl.indicadores import carregar
from painel_etl.sources import b3_cotahist
from tests.unit.test_sources import TestCotahist, http, linha_cot

CFG = carregar().pregoes
zip_de = TestCotahist.zip_dia


def acao(data: str, cod: str = "PETR4", **kw: Any) -> str:
    return linha_cot(data, cod, especi="PN", nome="PETROBRAS", **kw)


# ------------------------------------------------------------------------------------------ parser
class TestParser:
    def test_precos_do_lote_padrao_e_volume_com_o_fracionario(self) -> None:
        le = b3_cotahist.ler_arquivo(
            iter(
                [
                    acao("20261103", abe=1000, maxi=1100, mini=950, preco=1050, vol=200000, neg=5),
                    acao(
                        "20261103", "PETR4F", mercado="020", abe=990, maxi=1200, mini=900, preco=1199, vol=5000, neg=2
                    ),
                ]
            )
        )
        p = le.pregoes["acao"]["2026-11"]["PETR4"]["2026-11-03"]
        assert p.linha("2026-11-03") == ["2026-11-03", 10.0, 11.0, 9.5, 10.5, 2050, 7]

    def test_dia_so_no_fracionario_fica_sem_precos(self) -> None:
        le = b3_cotahist.ler_arquivo(iter([acao("20261103", "PETR4F", mercado="020", vol=1234, neg=1)]))
        assert le.pregoes["acao"]["2026-11"]["PETR4"]["2026-11-03"].linha("d") == ["d", None, None, None, None, 12, 1]

    def test_fatcot_divide_os_precos(self) -> None:
        c = b3_cotahist.parse_linha(acao("20261103", "RAIZ55", preco=1234, abe=1200, fatcot=100), b3_cotahist.ACAO)
        assert c and (c.abertura, c.fechamento) == (0.12, 0.1234)
        assert c.preco == 12.34  # o `preco` do volume mensal segue sem o fator, como antes

    def test_extrato_real_tem_precos_coerentes(self, fixtures: Path) -> None:
        txt = (fixtures / "b3_cotahist" / "COTAHIST_D28102026_acoes_extrato.txt").read_bytes().decode("iso-8859-1")
        le = b3_cotahist.ler_arquivo(x for x in txt.split("\r\n") if x)
        linhas = [p.linha(d) for t in le.pregoes["acao"]["2026-10"].values() for d, p in t.items()]
        com_preco = [r for r in linhas if r[4] is not None]
        assert len(com_preco) == 20  # o extrato tem 20 papéis no lote padrão
        assert all(r[3] <= r[1] <= r[2] and r[3] <= r[4] <= r[2] for r in com_preco)


# ------------------------------------------------------------------------------------------ partições
class TestParticoes:
    @respx.mock
    def test_mensal_grava_os_pregoes_a_partir_do_mes_configurado(self, tmp_path: Path) -> None:
        mensal = zip_de(acao("20260901", preco=1000), acao("20260902", preco=1010), linha_cot("20260902", "AAPL34"))
        respx.get(b3_cotahist.url_mensal(2026, 9)).mock(return_value=httpx.Response(200, content=mensal))
        antigo = zip_de(acao("20260401"))
        respx.get(b3_cotahist.url_mensal(2026, 4)).mock(return_value=httpx.Response(200, content=antigo))
        alvos = [(c, tmp_path / c.pasta) for c in b3_cotahist.CATEGORIAS]
        b3_cotahist.processar_mensal_varias(http(), 2026, 9, cache=tmp_path / "cache", alvos=alvos)
        b3_cotahist.processar_mensal_varias(http(), 2026, 4, cache=tmp_path / "cache", alvos=alvos)

        doc = b3_cotahist.ler_pregoes("2026-09", tmp_path / "pregoes_acoes")
        assert doc and doc["fonte"] == "mensal" and doc["pregoes"] == ["2026-09-01", "2026-09-02"]
        assert [r[4] for r in doc["tickers"]["PETR4"]] == [10.0, 10.1]
        assert b3_cotahist.ler_pregoes("2026-09", tmp_path / "pregoes_bdrs")["tickers"].keys() == {"AAPL34"}  # type: ignore[index]
        assert CFG.guardar_desde > "2026-04" and not (tmp_path / "pregoes_acoes" / "2026-04.json").exists()

    @respx.mock
    def test_diario_acumula_e_nao_sobrescreve_o_mensal(self, tmp_path: Path) -> None:
        seg, ter = dt.date(2026, 11, 2), dt.date(2026, 11, 3)
        respx.get(b3_cotahist.url_diario(seg)).mock(return_value=httpx.Response(200, content=zip_de(acao("20261102"))))
        respx.get(b3_cotahist.url_diario(ter)).mock(
            return_value=httpx.Response(200, content=zip_de(acao("20261103", preco=1100)))
        )
        state = State("cotahist_acoes", tmp_path / "state")
        state.set("inicio", seg.isoformat())
        pasta = tmp_path / "acoes_liquidez"
        b3_cotahist.processar_diario(http(), state, seg, cache=tmp_path / "cache", pasta=pasta, cat=b3_cotahist.ACAO)
        b3_cotahist.processar_diario(http(), state, ter, cache=tmp_path / "cache", pasta=pasta, cat=b3_cotahist.ACAO)
        doc = b3_cotahist.ler_pregoes("2026-11", tmp_path / "pregoes_acoes")
        assert doc and doc["fonte"] == "diario" and doc["pregoes"] == ["2026-11-02", "2026-11-03"]
        assert [r[0] for r in doc["tickers"]["PETR4"]] == ["2026-11-02", "2026-11-03"]

        oficial = {"PETR4": {"2026-11-02": ["2026-11-02", 1.0, 1.0, 1.0, 1.0, 1, 1]}}
        b3_cotahist.gravar_pregoes("2026-11", oficial, "mensal", ["2026-11-02"], tmp_path / "pregoes_acoes")
        qua = dt.date(2026, 11, 4)
        respx.get(b3_cotahist.url_diario(qua)).mock(return_value=httpx.Response(200, content=zip_de(acao("20261104"))))
        b3_cotahist.processar_diario(http(), state, qua, cache=tmp_path / "cache", pasta=pasta, cat=b3_cotahist.ACAO)
        assert b3_cotahist.ler_pregoes("2026-11", tmp_path / "pregoes_acoes")["fonte"] == "mensal"  # type: ignore[index]

    def test_regravar_a_partir_dos_diarios_do_cache(self, tmp_path: Path) -> None:
        arquivos = []
        for nome, linha in (("D02112026", acao("20261102", preco=900)), ("D03112026", acao("20261103", preco=950))):
            arquivos.append(tmp_path / f"COTAHIST_{nome}.ZIP")
            arquivos[-1].write_bytes(zip_de(linha))
        alvos = [(b3_cotahist.ACAO, tmp_path / "pregoes_acoes")]
        assert b3_cotahist.regravar_pregoes(arquivos, "2026-11", "diario", alvos) == {"acao": 1}
        doc = b3_cotahist.ler_pregoes("2026-11", tmp_path / "pregoes_acoes")
        assert doc and [r[4] for r in doc["tickers"]["PETR4"]] == [9.0, 9.5]


# ------------------------------------------------------------------------------------------ dataset
def linha(data: str, fech: float | None = 10.0, vol: int = 1000) -> list[Any]:
    p = None if fech is None else fech
    return [data, p, p, p, p, vol, 3]


def particao(mes: str, fonte: str = "mensal", **tickers: list[list[Any]]) -> dict[str, Any]:
    datas = sorted({r[0] for linhas in tickers.values() for r in linhas})
    return {
        "colunas": list(b3_cotahist.COLUNAS_PREGAO),
        "fonte": fonte,
        "mes": mes,
        "pregoes": datas,
        "tickers": tickers,
    }


class TestJanela:
    @pytest.mark.parametrize(
        ("ultimo", "inicio"),
        [("2026-12-08", "2026-06-09"), ("2026-08-31", "2026-03-01"), ("2026-03-15", "2025-09-16")],
    )
    def test_inicio_da_janela(self, ultimo: str, inicio: str) -> None:
        assert ds.inicio_janela(ultimo, 6) == inicio

    def test_meses_da_janela_anterior_e_filtro_de_papeis(self) -> None:
        particoes = {
            "2026-05": particao("2026-05", PETR4=[linha("2026-05-29", 20.0)], VELH3=[linha("2026-05-29")]),
            "2026-06": particao(
                "2026-06", PETR4=[linha("2026-06-08", 21.0), linha("2026-06-09", None)], VALE3=[linha("2026-06-10")]
            ),
            "2026-12": particao("2026-12", "diario", PETR4=[linha("2026-12-08", 30.0)]),
        }
        indice, docs = ds.construir(particoes, {"PETR4", "VALE3"}, CFG, "https://b3", "1.0")
        assert (indice["desde"], indice["ultimo_pregao"], indice["meses"]) == (
            "2026-06-09",
            "2026-12-08",
            ["2026-06", "2026-12"],
        )
        assert indice["limite_salto_abertura"] == CFG.limite_salto_abertura
        assert docs["2026-06"]["tickers"]["PETR4"]["anterior"] == ["2026-05-29", 20.0]
        assert docs["2026-06"]["tickers"]["VALE3"]["anterior"] is None
        # o dia só no fracionário (09/06) não vira fechamento anterior
        assert docs["2026-12"]["tickers"]["PETR4"]["anterior"] == ["2026-06-08", 21.0]
        assert "VELH3" not in docs["2026-06"]["tickers"] and ds.contagem(docs) == 2

    def test_validacao(self) -> None:
        particoes = {
            "2026-06": particao("2026-06", PETR4=[linha("2026-06-10")]),
            "2026-08": particao("2026-08", PETR4=[linha("2026-08-03", vol=-1)]),
        }
        particoes["2026-08"]["pregoes"].append("2026-08-04")
        particoes["2026-08"]["tickers"]["PETR4"].append(["2026-08-05", 10.0, 9.0, 8.0, 8.5, 1, 1])
        particoes["2026-08"]["pregoes"].append("2026-08-05")
        indice, docs = ds.construir(particoes, {"PETR4"}, CFG, "u", "1.0")
        rel = ds.validar("t", indice, particoes, docs, 100)
        codigos = {i.codigo for i in rel.erros}
        assert {"meses_ausentes", "pregao_sem_registros", "volume_negativo", "queda"} <= codigos
        assert [i.codigo for i in rel.avisos] == ["preco_fora_do_intervalo"]

    def test_sem_particoes(self) -> None:
        indice, docs = ds.construir({}, set(), CFG, "u", "1.0")
        assert [i.codigo for i in ds.validar("t", indice, {}, docs, None).erros] == ["sem_pregoes"]

    def test_publicar_apaga_os_meses_que_sairam(self, tmp_path: Path) -> None:
        (tmp_path / "2026-04.json").parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / "2026-04.json").write_text("{}", encoding="utf-8")
        doc = {"mes": "2026-06"}
        assert ds.publicar(tmp_path, {"meses": ["2026-06"]}, {"2026-06": doc}) is True
        assert sorted(p.name for p in tmp_path.iterdir()) == ["2026-06.json", "indice.json"]
        assert ds.publicar(tmp_path, {"meses": ["2026-06"]}, {"2026-06": doc}) is False  # sem mudança, sem commit


# ------------------------------------------------------------------------------------------ pipeline
class TestPipeline:
    def montar(self, raiz: Path) -> pipeline.Contexto:
        pio.write_json(raiz / "public" / "acoes.json", {"companhias": [{"tickers": [{"ticker": "PETR4"}]}]}, 0)
        pio.write_json(raiz / "public" / "bdrs.json", {"bdrs": [{"ticker": "AAPL34"}]}, 0)
        for cat, ticker in ((b3_cotahist.ACAO, "PETR4"), (b3_cotahist.BDR, "AAPL34")):
            for mes in (f"2026-{m:02d}" for m in range(5, 12)):  # a janela inteira: de 05/2026 a 11/2026
                linhas = {ticker: {f"{mes}-02": linha(f"{mes}-02")}}
                b3_cotahist.gravar_pregoes(mes, linhas, "mensal", [f"{mes}-02"], raiz / "history" / cat.pasta_pregoes)
        ctx = pipeline.Contexto(hoje=dt.date(2026, 11, 3), raiz=raiz, cache=raiz / "cache")
        ctx.cotahist = {}  # sem rede: as partições já estão gravadas
        return ctx

    def test_publica_indice_e_meses_validos(self, tmp_path: Path) -> None:
        r = pipeline.run_pregoes(self.montar(tmp_path))
        assert r.publicado and r.mudou and r.contagem == 2, r.relatorio
        indice = pio.read_json(tmp_path / "public" / "pregoes" / "bdrs" / "indice.json")
        assert indice["meses"] == [f"2026-{m:02d}" for m in range(5, 12)] and indice["desde"] == "2026-05-03"
        nov = pio.read_json(tmp_path / "public" / "pregoes" / "acoes" / "2026-11.json")
        assert nov["tickers"]["PETR4"]["anterior"] == ["2026-10-02", 10.0]
        assert pipeline.run_pregoes(self.montar(tmp_path)).mudou is False

    def test_sem_cadastro_nao_publica(self, tmp_path: Path) -> None:
        ctx = self.montar(tmp_path)
        (tmp_path / "public" / "bdrs.json").unlink()
        assert "ausente" in pipeline.run_pregoes(ctx).erro
