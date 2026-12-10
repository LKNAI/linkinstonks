# AGENTS.md

Guia para agentes (e pessoas) neste repositório. `CLAUDE.md` aponta para este arquivo. Mantenha-o atualizado com os comandos reais.

## O que é
linkinstonks (antigo Painel B3): site estático (Next.js, Vercel) que mostra escrituradores de ações e depositárias de BDRs, alimentado por um ETL em Python que roda no GitHub Actions a partir de fontes públicas da B3 e da CVM. Especificação completa: `PROMPT_PAINEL_B3.md`. Estado e decisões: `docs/`.

## Regras que não se negociam
- **`seed/` é somente leitura.** Nunca editar nem apagar (o CI falha em PR que a altere). Também não reescrever `data/history/`; `data/events/` é append-only.
- **Custo zero, sem segredos.** Só site estático (`output: 'export'`), sem Serverless Functions. O único token é o `GITHUB_TOKEN` do Actions.
- **Dados nunca inventados.** Fonte falhou: manter o último dado bom e registrar. Nada de endpoint, campo, CNPJ ou cor de marca "de cabeça": confirmar na fonte (`docs/fontes.md`) ou perguntar.
- **Saídas determinísticas:** chaves ordenadas, `ensure_ascii=False`, sem timestamp dentro dos dados (só em `meta`), `\n` no fim. Uma execução sem mudança na fonte não gera commit.
- **O CI nunca acessa a rede.** `etl/tests/conftest.py` bloqueia sockets; use fixtures (`etl/tests/fixtures`) e `respx`.
- **Idioma:** interface e documentação em pt-BR; código, variáveis e commits podem ser em inglês (Conventional Commits).
- **Não fazer push** sem o dono pedir.

## Estrutura
```
etl/   Python 3.12 (uv). Pacote painel_etl: cli, pipeline, seed_import, core/, sources/, datasets/, normalize/, probe.py
web/   Next.js 16 + TypeScript strict + Tailwind 4 (pnpm). Export estático em web/out
data/  public/ (contrato com o site) · snapshots_site/ (meses passados no site) · history/ · events/ · state/
config/  instituicoes.yaml · sources.yaml · indicadores.yaml · overrides/*.csv
schemas/ JSON Schema de cada arquivo de data/public
docs/  arquitetura, fontes, metodologia, paridade, decisoes/ (ADRs)
```

## Comandos
| o quê | comando |
|---|---|
| instalar tudo | `make setup` (ou `cd etl && uv sync`; `cd web && pnpm install`) |
| testes ETL | `cd etl && uv run pytest` |
| lint/tipos ETL | `cd etl && uv run ruff check . && uv run ruff format --check . && uv run mypy` |
| testes web | `cd web && pnpm test` |
| lint/tipos web | `cd web && pnpm lint && pnpm typecheck && pnpm format:check` |
| build estático | `cd web && pnpm build` (roda `prebuild`: copia `data/public` → `web/public/data`; e `postbuild`: apaga do export a pré-busca e o `index.txt` das páginas de detalhe, ADR 0002) |
| e2e | `cd web && pnpm test:e2e` (precisa do build; `pnpm exec playwright install chromium` na 1ª vez; inclui acessibilidade com axe) |
| orçamento de JS | `cd web && pnpm build && pnpm budget` (≤ 200 KB gzip por rota; roda no CI) |
| sondar fontes | `cd etl && uv run painel-etl probe [fonte]` (usa a rede; regrava fixtures) |
| rodar o ETL | `cd etl && uv run painel-etl run [--dataset acoes\|bdrs\|acoes_liquidez\|pregoes\|all] [--weekly] [--dry-run] [--date AAAA-MM-DD]` (usa a rede; `--weekly` revisita todos os detalhes e atualiza as listas de depositárias) |
| carga histórica | `painel-etl backfill cotahist --from 2024-11 [--datasets acoes,bdrs] [--force]` (reaproveita os ZIPs do cache) · `painel-etl backfill fca --from 2010` · `painel-etl backfill fca-valores --from 2018` · `painel-etl backfill pregoes [--from AAAA-MM]` (fatos do dia, ADR 0013; meses oficiais pelo ZIP `M`, o mês provisório pelos `D` já processados) |
| relatório mensal | `painel-etl report monthly --mes AAAA-MM` (sem rede; a rotina mensal já o gera) |
| posição de meses passados | `painel-etl backfill snapshots-site --from AAAA-MM [--to AAAA-MM]` (sem rede; ADR 0011) |
| rotina mensal e automacao | `painel-etl monthly` (reconcilia o COTAHIST do mes fechado + snapshot) · `painel-etl commit-message --report R.json` · `painel-etl issues --report R.json [--dry-run]`; os workflows em `.github/workflows` so orquestram esses comandos (ver `docs/operacao.md`) |
| validar / resumir | `painel-etl validate` (JSON Schema de `data/public`) · `painel-etl report` (Markdown) |
| carga inicial do seed | `painel-etl seed-import` (só para ter dados; um `run` normal os substitui) |
| testes golden | `cd etl && uv run pytest tests/golden` (paridade com o seed, sem rede) |
| capturas do assistente | `cd web && pnpm build && node scripts/capturas-assistente.mjs [antes\|depois]` (1440, 1024 e 390 px em `docs/capturas/assistente/`) |
| tudo do CI | `make check` |

Sem `make` (Windows): rode os comandos da tabela. Se o Controle de Aplicativo do Windows bloquear os executáveis de `.venv/Scripts`, use `uv run python -m pytest` (também `ruff` e `mypy`) e `uv run python -c "from painel_etl.cli import app; app()" <comando>`.

## Convenções
- **ETL:** `ruff` (linha 120), `mypy --strict`, `pydantic` v2 nos modelos. Um módulo por fonte em `sources/` (`fetch` + `parse`); datasets em `datasets/`. Novo dataset = módulo + schema + rota + entrada em `sources.yaml` (`docs/adicionar-dataset.md`; exemplo real: `acoes_liquidez`).
- **Indicadores:** limiares só em `config/indicadores.yaml`; definição e fórmula em `docs/metodologia.md`. Linguagem factual: descrever o dado, sem julgar.
- **Contratos:** `schema_version` é `MAJOR.MINOR` (ADR 0008). Campo novo sobe o minor nos JSON Schemas e no zod juntos; campo removido exige subir o major (`tests/unit/test_contrato_schemas.py`).
- **Web:** Prettier (linha 110), ESLint do Next. Números `Intl.NumberFormat('pt-BR')`, datas `dd/mm/aaaa`, fuso `America/Sao_Paulo` (`web/lib/format.ts`). Componentes de gráfico/tabela genéricos, sem lógica de domínio.
- **Next.js 16:** a versão tem diferenças em relação ao que se conhece; a documentação oficial vem no pacote em `web/node_modules/next/dist/docs/` (ver `web/AGENTS.md`). `headers`/`redirects`/`rewrites` do Next **não** funcionam com `output: 'export'`; cabeçalhos ficam no `vercel.json`.
- **GitHub Actions:** actions de terceiros fixadas por **SHA** (com a versão em comentário). Resolver o SHA com `gh api`, nunca de memória.
- **Node:** o projeto roda no Node 20.19+ (máquina do dono) e o CI usa Node 22. Por isso `vitest` e `jsdom` estão numa major anterior (ver `dependabot.yml`).

## Armadilhas já conhecidas (detalhes em `docs/fontes.md`)
- `GetDetail` e `GetCategoryBDRETF` da B3 devolvem **JSON dentro de string**: decodificar duas vezes.
- FCA e CAD da CVM e o COTAHIST são **ISO-8859-1**; COTAHIST usa `\r\n` e 245 colunas.
- No FCA, um documento pode ter **mais de uma linha** de escriturador; o "atual" é o sem `Data_Fim_Atuacao`. CNPJ e nome nem sempre concordam: comparar pela raiz do CNPJ e, em conflito, vale o nome (`docs/decisoes/0000-decisoes-fase-0.md`).
- O fuso `America/Sao_Paulo` exige o pacote `tzdata` no Windows (já é dependência). `selectolax` 1.0 só tem o backend `lexbor`.
- Itaú bloqueia clientes não-navegador (403): sem scraper; curadoria manual em `config/overrides/depositarias.csv`. **Não** tentar contornar o bloqueio.
- A coleta do Bradesco Custódia foi retirada (ADR 0012): os endpoints passaram a devolver HTML. Os programas dele também são só curadoria manual no mesmo CSV.
- A chave confiável de BDR na API da B3 é `typeBDR`, não `type`.
- Em YAML, `ON` sem aspas vira booleano: as espécies em `config/indicadores.yaml` ficam entre aspas.
- `TOTNEG` tem 5 dígitos e parece estourar em 99.999 (`docs/metodologia.md`). `CODBDI` não filtra ações.
- **Não coletar** das páginas "Boletim diário" e "Pesquisa por pregão" da B3: elas vedam a coleta automatizada (ADR 0006).
- **Efeito do React em uma linha:** `useEffect(() => el.scrollIntoView())` quebra no Chromium novo, que devolve uma Promise tomada como limpeza ("h is not a function"). Use chaves no corpo do efeito.
- **Termos da B3:** o site publica dados de negociação sem autorização da B3, por decisão do dono (ADR 0009). O texto do pedido de autorização está nesse ADR.

## Fases
0 descoberta ✅ · 1 esqueleto e CI ✅ · 2 ETL de ações ✅ · 3 ETL de BDRs ✅ · 4 front com paridade ✅ · 5 páginas novas ✅ · 6 automação e deploy ✅ · 7 endurecimento (em andamento: ver `docs/qualidade.md`) · 8 novas funcionalidades ✅ (no `main` desde 03/11/2026; pendências em `docs/fase8-relatorio-final.md`). Cada fase termina com relatório; só avançar com autorização do dono.
