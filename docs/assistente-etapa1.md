# Assistente de perguntas · Etapa 1 (núcleo)

Escrito em 10/12/2026, no branch `feat/assistente` (a partir de `587df26`). Executa a Etapa 1 de
`PROMPT_ASSISTENTE.md`: `web/lib/assistente` completo, sem interface. Dados de `data/public` de 09/12/2026.

## 1. O que foi feito

- **Núcleo** em `web/lib/assistente/` (só funções puras, sem React): entidades, intenções, as 16 consultas do
  catálogo aprovado na Etapa 0, glossário, sugestões, montagem das respostas e a conversa (`sessionStorage`).
- **Dados:** schema zod de `instituicoes.json` em `lib/schemas.ts` (com o teste de equivalência de contrato) e
  `carregarCaminho()` em `lib/data.ts`, para os arquivos por mês (relatórios, pregões, snapshots), com o mesmo cache.
- **Índice próprio** `assistente.json`, gerado no `prebuild` por `scripts/gen-assistente.mjs`: meses de relatório
  e o índice compacto de BDRs. Orçamento que derruba a build: 30 KB gzip.
- **Testes** (`web/tests/unit/assistente-*.test.ts`), todos sobre os arquivos publicados, lidos do disco por
  `tests/assistente-dados.ts`:

| arquivo | o que confere | testes |
|---|---|---|
| `assistente-consultas` | as 16 consultas: valores iguais aos de `data/public`, origem (fonte e data), "ver na tela", só lê os arquivos que declara e nunca `acoes_liquidez.json`, "sem dado" sem inventar, erro de carga | 47 |
| `assistente-dourado` | **210 perguntas isoladas** com a consulta e os parâmetros exatos, 12 seguimentos de conversa e 5 perguntas com contexto de página | 230 |
| `assistente-entidades` | tempo (mês, data, ano, janela), entidades, filtros, correção de digitação, `sessionStorage` | 55 |
| `assistente-glossario` | cada trecho do glossário copiado literalmente da origem (`metodologia.md`, `/sobre` ou texto aprovado); âncoras de `/sobre` | 58 |

## 2. Taxa de acerto

O conjunto dourado foi montado junto com as regras, então os 100% dele medem só que nada regrediu. Para uma taxa
honesta, escrevi um **lote de validação de 50 perguntas novas** depois de ajustar as regras e o rodei sem mexer em
nada:

| | certas | taxa |
|---|---|---|
| lote de validação, 1ª rodada | 42 de 50 | **84%** |
| depois de 4 correções gerais (abaixo) | 46 de 50 | 92% |
| conjunto dourado (210 + 12 + 5) | todas | 100% |

"Certa" inclui desambiguação quando há duas companhias de verdade (SUZANO HOLD e SUZANO S.A.) e "não há META34"
quando o ticker não existe nos dados.

As 4 correções gerais vieram do lote: erro de digitação nas palavras de intenção ("escritorador"), "não têm código
de negociação", "última coleta da CVM" e "me fala da Petrobras" (abre a ficha). O lote entrou no conjunto dourado.

## 3. Erros que a exploração encontrou e as regras corrigidas

Nas primeiras rodadas (cerca de 230 perguntas), os erros mais graves eram respostas **erradas**, não "não entendi":

| pergunta | respondia | agora | regra |
|---|---|---|---|
| quem escritura a Eletrobras | Petrobras | não entendi, com "Buscar «eletrobras»" | nome aproximado exige a mesma primeira letra |
| bom dia | escriturador da Bombril | não entendi | casar pelo começo da palavra exige 4 letras; saudações saem do reconhecimento |
| quantas companhias têm presença alta | escolha entre ALFA HOLDING e GRUPO SALTA | contagem (283) | filtros ("presença alta", "novo mercado"…) não viram nome |
| o que é ticket médio | escolha entre DIMED, ELFAMED… | glossário | o glossário vale mais que um nome só aproximado |
| escriturador CNPJ 33.000.167/0001-01 | posição de "jan/01" | escriturador da Petrobras | CNPJ não é lido como data |
| desde quando o Bradesco escritura a Vale | histórico do Bradesco | histórico da Vale | com duas companhias, o nome que também é instituição cede |
| vale a pena investir em BDR | fora do escopo citando a Valero | fora do escopo, sem ativo | "vale a pena" não é a Vale |
| qual a capital da França | escolha entre 4 BDRs | não entendi | sem palavra de intenção, as palavras precisam formar o nome |
| quantos funcionários tem a Vale | escriturador da Vale | "não há esse dado" | nome achado sem consulta pedida e com palavras de sobra |
| qual o preço do dólar | escolha entre Dollar General e Dollar Tree | fora do escopo | motivo novo `outros_mercados` |

Outras: "BDRs patrocinados do Bradesco" e "companhias do BTG com presença baixa" agora são listas da instituição;
"quem escritura mais companhias" e "top escrituradores" são ranking; "escriturador da Petrobras em 2010" é posição
passada; "código de negociação" é o ticker na ficha; "e o Bradesco?", depois de uma pergunta sobre instituição,
continua na instituição.

Duas correções de texto: o título "Companhias com sem negócios" virou "Companhias sem negócios", e "BDRs do tipo
etf" virou "BDRs do tipo ETF". **Uma correção no glossário:** o trecho "ticket médio acima do 3º quartil" não era
literal; a metodologia diz "acima do 3º quartil" (o teste do glossário achou).

## 4. Perguntas conhecidas que ainda não responde

| pergunta | o que faz | por quê / caminho |
|---|---|---|
| depositária do BDR do Google | não entendi | o nome nos dados é "Alphabet"; apelidos não existem nos dados publicados (sugestão de dataset, como os nomes antigos) |
| escriturador do Magalu · quem escritura a Eletrobras | não entendi | apelido e nome antigo (AXIA ENERGIA); idem |
| houve troca de escriturador esta semana | as trocas recentes, sem o recorte "esta semana" | falta a expressão "semana" no tempo; Etapa 3 |
| compare Petrobras e Vale | não entendi | comparação não está no catálogo |
| qual empresa tem mais volume | não entendi | ranking por volume não está no catálogo (o relatório mensal tem os destaques do mês) |
| o que significa CNPJ · o que é um ticker | "não há essa definição" (respondidas depois da aprovação, item 7) | faltavam textos |
| perguntas com o mês aberto na tela (`?em=AAAA-MM`) | ignora o mês da tela | o contexto `mesEm` chega ao interpretador, mas ainda não é usado; Etapa 3 |

## 5. Medições

| | medido | meta |
|---|---|---|
| `assistente.json` | 10,0 KB gzip (1.154 BDRs, 2 relatórios) | ≤ 30 KB (derruba a build) |
| motor (`lib/assistente` empacotado com rolldown, minificado) | 27,3 KB gzip sem o zod; 32,6 KB com `zod/mini` | estimativa da Etapa 0: 15 a 22 KB |
| maior rota hoje (`pnpm budget`) | 199,4 KB gzip (`/design/`); `/` com 191,6 KB | ≤ 200 KB; folga de só 0,6 KB (corrigido na Etapa 2: a primeira versão deste relatório leu só o fim da lista) |

O motor passou da estimativa. Parte dele (`lib/format`, `lib/acoes`, `lib/pregoes`, `lib/snapshots`, `lib/busca`)
já está nos pedaços das rotas e não deve ser baixada de novo; o número real do pedaço lazy sai na Etapa 2, com o
painel. Se passar de 40 KB, o caminho é carregar as consultas por grupo (as de pregões e de meses passados são as
maiores).

Verificação em 10/12/2026: `pnpm test` (548 testes, 21 arquivos), `pnpm lint`, `pnpm typecheck`,
`pnpm format:check`, `pnpm build` (1.740 páginas) e `pnpm budget`, todos sem erro. Sem e2e nesta etapa (não há
interface).

## 6. Decisões para o dono

1. **Dois verbetes novos para o glossário**, a aprovar (o site usa os termos, mas não os define):
   - **CNPJ:** número de inscrição da companhia no Cadastro Nacional da Pessoa Jurídica, da Receita Federal.
   - **Ticker (código de negociação):** código com que a B3 identifica cada ação, unit ou BDR no pregão, como PETR4
     ou AAPL34. Uma companhia pode ter mais de um.
2. **Seguir para a Etapa 2 (painel)**, com a medição do pedaço lazy antes de qualquer outra coisa.

## 7. Decisões do dono (quiz de 10/12/2026)

- Os 2 verbetes do item 6.1 (CNPJ e ticker): **aprovados**, com o texto acima.
- Etapa 2 (painel): **autorizada**.
