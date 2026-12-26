# Operação e deploy

Guia para colocar o linkinstonks no ar e mantê-lo. A Parte 1 são os passos que **você** executa (eu não tenho como criar o repositório nem o projeto na Vercel por você). A Parte 2 é o runbook do dia a dia.

## Estado atual (2026-10-29)
- **Repositório criado e publicado:** https://github.com/LKNAI/linkinstonks (público). Permissões do Actions em "leitura e escrita", Issues ligadas. A pasta local `various/` ficou fora do Git (`.git/info/exclude`).
- **CI:** o primeiro CI real no GitHub passou inteiro (ETL em 17 s; lint, tipos, testes, build e e2e do site).
- **Acesso às fontes a partir do GitHub (`probe`):** todas responderam como esperado, sem precisar do plano B da seção 9.4: B3 (lista, detalhes, BDRs, COTAHIST diário e mensal), CVM (FCA e cadastro), Banco B3 e Bradesco. **Novidade: a página de BDR do Itaú respondeu 200 no runner do GitHub** (daqui, do computador local, dava 403). A subpágina com a lista (`/investmentservices/escrituracao/bdr/programas-nao-patrocinados/`) ainda não foi consultada; a decisão de manter o Itaú só por curadoria manual pode ser revista.
- **Pendente:** conectar a Vercel (Parte 1, passo 3) e rodar a semana simulada (passo 4).

## Parte 1. Passos para publicar

### 1. Criar o repositório (uma vez)
1. No GitHub, crie `LKNAI/linkinstonks` como repositório **público** (Actions gratuito e sem limite prático de minutos). Não marque "Add README".
2. Neste computador, na pasta do projeto:
   ```bash
   git remote add origin https://github.com/LKNAI/linkinstonks.git
   git push -u origin main
   ```
   Antes do primeiro `push`, confira `git status`: a pasta `various/` não está versionada (decida se quer commitá-la).
3. Em **Settings → Actions → General → Workflow permissions**, marque **Read and write permissions**. O ETL precisa de `contents: write` para commitar os dados e de `issues: write` para as Issues de qualidade (cada workflow já pede só isso, por `permissions`).
4. Em **Settings → Actions → General**, confirme que as Actions estão habilitadas. Em **Settings → Features**, confirme que **Issues** está ligado.

### 2. Testar o acesso às fontes a partir do GitHub (Fase 0, item pendente)
**Actions → probe → Run workflow.** O resumo da execução mostra, fonte por fonte, se B3, CVM e bancos aceitam os IPs do GitHub. Se alguma bloquear, aplique o plano B da seção 9.4 do prompt (cabeçalhos honestos e ritmo mais lento; depois runner self-hosted; depois proxy) e registre num ADR. Não use cabeçalhos que se façam passar por navegador contra proteções anti-robô.

### 3. Conectar na Vercel
1. Em vercel.com → **Add New → Project** → importe `LKNAI/linkinstonks`. Plano **Hobby** (uso não comercial).
2. **Project Name:** `linkinstonks`. **Root Directory:** `web`.
3. Ative **"Include source files outside of the Root Directory in the Build Step"**. É necessário: o `prebuild` lê `../data/public`.
4. Framework Preset: **Other** (já vem do `web/vercel.json`, com `framework: null`, que também define install, build, cabeçalhos e o `ignoreCommand`). Não precisa de variável de ambiente; se usar outro domínio, defina `SITE_URL` (sitemap, `robots.txt` e feed).
5. **Deploy.** O primeiro deploy nunca é pulado: o `ignoreCommand` compara com o último commit *já implantado* (`VERCEL_GIT_PREVIOUS_SHA`, vazio no primeiro deploy). Uma versão anterior comparava `HEAD^ HEAD` e cancelou o primeiro deploy ("Ignored Build Step ... exit code 0") quando o último commit era só de documentação; foi corrigida e tem teste (`web/tests/unit/vercel.test.ts`). O comando termina em `|| exit 1`: se o SHA anterior não existir mais (clone raso, ou branch rebaseado), o `git diff` sai com 128, e a Vercel, que só aceita 0 ou 1, falhava o deploy em poucos segundos, antes do build (PR #32, dez/2026). Os branches `dependabot/**` não geram deploy (`git.deploymentEnabled` no `web/vercel.json`): no plano Hobby a Vercel recusa commits de autor sem acesso à conta, e o preview desses PRs falhava em poucos segundos, antes do build (PR #22, dez/2026). O build deles é validado pelo CI; o merge leva o commit ao `main` com o seu nome. Se `linkinstonks.vercel.app` não estiver disponível, a Vercel sugere outro nome; nesse caso defina `SITE_URL` com o endereço final.
   **Output Directory: `out`, sem o preset Next.js.** O `web/vercel.json` fixa `framework: null` e `outputDirectory: "out"`: a Vercel só publica os arquivos que o Next gerou em `web/out`, já podados pelo `postbuild` (ADR 0002). As duas combinações com o preset Next.js não servem: com `outputDirectory: "out"`, os dois primeiros deploys falharam com `NEXT_NO_ROUTES_MANIFEST` (o preset procura o `routes-manifest.json` nessa pasta); com `.next`, a Vercel monta o deploy a partir do build do Next e publica também os arquivos que a poda apagou do `out` (PR #31, dez/2026). O valor do `vercel.json` vale mais que o do painel.
6. Depois do primeiro deploy, abra `/acoes/` e `/bdrs/` e **verifique o console do navegador**: o Next 16 gera arquivos de pré-busca em pastas e o cliente os pede com pontos (ver ADR 0002). Os links do menu já desligam a pré-busca; se aparecer 404 de `__next.*.txt`, adicione um `rewrites` no `web/vercel.json`.

### 4. Primeira coleta automática e "semana simulada"
Sem esperar o cron, dispare à mão em **Actions**:
1. `etl-weekly` → Run workflow (dataset `all`). Revisita todos os detalhes e atualiza as listas de depositárias. Deve terminar verde.
2. `etl-daily` → Run workflow duas vezes seguidas. A **segunda** execução deve dizer "Sem mudanças em data/: nenhum commit" (prova de idempotência).
3. `etl-daily` com `date` = dias seguintes (um por dia útil de uma semana) para simular o calendário; dias de fim de semana/feriado não geram arquivo de COTAHIST e ficam pendentes por 3 dias (comportamento esperado).
4. `etl-monthly` com `date` = primeiro dia do mês seguinte, para exercitar a reconciliação do COTAHIST e o snapshot em `data/history/snapshots/AAAA-MM/`.
5. Conferir: um commit `data(acoes,bdrs): atualização AAAA-MM-DD [+N eventos]` por mudança real, a Vercel publicando só quando `web/` ou `data/public/` mudaram, e a aba **Issues** sem `data-quality` abertas.

O ensaio local desse ciclo (dados adulterados → eventos → mensagem de commit → Issues) foi feito na Fase 6; o resultado está no relatório da fase.

## Parte 2. Runbook

### Como o dia a dia funciona
| workflow | quando (UTC) | faz |
|---|---|---|
| `etl-daily` | `23 1 * * 2-6` (≈ 22h23 BRT, seg a sex) | lista B3 + rodízio de `GetDetail`; COTAHIST do dia; FCA do ano se mudou; publica `acoes` e `bdrs` |
| `etl-weekly` | `41 9 * * 0` (dom ≈ 06h41 BRT) | tudo do diário + revisita completa dos detalhes, listas do Banco B3, cadastro CVM |
| `etl-monthly` | `7 11 5 * *` (dia 5) | reconcilia o COTAHIST mensal do mês fechado, snapshot em `data/history/snapshots/`, refaz a publicação completa e gera o relatório do mês e a posição compacta em `data/snapshots_site/` |
| `keepalive` | `17 6 15 * *` | commit vazio se o repositório ficou parado há mais de 45 dias; reativa os agendamentos |
| `ci` | PR e push | lint, tipos, testes, build, e2e e `painel-etl validate` |
| `probe` | manual | testa o acesso às fontes |

Todos os ETLs usam `concurrency: etl` (sem cancelar), `permissions` mínimas e actions fixadas por SHA. Entradas manuais passam por variáveis de ambiente, nunca coladas no script. O fluxo do ETL é: roda → valida os JSON Schemas → **só então** commita (e só se `data/` mudou) → resumo → Issues → falha o job se algo deu errado.

### Uma fonte falhou
1. O job fica vermelho e abre/atualiza **uma** Issue `[data-quality] <fonte>` (label `data-quality`) com o erro e o link da execução. O site **mantém o último dado bom**; a página `/status` e a faixa de aviso mostram o atraso (diárias: 3 dias úteis; semanais: 10 dias).
2. Veja o **Job Summary** da execução. Causas comuns: a B3 mudou um endpoint (atualize `docs/fontes.md`, a fonte em `etl/src/painel_etl/sources/` e regrave a fixture com `painel-etl probe <fonte>`); bloqueio de IP; queda temporária.
3. Quando a fonte voltar na execução seguinte, **a Issue se fecha sozinha**. Para forçar: Actions → o workflow → Run workflow.

### Portão de qualidade reprovou (dataset não publicado)
Abre a Issue `[data-quality] dataset:acoes` (ou `bdrs`) com os erros (queda de registros acima de 10%, campo obrigatório ausente, ticker duplicado, data futura...). O dataset anterior permanece. Investigue a fonte; se a queda for real e legítima (ex.: muitas deslistagens), ajuste o limite em `config/sources.yaml` e rode o workflow à mão.

### Instituição nova ou nome de escriturador que não casa
Abre a Issue `[data-quality] nomes-nao-mapeados` com os textos. Inclua a instituição (id, nome, CNPJ tirado do `CNPJ_Escriturador` do FCA, nunca de memória, aliases/padrões e cor) em `config/instituicoes.yaml` e rode `etl-daily`. O site mostra o nome original até lá, nunca falha em silêncio.

### BDR sem depositária
Aparece em `/status`. Se você souber a depositária **e a fonte**, acrescente uma linha em `config/overrides/depositarias.csv` (`ticker;nome;depositaria;fonte;data;observacao`, com o id da instituição). O Itaú bloqueia coleta automática e a coleta do Bradesco foi retirada (ADR 0012): os programas dos dois são mantidos aqui à mão, sem aviso automático de mudança.

### Nome popular que o assistente e a busca não acham
Nomes anteriores vêm sozinhos do FCA da CVM (`nomes_anteriores` em `acoes.json`, desde 2010). Apelido de marca (Panvel, da Dimed) só entra por `config/overrides/apelidos.csv` (`codigo_cvm;apelido;fonte;data;observacao`), com a URL de uma página da própria companhia que use o apelido; linha sem fonte é ignorada. Vale a partir do próximo `etl-daily`.

### Relatório mensal e mês passado
A rotina mensal grava o relatório em `data/public/relatorios/AAAA-MM.json` e a posição em `data/snapshots_site/AAAA-MM/`, depois da reconciliação. Para refazer um mês, sem rede:
```bash
cd etl
uv run painel-etl report monthly --mes AAAA-MM
uv run painel-etl backfill snapshots-site --from AAAA-MM --to AAAA-MM
```
Um mês só é tratado como real se estiver em `data/history/snapshots/datas_coleta.json`, com a data da coleta. Se o snapshot tiver sido gravado por uma versão antiga do código, inclua o mês nesse arquivo antes de refazer; sem isso, ele sai como reconstituído. Fontes com problema vão para `data/history/qualidade/AAAA-MM.jsonl`, lido pelo relatório.

### Reprocessar ou recarregar histórico
```bash
cd etl
uv run painel-etl backfill fca --from 2010                    # FCA dos anos fechados
uv run painel-etl backfill cotahist --from 2024-11            # partições mensais do COTAHIST (--datasets acoes,bdrs; lê cada ZIP uma vez)
uv run painel-etl backfill fca-valores --from 2018            # valores mobiliários do FCA
uv run painel-etl backfill pregoes                           # fatos do dia (ADR 0013), desde pregoes.guardar_desde; reaproveita os ZIPs do cache
uv run painel-etl run --dataset all --weekly                  # publicação completa
uv run painel-etl validate                                    # JSON Schemas
```
Depois, `git diff --stat data/` mostra o que mudou antes de commitar.

### Reverter dados ruins
Os dados são versionados: `git revert <commit de dados>` desfaz a publicação e a Vercel reimplanta. `data/events/` é append-only; ao reverter, remova à mão só os eventos do commit revertido.

### Eventos e feed
`data/events/AAAA.jsonl` guarda cada mudança (troca de escriturador, novo BDR, entrada e saída das categorias de pouca negociação...). O site mostra os 500 mais recentes em `/novidades` e no feed Atom `/feed.xml`.

### Custos
| item | estimativa | observação |
|---|---|---|
| Vercel | US$ 0 | Hobby, só site estático. Um deploy por commit na `main` (limite de 100 por dia); o `ignoreCommand` pula a build quando nada de `web/`, `data/public/` ou `schemas/` mudou |
| GitHub Actions, repositório público | US$ 0 | minutos gratuitos nos runners padrão |
| GitHub Actions, se o repositório for privado | ≈ 200 min/mês | **estimativa, a medir nas primeiras execuções**: diário ~5 min × 22 + semanal ~15 min × 4 + mensal ~20 min + CI. Cabe nos 2.000 min gratuitos. Medido no ensaio local: o passo do ETL diário levou 60 s; some ~1 a 2 min de preparação do runner (uv, cache). Registre os tempos reais aqui depois da primeira semana |

### Limites de tamanho
`data/public/` ≈ 10,5 MB, dos quais 6,3 MB são os fatos do dia em `pregoes/` (7 arquivos mensais por categoria; orçamento de 20 MB em `config/indicadores.yaml`; o `painel-etl validate` e a build falham acima disso). `data/snapshots_site/` ≈ 21 MB em 37 meses, com no máximo 633 KB por mês (orçamento próprio de 700 KB por mês e retenção de 36 meses; a build falha acima disso; JSON sem espaços desde 2026-12-09, com liquidez e faixa de ticket, ADR 0011). `data/history/` cresce cerca de 315 KB por mês de COTAHIST (190 KB de BDRs e 125 KB de ações) e ~30 KB por ano de FCA; as partições de pregões (`data/history/pregoes_*`, ADR 0013) crescem cerca de 940 KB por mês, de mai/2026 em diante; as partições do COTAHIST vão de dez/2021 em diante (carga de 2026-12-08, `painel-etl backfill cotahist --from 2021-12 --to 2024-10`). Se o repositório se aproximar de 500 MB, registre um ADR e mova os históricos para assets de GitHub Releases.

### Tempo dos workflows
Orçamento: diário abaixo de 8 minutos, mensal abaixo de 20. Medido em 2026-11-03, nesta máquina, sem o tempo de preparação do runner: `run --dataset all` em 1 min, sem pregão novo a processar; leitura de um arquivo `M` em cerca de 4 s (24 meses em 1 min 30 s); relatório mensal em cerca de 6 s e posição compacta de um mês em cerca de 4 s, os dois sem rede. No GitHub Actions, o `etl-daily` levou 1 min 33 s (manual, 03/11, com o primeiro arquivo diário de novembro) e 1 min 37 s (agendado, 04/11), já com a preparação do runner. **O `etl-monthly` ainda não foi medido com este código:** a primeira execução é em 05/11/2026.

### Pontos que dependem de você ou ainda não foram verificados
- O `probe.yml` precisa ser rodado no GitHub (Passo 2).
- A pré-busca de links na Vercel (Passo 3.6).
- O `workflow_dispatch` pede `dataset`, `date` e `weekly`; **não** há seleção de fontes individuais (o prompt citava "fontes"): cada dataset já isola as suas fontes e o disjuntor derruba só a que falha.
- A estimativa de minutos do Actions é teórica até a primeira semana de execuções reais.
