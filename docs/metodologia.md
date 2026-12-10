# Metodologia dos indicadores

Definição, fórmula, parâmetros e limitações de cada indicador da Fase 8. Os parâmetros ficam em [`config/indicadores.yaml`](../config/indicadores.yaml). O texto descreve o dado e não julga a ação nem o BDR. Não é recomendação de investimento.

## Fontes

| dado | fonte | observação |
|---|---|---|
| negociação | B3, COTAHIST (`TPMERC` 010 vista e 020 fracionário) | um registro por pregão, ticker e mercado |
| listagem e segmento | CVM, FCA, arquivo de valores mobiliários | uma referência por ano, a partir de 2018 |

## Liquidez das ações

**Quais registros entram.** Mercado à vista e fracionário de ações e units, identificados pela espécie do papel (`ON`, `PN`, `PNA`, `PNB`, `PNC`, `PND`, `UNT`). Ficam de fora opções, termo, FIIs, ETFs, BDRs, bônus de subscrição, direitos e recibos. O código `CODBDI` não é usado como filtro: ele deixaria de fora ações de empresas em recuperação judicial e incluiria o `IBOV11`.

**Por ticker e por mês:**

| métrica | fórmula |
|---|---|
| `volume` | soma de `VOLTOT` ÷ 100, em R$ |
| `volume_fracionario` | parte do volume com `TPMERC` 020 |
| `negocios` | soma de `TOTNEG` (ver limitação abaixo) |
| `quantidade` | soma de `QUATOT` |
| `ticket_medio` | `volume` ÷ `negocios`; vazio em mês sem negócios |
| `dias_com_negocio` | datas distintas com negócio, no lote padrão ou no fracionário |
| `pregoes_mes` | datas distintas do arquivo do mês, considerando todo o mercado |
| `presenca` | `dias_com_negocio` ÷ `pregoes_mes` |
| `volume_medio_diario` | `volume` ÷ `pregoes_mes` |

**Por companhia e por mês:** soma os tickers da companhia. Os dias com negócio e a presença são os do ticker mais negociado naquele mês.

**Janelas de 3, 6 e 12 meses:** somas no período. A presença da janela é o total de dias com negócio dividido pelo total de pregões, e não a média das presenças mensais.

**Tickers antigos.** Quando uma companhia troca de código, a série continua: o FCA liga o código antigo ao CNPJ da companhia. Códigos que o FCA não resolve podem ser incluídos à mão em `config/overrides/tickers_historicos.csv`, sempre com fonte. O que não se resolve fica em `nao_atribuido` e não entra em nenhuma companhia.

### Limitações

- **Número de negócios.** `TOTNEG` tem 5 dígitos no layout da B3 e parece perder o que passa de 99.999. Em 11/02/2026 a PETR4 aparece com 39 negócios e R$ 2,13 bi. Isso é uma inferência a partir dos dados, sem confirmação da B3. Por isso:
  - os números são publicados como vieram, sem correção;
  - o mês com pregão suspeito leva um aviso de que negócios podem estar subestimados e o ticket médio, superestimado;
  - volume, quantidade e presença não são afetados.
- **Como o pregão suspeito é identificado.** `esperado = QUATOT ÷ tamanho típico do negócio`, em que o tamanho típico é a mediana de `QUATOT ÷ TOTNEG` nos demais pregões do mês. O pregão é suspeito quando `esperado` está mais perto de `TOTNEG + 100.000` do que de `TOTNEG`, desde que `esperado` chegue a 60.000 e o papel tenha mediana de ao menos 10.000 negócios por pregão no mês, com pelo menos 5 pregões. Negócios em bloco também podem acionar o aviso. Só existe para meses fechados.
- **Fracionário na presença.** Um dia só com negócio no fracionário conta como dia com negócio. Em out/2026, isso ocorreu em 8,7% das combinações de ticker e dia.
- **Listagem recente na janela.** Uma companhia listada há 4 meses é medida contra os 6 meses inteiros, e sua presença fica menor do que a do período em que já estava listada.
- **Sem registro significa sem negócio.** O COTAHIST não traz linha para o papel que não negociou.

## Categorias de negociação

Aplicadas à companhia, nesta ordem de precedência:

| categoria | regra | exemplo de critério |
|---|---|---|
| `sem_ticker` | a B3 não informa código de negociação | "A B3 não informa código de negociação." |
| `listagem_recente` | listada há menos de 3 meses | "Listada em 15/09/2026, há menos de 3 meses." |
| `sem_cotacao_no_periodo` | nenhum registro nos últimos 24 meses | "Sem registro no COTAHIST nos últimos 24 meses." |
| `sem_negocios` | tem registro em 24 meses, nenhum nos 3 últimos meses fechados | "Nenhum negócio nos últimos 3 meses fechados; último pregão em 20/08/2025." |
| `presenca_baixa` | presença abaixo de 25% em 6 meses | "Negociou em 21 de 127 pregões nos últimos 6 meses." |
| `presenca_media` | de 25% a 75% | |
| `presenca_alta` | acima de 75% | |

**Data de listagem.** Vem do FCA. Na falta dela, usa a data da lista da B3, marcada como incerta porque o significado desse campo não está documentado. A data 20/07/1977, repetida em 27 tickers, também é marcada como incerta, por parecer um valor padrão.

**Eventos em `/novidades`:** `entrou_sem_negocios`, `saiu_sem_negocios`, `entrou_presenca_baixa` e `saiu_presenca_baixa`. A primeira classificação de uma companhia não gera evento.

## Faixas de ticket médio dos BDRs (estimativa)

> Estimativa baseada no tamanho médio dos negócios; não identifica investidores.

BDRs não têm mercado fracionário: não há nenhum registro em 25 meses ([ADR 0005](decisoes/0005-bdr-sem-fracionario.md)). O indicador usa só o ticket médio e não afirma nada sobre quem negocia.

1. A cada mês, entram no cálculo os BDRs com ao menos 30 negócios.
2. Calculam-se o 1º e o 3º quartis do ticket médio entre eles (`ticket_quartis`).
3. Cada BDR recebe uma faixa:

| faixa | regra |
|---|---|
| `ticket_baixo` | ticket médio até o 1º quartil |
| `intermediario` | acima do 1º e até o 3º quartil |
| `ticket_alto` | acima do 3º quartil |
| `dados_insuficientes` | menos de 30 negócios no mês |

O resumo em `bdrs.json` traz a faixa do último mês fechado e o ticket médio dos últimos 12 meses.

**Limitações.** O ticket médio depende do preço do BDR, e o número de negócios tem a limitação descrita acima, que hoje aparece em 6 BDRs. Uma faixa descreve a posição do BDR em relação aos demais naquele mês, e não uma característica fixa.

## Fatos do dia

> Descrevem o preço e o volume de cada pregão. Não medem compras e vendas: todo negócio tem um comprador e um vendedor ([ADR 0013](decisoes/0013-fatos-do-dia.md)).

**Quais registros entram.** Os mesmos papéis da liquidez das ações e dos BDRs, um registro por ticker e pregão, com o fracionário somado ao ticker-base. Os preços vêm só do lote padrão (`TPMERC` 010). O fracionário (020) entra no volume e nos negócios; BDRs não têm fracionário.

| campo | origem no COTAHIST |
|---|---|
| abertura | `PREABE` |
| máxima | `PREMAX` |
| mínima | `PREMIN` |
| fechamento | `PREULT`, o preço do último negócio do dia |
| volume | soma de `VOLTOT` ÷ 100, lote padrão e fracionário, em R$ |
| negócios | soma de `TOTNEG` (mesma limitação da liquidez) |

Os preços são o campo ÷ 100 ÷ `FATCOT`. O fator quase sempre é 1; em nov/2026, só a RAIZ55 veio com 100.

**Medidas.** O fechamento anterior é o do último pregão em que o papel negociou no lote padrão, que pode ter sido vários dias antes. Nesse caso, a tela mostra a data dele.

| medida | fórmula |
|---|---|
| variação na abertura | abertura ÷ fechamento anterior − 1 |
| variação no pregão | fechamento ÷ abertura − 1 |
| variação no dia | fechamento ÷ fechamento anterior − 1, que é igual a (1 + na abertura) × (1 + no pregão) − 1 |
| fechamento no intervalo | (fechamento − mínima) ÷ (máxima − mínima): 0% na mínima e 100% na máxima |

**Janela.** Os pregões dos últimos 6 meses, contados a partir do último pregão publicado. Por exemplo, com último pregão em 08/12/2026, a janela vai de 09/06/2026 em diante.

### Limitações

- **Preços sem ajuste.** O COTAHIST não ajusta preços por desdobramento, grupamento ou proventos. Quando a variação na abertura chega a 40%, para cima ou para baixo, o pregão recebe o selo "pode refletir desdobramento, grupamento ou outro evento". O selo não diz a causa. Em set–nov/2026 ele aparece em 55 pregões de ações e 27 de BDRs; 40 dos de ações são de 26/10/2026, quando dezenas de ações abriram de 40% a 50% abaixo do fechamento anterior.
- **Dia só no fracionário.** Não há preço do lote padrão: o pregão mostra volume e negócios, sem preços nem variações. Em set–nov/2026 foram 1.981 de 22.608 registros de ações (8,8%).
- **Máxima igual à mínima.** Todos os negócios do dia saíram ao mesmo preço, e o fechamento no intervalo fica vazio. Em set–nov/2026: 5,6% dos registros de ações e 20,5% dos de BDRs.
- **Sem fechamento anterior.** O primeiro pregão de um papel na base não tem variação na abertura nem no dia.
- **BDRs.** O preço acompanha o do papel no exterior e o câmbio, que também se movem enquanto a B3 está fechada. Essas mudanças aparecem na variação na abertura.

## Mapa de calor

- **Intensidade relativa:** volume do mês ÷ maior volume mensal do próprio BDR em 24 meses, em 7 tons. Mês sem negócio tem marca própria, diferente do tom mais claro.
- **Variação contra a média:** volume do mês ÷ média dos 12 meses anteriores, em escala logarítmica de ×0,25 a ×4, com ×1 no centro. Só existe nos 12 meses mais recentes, os que têm 12 meses de referência nos dados publicados.
- **Tendência:** média dos últimos 6 meses ÷ média dos 6 anteriores.

## Listagem e segmento segundo a CVM

- **Regra de versão:** só a maior `Versao` de cada `Data_Referencia`.
- **Linha do tempo de segmento:** começa na referência de 2018 e usa só linhas ativas, em bolsa e com ticker. A data é a da primeira referência em que o segmento aparece e, por isso, sempre traz `data_aproximada: true`: pode estar até um ano atrasada. O primeiro trecho marca o início da série, não a entrada da companhia no segmento.
- **Antes de 2018 não se usa.** De 2010 a 2017 o arquivo não tem ticker, nem os valores "Básico" e "Novo Mercado", e concorda com a B3 em no máximo 2,6% dos casos. Os pares de 2017 para 2018 sugerem rótulos deslocados: é uma hipótese, e nada é corrigido.
- **Divergência entre B3 e CVM.** Vira só um selo informativo. Nenhuma fonte corrige a outra. Segmentos sem equivalente nas duas fontes não são comparados.

## Busca global

Código exato (ticker, emissor, CNPJ, código CVM, ISIN) vem primeiro, depois prefixo de código, início de palavra do nome, trecho do nome e, por último, aproximação por distância de edição (1 erro até 6 letras, 2 a partir de 7), só com 4 caracteres ou mais. Sem acentos nem maiúsculas. Até 8 resultados por grupo. Ver [ADR 0010](decisoes/0010-busca-sem-biblioteca.md).

## Assistente de perguntas

Regras e alternativas no [ADR 0014](decisoes/0014-assistente-sem-ia-generativa.md). Sem modelo de linguagem: a
pergunta vira um pedido a uma de 16 consultas exatas (`web/lib/assistente/consultas/`), que leem os mesmos JSON
das telas.

- **O que responde:** escriturador de uma companhia e o histórico de escrituradores (CVM), depositária e
  negociação de um BDR, liquidez e fatos do dia de um ticker, ficha da companhia (CNPJ, tickers, setor,
  segmento), quantas companhias ou BDRs cada instituição tem (o ranking das telas), listas e contagens com
  filtros (segmento, liquidez, tipo de BDR), trocas recentes, posição de um mês passado, relatório mensal,
  atualização das fontes e definições do glossário (os textos de `/sobre`).
- **Como entende:** palavras de intenção ("escritura", "depositária", "liquidez", "quantas"), nomes, tickers e
  CNPJs do índice da busca, com as mesmas tolerâncias a acento e a erro de digitação, e expressões de tempo
  ("em março de 2025", "no último pregão", "em 12 meses"). Nome com mais de um dono (Bradesco: Banco Bradesco
  e Bradesco CTVM) vira uma escolha; nas opções de instituição, o número de companhias ou BDRs de hoje ajuda a
  escolher.
- **Contexto:** na página de uma companhia ou de um BDR, "esta empresa" e "este BDR" são o item aberto. Com
  "Ver como em" num mês passado, uma pergunta sobre a posição sem data própria vale para esse mês, e a resposta
  avisa. "E a VALE3?" e "e em 12 meses?" repetem a pergunta anterior com o que mudou.
- **Resposta em linguagem natural:** cada consulta escreve uma frase corrida ("PETROBRAS (PETR3 e PETR4) tem as
  ações escrituradas pelo Banco Bradesco, segundo a B3 e a CVM…") montada por modelos de texto fixos com os
  mesmos campos que os detalhes mostram; nenhum número é calculado só para a frase. As frases estão em cada
  arquivo de `web/lib/assistente/consultas/`, e as peças comuns (artigo da instituição, mês por extenso,
  variação) em `web/lib/assistente/frase.ts`. Glossário, "fora do escopo" e "não entendi" já eram texto.
- **Origem:** cada resposta diz a fonte e a data do dado e leva à tela correspondente.
- **Acerto medido:** 50 perguntas escritas depois das regras, sem ajuste prévio: 42 certas (84%) na primeira
  medição e 46 (92%) depois das correções (`docs/assistente-etapa1.md`).

### Limitações

- Nomes antigos e apelidos não são reconhecidos (Magalu, Google, Eletrobras).
- Comparações ("PETR4 ou VALE3?"), "qual empresa tem mais volume" e "esta semana" não estão no catálogo.
- Pergunta sobre dado que o site não publica (cotação em tempo real, dividendos, balanço, câmbio, índices)
  recebe "não há esse dado no linkinstonks".

## Relatório mensal

Frases fixas, sem modelo de linguagem: a mesma entrada produz o mesmo texto (`etl/tests/golden/test_relatorio_golden.py`).

- **Eventos:** os do log com data dentro do mês. A data é a da detecção pelo ETL, não a do fato.
- **Companhias e BDRs:** contagem do cadastro quando o relatório foi gerado.
- **Volume:** soma das partições do COTAHIST do mês (ações e BDRs) e variação contra o mês anterior.
- **Altas e quedas de BDRs:** volume do mês ÷ volume do mês anterior, só com R$ 10 mi ou mais nos dois meses, os 5 maiores (`relatorio_mensal` em `config/indicadores.yaml`).
- **Qualidade:** fontes que falharam, de `data/history/qualidade/AAAA-MM.jsonl`, e pregões sem atualização diária. O registro de falhas começa em nov/2026: um relatório anterior diz que não há registro, em vez de "nenhuma ocorrência".
- **Empréstimo de ativos:** omitido ([ADR 0006](decisoes/0006-emprestimo-de-ativos-nao-seguir.md)).

## Ver um mês passado

Regras e limitações no [ADR 0011](decisoes/0011-snapshots-no-site.md).

- **Real:** o CSV guardado na rotina mensal. A tela mostra a data real da coleta, porque não é a foto do último dia do mês.
- **Reconstituída:** montada depois, sempre marcada. Ações: escriturador vigente no último dia do mês, pelo histórico da CVM, só para companhias do cadastro atual. BDRs: volume do COTAHIST, com depositária e tipo do primeiro snapshot.
- **Comparação:** "+N desde então" é o número de hoje menos o da posição. Em mês reconstituído, compara conjuntos diferentes e não equivale a novas listagens.
- **Liquidez e faixa de ticket no mês:** a categoria de liquidez de cada companhia e a faixa de ticket de cada BDR usam as regras de hoje, com as janelas terminando no mês da posição (presença nos 6 meses fechados até ele, sem negócios nos 3 últimos, listagem recente medida no fim do mês; quartis do próprio mês e ticket médio dos 12 meses até ele). Saem só das partições do COTAHIST, também nos meses reais, e a tela diz que foram calculadas depois.
- **O que não aparece:** volume mensal, ranking e concentração das ações, mapa de calor e distribuição do ticket dos BDRs só existem na posição de hoje. A janela de BDRs tem 24 meses em todos os meses disponíveis (cotações guardadas desde dez/2021). Nos meses mais antigos, BDRs encerrados antes de set/2026 aparecem como "Não identificado", porque a depositária vem da primeira posição real; o volume deles está correto.

## Mudanças de contrato

- [ADR 0008](decisoes/0008-schema-version-major-minor.md): `schema_version` em `MAJOR.MINOR`.
- `acoes_liquidez` substitui as partições de `acoes_volume`, que seguem no repositório sem atualização.
- `acoes_liquidez_resumo.json` substitui `acoes_volume.json` nas telas de lista; `acoes_liquidez.json` traz as séries mensais completas.
