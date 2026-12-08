# ADR 0012: retirada da coleta do Bradesco Custódia

**Status:** aceita em 2026-12-08, por decisão do dono.

## Contexto
O Bradesco Custódia era consultado no `run --weekly` só como **detector de mudança**: a lista de programas de BDR não patrocinado (só nomes, sem ticker) e a tabela de BDRs de ETF avisavam quando um programa entrava ou saía, para revisar `config/overrides/depositarias.csv` (`docs/fontes.md`, seção 6). A atribuição de depositária nunca dependeu dessa coleta.

O último sucesso foi em 2026-11-08. A partir de 2026-11-15, as duas URLs (`/graphql/execute.json/...` e `/content/custodia/pt/bdr-de-etf.model.json`) passaram a responder HTTP 200 com uma página HTML no lugar do JSON (conferido em 2026-12-08): o site saiu da plataforma AEM e os endpoints não documentados deixaram de existir. O site exibia "Bradesco (depositárias): fora do ar na última coleta", e a Issue #18 seguia aberta.

## Decisão
- Retirar a fonte: módulo `sources/bradesco_bdr.py`, etapa `_bradesco` do pipeline, sondagem no `probe`, estado `data/state/bradesco.json`, fixtures e testes.
- O `meta.json` deixa de listar fontes retiradas (`RETIRADAS` em `sources/__init__.py`), e o site deixa de avisar sobre ela (`web/lib/stale.ts`).
- **Nenhum lugar do dashboard menciona mais a fonte** (pedido do dono, 2026-12-08): saiu da página Sobre e do texto do painel de BDRs; o relatório mensal ignora as falhas de fontes retiradas (o de 2026-11 foi refeito); e a fonte da depositária dos 39 registros manuais que diziam "Bradesco Custódia" passou a ser "Curadoria manual" em `config/overrides/depositarias.csv`. A coluna `observacao` continua dizendo de onde vieram (mapa `BRADESCO` do seed, 28/10/2026).
- As posições de meses passados guardadas com o rótulo antigo mostram o novo (`FONTES_DEPOSITARIA_RENOMEADAS`), sem reescrever `data/history/`. O registro de falhas em `data/history/qualidade/` também fica como está.
- Não procurar um endpoint novo agora. Se o dono quiser voltar a monitorar, uma nova sondagem precisa confirmar uma fonte pública e estável antes de escrever código.

## O que não muda
- **Depositárias do Bradesco:** 11 BDRs vêm da API da B3 (`GetDetail`) e 35 da curadoria manual em `config/overrides/depositarias.csv` (33 hoje com fonte "Curadoria manual", 1 com o comunicado da Inter&Co e 1 com o da Nu Holdings, contagem de 2026-12-05). A depositária exibida não muda.
- **Consequência:** ninguém avisa mais quando o Bradesco abre ou encerra um programa. Uma mudança só aparece se a B3 passar a informar a depositária, se o BDR deixar de negociar ou por revisão manual do CSV.
