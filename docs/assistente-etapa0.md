# Assistente de perguntas · Etapa 0 (descoberta e proposta)

Escrito em 09/12/2026, com o `main` em `276610a`. Sem código de produção. Executa a Etapa 0 de `PROMPT_ASSISTENTE.md`.
Os números de dados foram medidos em `data/public` nesta data.

## 1. O que a leitura mostrou (e muda a proposta)

1. **Páginas de detalhe recarregam a página inteira.** `scripts/podar-export.mjs` apaga o `index.txt` de
   `/acoes/<cvm>/` e `/bdrs/<ticker>/`, e `LinkInterno` usa `<a>` comum para elas. O React é desmontado nessas
   trocas. Para o painel "seguir aberto ao trocar de aba", a conversa **e** o estado "aberto" ficam em
   `sessionStorage`. Depois do recarregamento, o botão remonta o painel sozinho. Isso baixa o pedaço lazy logo na
   carga da página, mas só quando o painel já estava aberto.
2. **`bdrs.json` tem 194 KB em gzip.** Responder "qual a depositária do AAPL34?" com ele custaria 194 KB. Um
   índice gerado na build com ticker, depositária, fonte e tipo, tirado do próprio `bdrs.json`, tem **4 KB em
   gzip** (medido). Ver o item 5.
3. **O site não sabe listar os relatórios no navegador:** não há índice de `relatorios/`. A build já lê a pasta
   (`todosRelatorios()`). O índice próprio do assistente traria a lista de meses.
4. **`instituicoes.json` não tem zod**, só JSON Schema (`schemas/instituicoes.schema.json`). O assistente precisa
   dele para os papéis e os aliases. Entra em `lib/schemas.ts`, com o teste de equivalência de contrato.
5. **Ambiguidades reais nos dados:** "Itaú" é Itaú Corretora (177 companhias com ticker, 231 no cadastro) ou Itaú
   Unibanco (8 com ticker, 25 no cadastro, e 15 BDRs). "Bradesco" é Banco Bradesco ou Bradesco CTVM. As duas viram desambiguação com botões.
6. **Nomes antigos não são reconhecidos.** "Eletrobras" hoje se chama AXIA ENERGIA (CVM 2437), e nada nos dados
   publicados liga os dois nomes. A pergunta cai em "não entendi", com o atalho para a busca. Isso fica registrado
   como sugestão de dataset (nomes anteriores, que o FCA e o CAD da CVM têm).
7. **`/acoes` conta só companhias com ticker por padrão** (`onlyT`: 343 de 567). As contagens do assistente seguem a
   tela e dizem isso ("178 no Novo Mercado, contando as 343 companhias com código de negociação; são 567 no cadastro"), para que o número
   bata com o "ver na tela".
8. **`/instituicoes` e `/novidades` não guardam estado na URL.** O "ver na tela" dessas rotas leva à página sem
   filtro. `/acoes`, `/acoes/liquidez`, `/bdrs` e `/bdrs/mapa` aceitam filtros (`bank`, `mkt`, `cls`, `sec`,
   `hist`, `yr`, `inE`, `outE`, `liq`; `dep`, `type`, `cat`, `faixa`; `em` para mês passado).
9. **Orçamento de JS:** a última medição registrada (30/10/2026) era de até 197,3 KB por rota, com limite de 200 KB.
   A folga para o botão é pequena e precisa ser medida de novo na Etapa 2, antes de qualquer outra coisa.
10. **Ponto de quebra de 1180 px no CSS** (`dashboard.css`): abaixo dele a grade 8+4 vira uma coluna. As media
    queries olham a janela, não a área do conteúdo. Ao empurrar o conteúdo, a grade larga é espremida. Isso pesa
    na decisão do item 7.

## 2. Catálogo final de consultas (16)

Cada consulta: `id`, descrição em pt-BR, parâmetros em zod e `executar()`. Fonte e data vêm de `meta.json`
(`fontes.*.ultimo_sucesso`, `ultimo_pregao`) ou do próprio arquivo. Nomes das fontes de `NOME_FONTE`.

| # | id | exemplos | arquivo(s) e campos | ver na tela |
|---|---|---|---|---|
| 1 | `escriturador_companhia` | "Quem escritura PETR4?" · "escriturador da Vale" · "quem é o escriturador da 2W?" | `acoes.json`: `escriturador_b3.on/pn`, `escriturador_cvm.atual/inicio/inicio_aproximado/anterior/anterior_inicio/anterior_fim`, `divergente_b3_cvm` · fontes `b3_listed`, `cvm_fca` | `/acoes/<cvm>/` |
| 2 | `depositaria_bdr` | "Qual a depositária do AAPL34?" · "quem emite o BDR da Apple?" · "depositária de NVDC34" | índice do assistente (de `bdrs.json`: `depositaria`, `fonte_depositaria`, `tipo`) · fonte `b3_bdr_api` ou `b3_finservices`, conforme `fonte_depositaria`; "Curadoria manual" vira nota | `/bdrs/<ticker>/` |
| 3 | `historico_escrituradores` | "A Petrobras já trocou de escriturador?" · "escrituradores anteriores da Taurus" · "desde quando o Bradesco escritura a Vale?" | `acoes_historico_escrituradores.json` (7 KB): `instituicao`, `inicio`, `inicio_aproximado`, `fim`, `primeiro_ano`, `ultimo_ano` · fonte `cvm_fca` | `/acoes/<cvm>/` |
| 4 | `ranking_instituicoes` | "Quantas companhias o Bradesco escritura?" · "ranking de escrituradores" · "maiores depositárias de BDR" | `acoes.json` (escriturador B3, mesma regra do gráfico de `/acoes`) ou índice de BDRs | `/acoes/?bank=…`, `/bdrs/?dep=…`, `/instituicoes/` |
| 5 | `lista_instituicao` | "Quais companhias do Novo Mercado o Itaú escritura?" · "BDRs patrocinados do Bradesco" · "companhias do BTG com presença baixa" | `acoes.json` (`segmento`, `setor`, `liquidez.categoria`) ou índice de BDRs; até 10 linhas | `/acoes/?bank=…&mkt=NM`, `/bdrs/?dep=…&type=…` |
| 6 | `trocas_recentes` | "Quais trocas de escriturador houve em dezembro?" · "o BTG ganhou alguma companhia?" · "trocas de depositária" | `eventos.json` (`tipo`, `data`, `de`, `para`, `fonte`); fora da janela dele, `acoes_historico_escrituradores.json` por ano | `/novidades/`; por ano, `/acoes/?yr=AAAA` |
| 7 | `liquidez_companhia` | "A Taurus é negociada todo dia?" · "ticket médio de VALE3 em 12 meses" · "presença da 2W em 3 meses" | `acoes.json` (`liquidez.categoria`, `criterio_texto`) + `acoes_liquidez_resumo.json` (`agregados.3m/6m/12m`, `meses_negocios_suspeitos`, `ultimo_pregao`); nunca `acoes_liquidez.json` | `/acoes/<cvm>/` ou `/acoes/liquidez/?liq=…` |
| 8 | `negociacao_bdr` | "Volume do AAPL34 nos últimos 24 meses" · "faixa de ticket do A1AP34" · "último preço do AAPL34" | `bdrs.json` (`volume_24m`, `volume_mensal`, `negocios_24m`, `perfil`, `ultimo_preco`, `ultimo_pregao`, `meses_negocios_suspeitos`); sparkline | `/bdrs/<ticker>/` |
| 9 | `fatos_do_dia` | "Como foi o último pregão de PETR4?" · "maior volume de VALE3 no mês" · "AAPL34 em 05/12" | `pregoes/{acoes,bdrs}/indice.json` + `AAAA-MM.json` do mês pedido; medidas por `fatosDoDia()` de `lib/pregoes.ts`; selo de salto | `/acoes/<cvm>/#pregoes`, `/bdrs/<ticker>/#pregoes` |
| 10 | `relatorio_mensal` | "Resumo de novembro" · "volume de ações em out/26" · "relatório de outubro" | `relatorios/AAAA-MM.json` (`resumo`, `secoes`); meses do índice do assistente | `/relatorios/AAAA-MM/` |
| 11 | `posicao_mes_passado` | "Quem escriturava a Petrobras em março de 2025?" · "quantas companhias o BTG escriturava em jan/25?" · "depositárias em nov/2023" | por companhia, o histórico (7 KB); agregados, `/data/snapshots/AAAA-MM/*.json` por `lib/snapshots.ts`, com "[reconstituída]" ou "posição coletada em" | `/acoes/?em=AAAA-MM&bank=…`, `/bdrs/?em=…` |
| 12 | `contagens` | "Quantas companhias há no Nível 2?" · "quantos BDRs não patrocinados?" · "quantas companhias têm divergência B3 × CVM?" | `acoes.json` (`segmento`, `setor`, `liquidez`, `divergente_b3_cvm`, `tickers`) ou índice de BDRs (`tipo`) | `/acoes/?mkt=N2`, `/bdrs/?type=…` |
| 13 | `atualizacao_fontes` | "Os dados são de quando?" · "a CVM está atualizada?" · "qual o último pregão?" | `meta.json` (`datasets.*.atualizado_em`, `fontes.*`); atraso por `fontesDesatualizadas()` de `lib/stale.ts` | `/status/` |
| 14 | `glossario` | "O que é escriturador?" · "o que significa presença alta?" · "o que é ticket médio?" | índice do assistente (textos do item 3) | `/sobre/#metodologia-…` |
| 15 | `ficha_companhia` (nova) | "Qual o CNPJ da Vale?" · "segmento da Petrobras" · "desde quando a Taurus é listada?" | `acoes.json` (`cnpj`, `codigo_cvm`, `razao_social`, `tickers`, `setor`, `segmento`, `situacao_cvm`, `listagem.desde/desde_incerto/fonte_desde`) | `/acoes/<cvm>/` |
| 16 | `fora_do_escopo` (nova) | "Devo comprar PETR4?" · "dividendos da Vale" · "cotação agora" | nenhum arquivo: resposta fixa | caminho mais próximo (fatos do dia, `/sobre`) |

Por que as duas novas: a 15 responde perguntas comuns que o `acoes.json` já sustenta; a 16 reconhece pedidos de
recomendação, cotação em tempo real, dividendos e balanço, e responde "não há esse dado no linkinstonks" em vez
de "não entendi". Os pedidos da 16 vão para o relatório como sugestões de dataset, quando couber.

**Exemplos com os dados de hoje:**

- *Quem escritura PETR4?* → **Banco Bradesco** (B3 e CVM concordam), desde 30/08/2018. Anterior: Banco do Brasil,
  de 03/09/2004 a 29/08/2018. Fonte: B3 · Empresas listadas e CVM · Formulário Cadastral · dados de 09/12/2026.
- *Depositária do AAPL34?* → **Banco B3**. Apple Inc., BDR não patrocinado; fonte: Banco B3 (finservices).
- *A Taurus é negociada todo dia?* → **Presença alta**: negociou em 126 de 126 pregões nos últimos 6 meses
  (`criterio_texto`), 247 de 247 em 12 meses.
- *Companhias do Novo Mercado escrituradas pelo Itaú?* → pergunta qual: Itaú Corretora (90) ou Itaú Unibanco (1).

**Seguimento e contexto:** a conversa guarda a última entidade e a última consulta. "E o anterior?" depois da 1
vira a 3. "E a VALE3?" repete a consulta com outra entidade. Em `/acoes/<cvm>/` e `/bdrs/<ticker>/`, "esta
empresa" e "este BDR" são o item aberto. Em `?em=AAAA-MM`, o mês aberto entra como contexto da 11.

**Quando não entende:** diz isso, mostra de 3 a 4 perguntas parecidas (pela entidade reconhecida ou pelas
palavras de intenção) e "Buscar «termo»", que abre a busca global com o termo.

## 3. Glossário

**Já existem (reaproveitados, com link para a seção de `/sobre`):**

| termo | origem |
|---|---|
| presença, pregões do mês, volume, negócios, ticket médio | `metodologia.md` "Liquidez das ações"; `/sobre#metodologia-liquidez` |
| as 7 categorias de negociação (presença alta etc.) | `metodologia.md` "Categorias"; `ROTULO_LIQUIDEZ`; `/sobre#metodologia-categorias` |
| limite do número de negócios (`TOTNEG`) | `/sobre#metodologia-negocios` |
| faixas de ticket médio dos BDRs | `metodologia.md`; `FAIXA_NOME`; `/sobre#metodologia-ticket` |
| fatos do dia: variação na abertura, no pregão, no dia, fechamento no intervalo, selo de preço sem ajuste | `metodologia.md` "Fatos do dia"; `/sobre#metodologia-pregoes` |
| mapa de calor: intensidade relativa, variação contra a média, tendência | `/sobre#metodologia-mapa` |
| escriturador atual segundo B3 e segundo CVM, selo "CVM indica…" (divergência) | `/sobre`, "Metodologia" |
| depositária (ordem das fontes) | `/sobre`, "Metodologia" |
| segmento segundo a CVM e linha do tempo | `/sobre#metodologia-listagem` |
| mês real e reconstituído | `/sobre#metodologia-passado`; ADR 0011 |
| relatório mensal | `/sobre#metodologia-relatorio` |
| nomes de segmentos e tipos de BDR | `SEGMENTO_NOME`, `TIPO_GRUPO_NOME` (só nomes, sem definição) |

**Faltam (o site diz como mede, mas não o que é).** Textos propostos, a aprovar:

- **Escriturador:** instituição autorizada pela CVM que a companhia contrata para manter o registro das suas
  ações escriturais, em nome de cada titular.
- **Depositária de BDR:** instituição que emite o BDR no Brasil. Os valores mobiliários que ele representa ficam
  guardados com um custodiante no exterior.
- **BDR:** certificado negociado na B3 que representa valores mobiliários emitidos no exterior.
- **Patrocinado e não patrocinado:** no patrocinado (níveis I, II e III), a emissora estrangeira institui o
  programa com a depositária. No não patrocinado, a depositária o institui sem a participação da emissora. O BDR de
  ETF representa cotas de um fundo de índice negociado no exterior.
- **Segmento de listagem:** conjunto de regras de governança que a companhia adota ao aderir a ele (Novo Mercado,
  Nível 2, Nível 1, Bovespa Mais, Tradicional).
- **Código CVM:** número de registro da companhia na CVM, usado nos arquivos da CVM e no endereço da página dela
  no linkinstonks.

## 4. Arquitetura (confirma a do prompt, com três ajustes)

```
web/lib/assistente/
  entidades.ts   companhia, ticker, BDR, instituição (lib/busca.ts: normalizar, distancia, search-index.json),
                 mês ("novembro", "nov/26", "2026-11", "mês passado") e janela ("3 meses", "12m")
  intencoes.ts   regras por palavras-chave com peso; entidades + palavras → { consulta, params } | escolha | não entendi
  consultas/     uma por arquivo (16), cada uma com id, descrição, params (zod/mini), arquivos e executar()
  resposta.ts    blocos: texto, fato principal, pares, mini-tabela, série, links, origem, incerteza, escolha
  sugestoes.ts   estado vazio por rota e sugestões depois de cada resposta
  conversa.ts    estado, contexto de seguimento, sessionStorage (conversa + "aberto")
web/components/assistente/  BotaoAssistente.tsx (inicial) · PainelAssistente.tsx (lazy) · Blocos.tsx
web/scripts/gen-assistente.mjs  (prebuild, depois do gen-busca)
```

Ajustes:

1. **Índice próprio gerado na build**, `public/data/assistente.json`, com orçamento que derruba a build (30 KB
   gzip): os meses de relatório, o índice compacto de BDRs (ticker, depositária, fonte, tipo; 4 KB) e o glossário.
   Os textos do glossário ficam num arquivo de fonte do próprio `web/`, versionado, e não são extraídos do Markdown
   por expressão regular.
2. **Carregador genérico em `lib/data.ts`:** hoje `carregar()` só aceita os 5 arquivos de `SCHEMAS`. Entram o
   histórico de escrituradores e `instituicoes.json`, e um `carregarCaminho(caminho, schema)` para os arquivos por
   mês (relatórios e pregões), com o mesmo cache. Os schemas continuam fora do JS inicial.
3. **`lib/assistente` não importa React:** só funções puras, com os fixtures de `tests/dados.ts`.

Sem dependência nova.

## 5. Maquetes

### 1440 px: painel empurra o conteúdo

```
┌──────────────────────────────────────────────────────────────────────────────┬───────────────────────────┐
│ linkinstonks  Capa Ações BDRs Instituições …   [☆ 3] [⌕ Buscar Ctrl K] [💬 Perguntar Alt P] │ Assistente        ↺  ✕ │
├──────────────────────────────────────────────────────────────────────────────┤ Responde com os dados    │
│ Ações                                                                        │ publicados aqui          │
│ ┌ filtros ───────────────────────────────────────────────┐                   ├───────────────────────────┤
│ │ Escriturador ▾  Segmento ▾  Classe ▾  …                 │                   │      ┌───────────────────┐│
│ └─────────────────────────────────────────────────────────┘                   │      │ Quem escritura    ││
│ ┌ grade 8 + 4 (conteúdo com 1040 px) ───────┐ ┌────────────┐                  │      │ PETR4?            ││
│ │                                           │ │            │                  │      └───────────────────┘│
│ │  tabela / gráficos                        │ │  régua     │                  │ ▌PETROBRAS · PETR4        │
│ │                                           │ │            │                  │ ▌Banco Bradesco      (xl) │
│ └───────────────────────────────────────────┘ └────────────┘                  │ ▌B3 e CVM concordam       │
│                                                                              │ ▌Desde      30/08/2018    │
│                                                                              │ ▌Anterior   Banco do Brasil│
│                                                                              │ ▌           2004 a 2018   │
│                                                                              │ ▌Fonte: B3 · CVM · dados  │
│                                                                              │ ▌de 09/12/2026            │
│                                                                              │ ▌Ver em Ações  ⧉ copiar ☆ │
│                                                                              │ [E o anterior?] [Liquidez]│
│                                                                              ├───────────────────────────┤
│                                                                              │ ┌ Pergunte sobre os dados┐│
│                                                                              │ └─────────────── [Enviar]┘│
└──────────────────────────────────────────────────────────────────────────────┴───────────────────────────┘
                                                     painel: --assistente-w (400 px), --radius-lg só à esquerda
```

### 1024 px: painel sobreposto, não modal (recomendado)

```
┌────────────────────────────────────────────────────────────┐
│ linkinstonks  Capa Ações …        [⌕ Buscar] [💬 Perguntar] │
├──────────────────────────────┬─────────────────────────────┤
│ Ações                        │ Assistente            ↺  ✕  │
│ filtros …                    │ Responde com os dados …     │
│ tabela / gráficos            ├─────────────────────────────┤
│ (a página continua           │ Pergunte sobre os dados     │
│  rolando e clicável;         │ [Quem escritura PETR4?]     │
│  sem véu)                    │ [Ranking de escrituradores] │
│                              │ [Trocas de dezembro]        │
│                              │ [Os dados são de quando?]   │
│                              │ Responde só com dados       │
│                              │ públicos da B3 e da CVM…    │
│                              ├─────────────────────────────┤
│                              │ [ campo            ][Enviar]│
└──────────────────────────────┴─────────────────────────────┘
               --shadow-modal na borda esquerda; Esc fecha; o foco não fica preso
```

### 390 px: sheet em tela cheia, modal

```
┌──────────────────────────────┐
│ Assistente            ↺   ✕  │
│ Responde com os dados …      │
├──────────────────────────────┤
│        ┌───────────────────┐ │
│        │ Itaú escritura    │ │
│        │ quantas do NM?    │ │
│        └───────────────────┘ │
│ ▌Qual Itaú?                  │
│ ▌[Itaú Corretora  ·  177]    │
│ ▌[Itaú Unibanco   ·    8]    │
│                              │
├──────────────────────────────┤
│ [ campo        ] [Enviar]    │
└──────────────────────────────┘
  --scrim atrás; foco preso; ao fechar, o foco volta ao botão
```

A resposta é um lançamento: fio de destaque à esquerda (o da opção ativa da busca), fato principal em `--fs-xl`,
pares e mini-tabela no estilo das tabelas do site, Plex Mono em ticker e CNPJ, cor de marca com `textoSobre()`.
A pergunta fica num chip neutro à direita. As capturas reais (antes e depois, 1440, 1024 e 390 px) saem na
Etapa 2, com o painel construído.

## 6. Atalho de teclado

**Proposta: Alt+P** (Option+P no Mac), com `aria-keyshortcuts="Alt+P"` e `<kbd>Alt P</kbd>` no botão.

- Ctrl/Cmd+K e `/` são da busca. Alt+A já é da estrela da busca, então "Alt + letra" vira a família dos atalhos
  do site.
- Alt+P não tem uso no Chrome, Edge e Firefox no Windows. Os menus do Firefox usam Alt+F/E/V/S/B/T/H, e o Chrome
  usa Alt+F, Alt+D e Alt+E. NVDA e JAWS usam Insert ou Caps Lock como modificador.
- No Mac, Option+P digita "π". O atalho compara `event.code === "KeyP"` e só age fora de campos de texto.
- Descartados: tecla única como "?" ou "p" (colide com a navegação rápida dos leitores de tela, no modo de
  navegação, e com a WCAG 2.1.4), Ctrl+Shift+K (console do Firefox) e Ctrl+J (downloads).

## 7. Empurrar ou sobrepor

| largura | proposta | por quê |
|---|---|---|
| ≥ 1280 px | **empurra** (o `main` ganha `margin-right: var(--assistente-w)`) | decisão do dono: não cobre a página. A 1440 px o conteúdo fica com 1040 px |
| 641–1279 px | **sobrepõe, não modal, sem véu** (recomendado) | a 1024 px, empurrar deixaria 624 px com o CSS de 1024 px: as media queries olham a janela, e filtros e tabelas transbordariam. Corrigir isso exigiria container queries em todos os painéis |
| ≤ 640 px | sheet em tela cheia, modal, com `--scrim` | decisão do dono |

O risco que fica: entre 1280 e 1439 px, a grade 8+4 é calculada para a janela e cabe em 880 a 1039 px. A Etapa 2
mede isso com capturas. Se quebrar, o limiar sobe para 1440 px.

## 8. Estimativa de tamanho

| parte | estimativa | meta |
|---|---|---|
| botão no JS inicial (todas as rotas) | ≈ 1 KB gzip (o `BotaoBusca`, parecido, tem 64 linhas) | < 2 KB |
| painel + blocos (lazy) | ≈ 8 a 10 KB gzip | |
| motor: entidades, intenções, 16 consultas, sugestões, conversa (lazy) | ≈ 15 a 22 KB gzip | |
| **pedaço lazy total** | **≈ 25 a 32 KB gzip** (os schemas zod já são um pedaço lazy, compartilhado) | ≤ 40 KB |
| dados na 1ª pergunta | `search-index.json` 37 KB + `assistente.json` ≈ 6 a 10 KB | |
| dados por consulta | `meta` 0,3 · `eventos` 1 · histórico 7 · `acoes` 46 · resumo de liquidez 73 · `bdrs` 199 (só a 8) · relatório 1 · pregões 37 a 183 por mês · snapshot por mês | nunca `acoes_liquidez.json` (547 KB) |

A folga do orçamento de 200 KB será medida antes de começar a Etapa 2.

## 9. Fora do alcance com os dados de hoje (sugestões de dataset)

- Nomes anteriores de companhias ("Eletrobras" → AXIA ENERGIA).
- Proventos, cotação em tempo real e dados financeiros (fora do projeto).
- Depositária de BDR em meses antigos: nos meses reconstituídos, ela vem do primeiro snapshot (ADR 0011), e o
  assistente diz isso em vez de afirmar a depositária da época.

## 10. Decisões do dono (quiz de 09/12/2026)

- Catálogo de 16 consultas, atalho Alt+P e índice próprio `assistente.json` na build: **aprovados**.
- Telas de 641 a 1279 px: o painel **sobrepõe, não modal, sem véu**; a partir de 1280 px, empurra; até 640 px, sheet.
- "Ver na tela": **mesma aba**, para o painel acompanhar. Exceção documentada à regra de nova aba do design system.
- Os 6 textos de glossário da seção 3: **aprovados** (entram também num parágrafo de `/sobre`, na Etapa 3).
