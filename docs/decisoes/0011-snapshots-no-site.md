# ADR 0011: posição de meses passados e retenção de snapshots

**Status:** aceita (Fase 8, item 8.6, 2026-11-03)

## Contexto
O item 8.6 pede ver as telas como estavam em um mês passado. Só existe um snapshot real, 2026-09, e ele não é a foto do fim do mês: foi gravado em 29/10/2026 (`docs/fase8-etapa0.md`). O de 2026-10 sai na rotina de 05/11/2026.

## Decisão
- **Pasta:** `data/snapshots_site/AAAA-MM/{acoes,bdrs}.json`, em colunas + linhas, sem repetir os nomes dos campos: foi o que coube no orçamento (831 KB no formato comum, em 2026-09). A build copia para `/data/snapshots/` e gera `index.json`.
- **Retenção e orçamento:** últimos 36 meses e até 700 KB por mês (600 KB até a revisão de 2026-12-09), em `config/indicadores.yaml`. A build falha acima disso. Os mais antigos ficam no repositório, fora da build.
- **Mês real:** o que tem `data/history/snapshots/AAAA-MM/`. A tela diz "posição coletada em dd/mm/aaaa", com a data real de `datas_coleta.json`, em vez de "posição de 31/10/2026", que seria incorreta.
- **Ações reconstituídas:** escriturador vigente no último dia do mês, pelo histórico da CVM. Cada arquivo traz `reconstituido: true`, e a tela mostra "[reconstituída]".
- **BDRs reconstituídos:** volume das partições do COTAHIST, com depositária e tipo do primeiro snapshot. A série começa onde as partições começam.
- **Seção "Negociação" de `/acoes` e "Padrão de negociação" de `/bdrs`:** não aparecem no mês passado. Liquidez, negócios por mês e faixas de ticket não entram no snapshot, e os filtros que dependem deles são ignorados.
- **Janela de BDRs:** 24 meses. As partições começavam em out/2024; em 2026-12-08 o COTAHIST mensal foi carregado desde dez/2021, e todos os meses da retenção (de nov/2023 em diante) passaram a ter a janela completa. As telas continuam dizendo quantos meses mostram, e a comparação 12 × 12 só aparece com 24 meses.

## Limitações
- A reconstituição de ações só tem companhias do cadastro atual com escriturador no FCA. Quem saiu da bolsa não aparece, e as 138 companhias sem histórico na CVM também não. Por isso "+N companhias desde então" mede a diferença entre os dois conjuntos, não o número de novas listagens da época.
- Setor, segmento, nome e tickers de um mês reconstituído são os de hoje.
- Em um mês real, a classe do ticker e `inicio_aproximado` vêm do cadastro atual, porque não estão no CSV guardado.
- BDRs encerrados antes da primeira posição real (set/2026) não têm depositária, tipo de cadastro nem categoria: aparecem como "Não identificado", com o volume correto. Quanto mais antigo o mês, maior a parte deles: 142 BDRs e 8,5% do volume de 24 meses em nov/2023, abaixo de 3% a partir de mar/2025 (medido em 2026-12-08).

## Consequências
O repositório cresce até 600 KB por mês, mais a carga inicial dos 35 meses gerados agora. Os snapshots carregam só o que as telas mostram e não são anunciados como arquivos para baixar. Os Termos da B3 estão no [ADR 0009](0009-termos-de-uso-da-b3.md).

## Revisão de 2026-12-09: liquidez e faixa de ticket nos meses passados (item 3)
Decisão do dono, por quiz:
- **Escopo:** cada companhia do mês ganha `liquidez` (categoria e critério) e cada BDR ganha `perfil` (faixa de ticket, negócios e ticket médio da janela); o arquivo de BDRs traz `ticket_quartis` e `min_negocios_mes`. Voltam, no mês passado, os filtros `?liq=` e `?faixa=`, os gráficos de presença de `/acoes` e o de faixa de `/bdrs`. Volume mensal, ranking e concentração das ações, mapa de calor e distribuição do ticket dos BDRs continuam só na posição de hoje: com as séries, o mês passaria de 1 MB.
- **Metodologia:** as regras de hoje (`docs/metodologia.md`), com as janelas terminando no mês, só com as partições do COTAHIST (desde dez/2021, o que basta para os 24 meses do mês mais antigo da retenção). Vale também para os meses reais, porque o CSV guardado não tem liquidez; a tela diz que as categorias foram calculadas depois. Sem todas as partições da janela, `liquidez` fica nula.
- **Formato e orçamento:** `schema_version` 1.1 nos dois arquivos, com os campos novos opcionais. Os arquivos passaram a ser gravados sem espaços (`pio.write_json_compacto`), e o orçamento subiu para 700 KB por mês. Em 2026-12-09 o maior mês tem 633 KB e os 37 meses somam 21 MB.
