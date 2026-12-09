"""Interface de linha de comando: `painel-etl`."""

from __future__ import annotations

import datetime as dt
import json
import sys
import zipfile
from pathlib import Path
from typing import Annotated
from zoneinfo import ZoneInfo

import typer

from painel_etl import __version__, ci, issues, paths, pipeline, seed_import
from painel_etl import probe as probe_mod
from painel_etl.core.cache import raw_path
from painel_etl.core.http import Http
from painel_etl.core.state import State
from painel_etl.indicadores import carregar as carregar_indicadores
from painel_etl.sources import b3_cotahist, cvm_fca

app = typer.Typer(help="ETL do Painel B3 (escrituradores de ações e BDRs).", no_args_is_help=True, add_completion=False)
backfill_app = typer.Typer(help="Carga histórica.", no_args_is_help=True)
app.add_typer(backfill_app, name="backfill")
report_app = typer.Typer(help="Resumo em Markdown e relatório mensal.", invoke_without_command=True)
app.add_typer(report_app, name="report")

DATASETS = ("acoes", "bdrs", "acoes_liquidez", "pregoes")  # nesta ordem: pregoes lê os cadastros dos anteriores
CATEGORIAS_BACKFILL = {"bdrs": b3_cotahist.BDR, "acoes": b3_cotahist.ACAO}


def _gravar_relatorio(
    ctx: pipeline.Contexto,
    resultados: list[pipeline.Resultado],
    report_json: Path | None,
    summary_md: Path | None,
) -> None:
    rel = pipeline.relatorio_execucao(ctx, resultados)
    if report_json:
        report_json.parent.mkdir(parents=True, exist_ok=True)
        report_json.write_text(json.dumps(rel, ensure_ascii=False, indent=2), encoding="utf-8")
    if summary_md:
        summary_md.parent.mkdir(parents=True, exist_ok=True)
        summary_md.write_text(ci.resumo_markdown(rel), encoding="utf-8")


def _hoje() -> dt.date:
    return dt.datetime.now(ZoneInfo("America/Sao_Paulo")).date()


def _utf8() -> None:
    reconfigure = getattr(sys.stdout, "reconfigure", None)
    if reconfigure:
        reconfigure(encoding="utf-8")  # o console do Windows usa cp1252


@app.command()
def version() -> None:
    """Mostra a versão."""
    typer.echo(__version__)


@app.command()
def probe(
    sources: Annotated[
        list[str] | None, typer.Argument(help="Fontes: " + ", ".join(probe_mod.SOURCES) + ". Padrão: todas.")
    ] = None,
    out: Annotated[Path, typer.Option(help="Pasta de saída dos fixtures.")] = probe_mod.DEFAULT_OUT,
    report: Annotated[Path | None, typer.Option(help="Grava o resultado em JSON.")] = None,
) -> None:
    """Sonda as fontes com chamadas mínimas e grava a resposta real como fixture."""
    try:
        code = probe_mod.run(sources, out, report)
    except ValueError as e:
        raise typer.BadParameter(str(e)) from e
    raise typer.Exit(code)


@app.command()
def run(
    dataset: Annotated[str, typer.Option(help="acoes, bdrs, acoes_liquidez, pregoes ou all.")] = "all",
    dry_run: Annotated[bool, typer.Option(help="Calcula e valida sem gravar nada.")] = False,
    weekly: Annotated[bool, typer.Option(help="Rotina semanal: revisita todos os detalhes e atualiza listas.")] = False,
    report_json: Annotated[Path | None, typer.Option(help="Grava o relatório da execução em JSON.")] = None,
    summary_md: Annotated[Path | None, typer.Option(help="Grava o resumo em Markdown (Job Summary).")] = None,
    date: Annotated[str | None, typer.Option(help="Data de referência AAAA-MM-DD (padrão: hoje em Brasília).")] = None,
) -> None:
    """Busca, normaliza, valida e publica os datasets."""
    _utf8()
    if dataset not in (*DATASETS, "all"):
        raise typer.BadParameter(f"use {', '.join(DATASETS)} ou all")
    ctx = pipeline.Contexto(hoje=dt.date.fromisoformat(date) if date else _hoje(), dry_run=dry_run, semanal=weekly)
    resultados = pipeline.run(ctx, list(DATASETS) if dataset == "all" else [dataset])
    _gravar_relatorio(ctx, resultados, report_json, summary_md)
    falhou = False
    for r in resultados:
        estado = "publicado" if r.publicado else "NÃO publicado"
        typer.echo(f"{r.dataset}: {estado} ({r.contagem} registros, {r.eventos} evento(s), mudou={r.mudou})")
        if r.erro:
            typer.echo(f"  erro: {r.erro}", err=True)
        if r.relatorio:
            typer.echo("  " + r.relatorio.markdown().replace("\n", "\n  "))
        for a in r.avisos:
            typer.echo(f"  aviso: {a}")
        falhou |= bool(r.erro) or not r.publicado
    raise typer.Exit(1 if falhou else 0)


@backfill_app.command("cotahist")
def backfill_cotahist(
    start: Annotated[str, typer.Option("--from", help="Mês inicial AAAA-MM.")],
    end: Annotated[str | None, typer.Option("--to", help="Mês final AAAA-MM (padrão: mês anterior ao atual).")] = None,
    force: Annotated[bool, typer.Option(help="Refaz meses cuja partição já é a oficial (mensal).")] = False,
    datasets: Annotated[str, typer.Option(help="Recortes separados por vírgula: acoes, bdrs.")] = "acoes,bdrs",
) -> None:
    """Carrega partições mensais do COTAHIST (arquivos `M`), lendo cada arquivo uma só vez."""
    _utf8()
    hoje = _hoje()
    fim = end or f"{(hoje.replace(day=1) - dt.timedelta(days=1)):%Y-%m}"
    nomes = [n.strip() for n in datasets.split(",") if n.strip()]
    if not nomes or any(n not in CATEGORIAS_BACKFILL for n in nomes):
        raise typer.BadParameter(f"datasets deve usar {sorted(CATEGORIAS_BACKFILL)}")
    http = Http("b3_cotahist")
    for ano, mes in b3_cotahist.meses_entre(start, fim):
        chave = f"{ano}-{mes:02d}"
        alvos = []
        for n in nomes:
            cat = CATEGORIAS_BACKFILL[n]
            pasta = paths.data_dir() / "history" / cat.pasta
            atual = b3_cotahist.ler_particao(chave, pasta)
            if force or not (atual and atual["fonte"] == "mensal"):
                alvos.append((cat, pasta))
        if not alvos:
            typer.echo(f"{chave}: já oficial, pulando")
            continue
        r = b3_cotahist.processar_mensal_varias(
            http, ano, mes, cache=paths.cache_dir() / "b3_cotahist", alvos=alvos, reutilizar=True
        )
        typer.echo(f"{chave}: " + ", ".join(f"{k} {v['status']} ({v.get('tickers', 0)} tickers)" for k, v in r.items()))


@backfill_app.command("pregoes")
def backfill_pregoes(
    start: Annotated[
        str | None, typer.Option("--from", help="Mês inicial AAAA-MM (padrão: pregoes.guardar_desde).")
    ] = None,
) -> None:
    """Refaz as partições de pregões (ADR 0013) até o mês corrente, reaproveitando os ZIPs do cache.

    Mês com partição de volume oficial: arquivo `M`. Mês ainda provisório (o corrente, ou o anterior antes de sair o `M`):
    os arquivos `D` dos pregões já processados. Só baixa o que faltar no cache.
    """
    _utf8()
    desde = carregar_indicadores().pregoes.guardar_desde
    inicio = start or desde
    if inicio < desde:
        raise typer.BadParameter(f"antes de {desde} não se guardam pregões (config/indicadores.yaml)")
    http = Http("b3_cotahist")
    cache = paths.cache_dir() / "b3_cotahist"
    historia = paths.data_dir() / "history"
    alvos = [(cat, historia / cat.pasta_pregoes) for cat in b3_cotahist.CATEGORIAS]
    processados = sorted({d for cat in b3_cotahist.CATEGORIAS for d in State(cat.estado).get("processados", [])})
    for ano, mes in b3_cotahist.meses_entre(inicio, f"{_hoje():%Y-%m}"):
        chave = f"{ano}-{mes:02d}"
        volume = b3_cotahist.ler_particao(chave, historia / b3_cotahist.BDR.pasta)
        if volume and volume["fonte"] == "mensal":
            fonte, urls = "mensal", [b3_cotahist.url_mensal(ano, mes)]
        else:
            fonte = "diario"
            urls = [b3_cotahist.url_diario(dt.date.fromisoformat(d)) for d in processados if d.startswith(chave)]
        if not urls:
            typer.echo(f"{chave}: nenhum pregão processado, pulando")
            continue
        arquivos = [b3_cotahist.zip_em_cache(http, u, cache) for u in urls]
        r = b3_cotahist.regravar_pregoes(arquivos, chave, fonte, alvos)
        typer.echo(
            f"{chave} ({fonte}, {len(arquivos)} arquivo(s)): " + ", ".join(f"{k} {v} tickers" for k, v in r.items())
        )


@backfill_app.command("fca")
def backfill_fca(
    start: Annotated[
        int, typer.Option("--from", help="Ano inicial (a CVM publica a partir de 2010).")
    ] = cvm_fca.ANO_INICIAL,
) -> None:
    """Baixa os FCA dos anos fechados para `data/history/fca/`."""
    _utf8()
    http = Http("cvm_fca")
    state = State("cvm_fca")
    for ano in range(start, _hoje().year + 1):
        artefato = cvm_fca.fetch_ano(http, ano, state=state, cache=paths.cache_dir(), forcar=True)
        if artefato:
            linhas = list(cvm_fca.parse_zip(artefato.path))
            cvm_fca.salvar_particao(ano, linhas)
            typer.echo(f"{ano}: {len(linhas)} linhas")
    state.save()


@backfill_app.command("fca-valores")
def backfill_fca_valores(
    start: Annotated[
        int | None, typer.Option("--from", help="Ano inicial (padrão: o de config/indicadores.yaml).")
    ] = None,
) -> None:
    """Grava os valores mobiliários do FCA em `data/history/fca_valor_mobiliario/`. Reaproveita os ZIPs do cache."""
    _utf8()
    inicio = start or carregar_indicadores().fca_valor_mobiliario.ano_inicial
    http = Http("cvm_fca")
    pasta = cvm_fca.valores_mobiliarios_dir()
    for ano in range(inicio, _hoje().year + 1):
        destino = raw_path("cvm_fca", f"fca_{ano}.zip", paths.cache_dir())
        if not (destino.exists() and zipfile.is_zipfile(destino)):
            http.download(cvm_fca.url_ano(ano), destino).raise_for_status()
        linhas = list(cvm_fca.parse_valor_mobiliario(destino))
        cvm_fca.salvar_valores_mobiliarios(ano, linhas, pasta)
        typer.echo(f"{ano}: {len(linhas)} linhas")


@app.command()
def validate() -> None:
    """Valida os arquivos de data/public contra os JSON Schemas."""
    _utf8()
    erros = pipeline.validar_publicados()
    for e in erros:
        typer.echo(e, err=True)
    typer.echo("ok" if not erros else f"{len(erros)} erro(s)")
    raise typer.Exit(1 if erros else 0)


@report_app.callback()
def report(ctx: typer.Context) -> None:
    """Sem subcomando, imprime um resumo em Markdown (Job Summary e Issues)."""
    _utf8()
    if ctx.invoked_subcommand is None:
        typer.echo(pipeline.resumo_markdown())


@report_app.command("monthly")
def report_monthly(mes: Annotated[str, typer.Option(help="Mês AAAA-MM.")]) -> None:
    """Grava data/public/relatorios/AAAA-MM.json."""
    destino = pipeline.gerar_relatorio(pipeline.Contexto(hoje=_hoje()), mes)
    typer.echo(str(destino))


@backfill_app.command("snapshots-site")
def backfill_snapshots_site(
    start: Annotated[str, typer.Option("--from", help="Mês inicial AAAA-MM.")],
    end: Annotated[str | None, typer.Option("--to", help="Mês final AAAA-MM (padrão: mês anterior ao atual).")] = None,
) -> None:
    """Gera a posição compacta de cada mês em data/snapshots_site. Sem rede."""
    _utf8()
    hoje = _hoje()
    fim = end or f"{(hoje.replace(day=1) - dt.timedelta(days=1)):%Y-%m}"
    ctx = pipeline.Contexto(hoje=hoje)
    for ano, mes in b3_cotahist.meses_entre(start, fim):
        chave = f"{ano}-{mes:02d}"
        typer.echo(f"{chave}: {', '.join(pipeline.gerar_snapshot_site(ctx, chave))}")


@app.command("seed-import")
def seed_import_cmd() -> None:
    """Converte seed/ no formato novo de data/ (carga inicial)."""
    _utf8()
    r = seed_import.importar()
    typer.echo(f"importado do seed: {r['acoes']} companhias, {r['bdrs']} BDRs")


@app.command()
def monthly(
    report_json: Annotated[Path | None, typer.Option(help="Grava o relatório da execução em JSON.")] = None,
    summary_md: Annotated[Path | None, typer.Option(help="Grava o resumo em Markdown (Job Summary).")] = None,
    date: Annotated[str | None, typer.Option(help="Data de referência AAAA-MM-DD.")] = None,
) -> None:
    """Rotina mensal: reconcilia o COTAHIST do mês fechado, guarda o snapshot e refaz a publicação completa."""
    _utf8()
    ctx = pipeline.Contexto(hoje=dt.date.fromisoformat(date) if date else _hoje(), semanal=True)
    resultados = [pipeline.mensal(ctx), *pipeline.run(ctx, list(DATASETS))]
    if not any(r.erro for r in resultados):  # depois da reconciliação e da publicação completa
        mes = f"{(ctx.hoje.replace(day=1) - dt.timedelta(days=1)):%Y-%m}"
        pipeline.gerar_relatorio(ctx, mes)
        pipeline.gerar_snapshot_site(ctx, mes)
    _gravar_relatorio(ctx, resultados, report_json, summary_md)
    for r in resultados:
        typer.echo(f"{r.dataset}: {'ok' if r.publicado and not r.erro else 'FALHOU'} {r.erro}".strip())
        for a in r.avisos:
            typer.echo(f"  aviso: {a}")
    raise typer.Exit(1 if any(r.erro or not r.publicado for r in resultados) else 0)


@app.command("commit-message")
def commit_message(report: Annotated[Path, typer.Option(help="Relatório JSON da execução.")]) -> None:
    """Imprime a mensagem do commit de dados."""
    typer.echo(ci.mensagem_commit(json.loads(report.read_text(encoding="utf-8"))))


@app.command("issues")
def issues_cmd(
    report: Annotated[Path, typer.Option(help="Relatório JSON da execução.")],
    dry_run: Annotated[bool, typer.Option(help="Só mostra o plano, sem chamar o gh.")] = False,
) -> None:
    """Abre, atualiza e fecha as Issues `data-quality` (uma por fonte) conforme o relatório."""
    _utf8()
    rel = json.loads(report.read_text(encoding="utf-8"))
    plano = issues.planejar(rel, {} if dry_run else issues.listar_abertas())
    for a in plano:
        typer.echo(f"{a.tipo}: {a.titulo}")
    if not dry_run:
        issues.executar(plano)
