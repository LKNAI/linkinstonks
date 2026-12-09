# ADR 0013: fatos do dia, sem estimativa de compra e venda

**Status:** aceita em 2026-12-08, por decisão do dono.

## Contexto
O dono pediu o volume de compra e o de venda por papel e por dia. Em bolsa, todo negócio tem um comprador e um vendedor, e os dois volumes são sempre iguais. O que se mede é quem tomou a iniciativa do negócio (o "agressor"), e isso exige dados negócio a negócio:

- o arquivo negócio a negócio da B3 fica em páginas que vedam a coleta automatizada ([ADR 0006](0006-emprestimo-de-ativos-nao-seguir.md)) e não tem campo de agressor;
- dados com o lado agressor são pagos e normalmente proíbem a redistribuição, o que fere o custo zero.

Restou estimar a divisão com o COTAHIST, que já é coletado. Um protótipo, sem publicação, usou os pregões de set–nov/2026 (61 pregões, papéis com 20 negócios ou mais no dia) e dois métodos conhecidos: a classificação do volume em bloco (BVC), que reparte o volume conforme a variação do preço, e a posição do fechamento entre a mínima e a máxima. Resultados:

- os dois métodos apontaram o mesmo lado em 75% dos casos de ações e em 73% dos de BDRs;
- em dias de movimento forte, o BVC vai a extremos impossíveis como descrição do dia (NVDC34 em 23/11/2026: R$ 1.159,8 mi "de compra" contra R$ 0,1 mi "de venda");
- o BVC é uma transformação da variação do preço e não acrescenta informação ao preço e ao volume, que já são publicados.

## Decisão
- **Nenhuma estimativa de compra e venda**, nem em R$ nem como índice. Publicar só fatos do COTAHIST, por papel e por pregão: abertura, máxima, mínima, fechamento, volume e negócios, e as medidas derivadas deles. As definições ficam em [`docs/metodologia.md`](../metodologia.md), seção "Fatos do dia".
- **Janela:** os pregões dos últimos 6 meses, contados a partir do último pregão publicado (cerca de 125 pregões), para ações e BDRs.
- **Onde:** seção "Pregões" na página de cada BDR e na de cada companhia, com um seletor quando a companhia tem mais de um ticker. Não há página nova.
- **Preços sem ajuste:** o COTAHIST não ajusta preços por desdobramento, grupamento ou proventos. Uma variação na abertura de 40% ou mais, para cima ou para baixo, é publicada como veio, com um selo que não afirma a causa: "pode refletir desdobramento, grupamento ou outro evento; os preços não são ajustados". Em 26/10/2026, 40 ações abriram de 40% a 50% abaixo do fechamento anterior sem que o preço ficasse nesse patamar (B3SA3 abriu a R$ 11,83, −50%, e fechou a R$ 15,07). Por isso o selo não chama esses dias de desdobramento.
- **Parâmetros** em `config/indicadores.yaml` (`pregoes`): janela, limite do selo e o primeiro mês guardado.
- **Armazenamento:** partições mensais em `data/history/pregoes_acoes/` e `data/history/pregoes_bdrs/`, gravadas pelo mesmo parser do COTAHIST: o arquivo diário acrescenta o pregão, e o mensal substitui a partição do mês fechado. A carga inicial (`painel-etl backfill pregoes`) começa em mai/2026, um mês antes da primeira janela, com os arquivos mensais já baixados, para que o primeiro pregão tenha fechamento anterior. Meses anteriores não são guardados.
- **Publicação:** um arquivo por mês que a janela toca, em `data/public/pregoes/{acoes,bdrs}/AAAA-MM.json`, com o fechamento anterior de cada papel, e um `indice.json` com o início da janela e o limite do selo. Um mês fechado não muda mais: o commit diário mexe só no mês corrente e no índice, em vez de regravar a janela inteira. Cada papel ocupa uma linha, e um pregão novo muda só a linha dele. Só entram papéis com página no site (`acoes.json` e `bdrs.json`).
- **Tamanho:** cerca de 1 MB por mês publicado (380 KB de ações e 610 KB de BDRs, média de set–nov/2026). A janela de 6 meses toca 7 arquivos mensais e ocupa 6,3 MB, e `data/public` vai de 4,2 MB para 10,5 MB, dentro do orçamento de 20 MB. O histórico cresce cerca de 940 KB por mês.

## Fora do escopo
- **Saldo agressor real:** exige dados negócio a negócio com o lado marcado. Só seria possível com autorização da B3 ([ADR 0009](0009-termos-de-uso-da-b3.md)) ou com fonte paga.

## Consequências
- O site não diz quanto foi comprado ou vendido. A variação no pregão e a posição do fechamento descrevem o preço, não quem negociou, e a tela diz isso.
- A rotina diária grava mais uma partição por categoria. Uma execução sem pregão novo continua sem commit.
