# ADR 0014: assistente de perguntas sem IA generativa

**Status:** aceita em 2026-12-10, por decisão do dono (`PROMPT_ASSISTENTE.md`, seção 1).

## Contexto
O dono pediu um jeito de perguntar em português sobre os dados do site ("quem escritura PETR4?", "quantas
companhias o BTG escritura?") sem montar filtros. O site é estático, sem servidor, sem segredos e com custo zero
([ADR 0002](0002-site-estatico.md)), e a CSP só permite buscar dados do próprio domínio (`connect-src 'self'`).
Tudo o que o assistente precisa responder já está publicado em `/data`.

## Decisão
- **Intenções e consultas exatas, no navegador.** A pergunta é interpretada por regras fixas: palavras de
  intenção, nomes, tickers e CNPJs do índice da busca ([ADR 0010](0010-busca-sem-biblioteca.md)), expressões de
  tempo e o contexto (página aberta, mês de "Ver como em", pergunta anterior). O resultado é um pedido
  `{ consulta, parâmetros }` de um catálogo de 16 consultas, que leem os mesmos JSON das telas. A mesma pergunta,
  no mesmo contexto, sempre dá a mesma resposta.
- **Cada resposta mostra a fonte e a data** e leva à tela onde o dado aparece. Quando não entende, o assistente
  diz isso e sugere perguntas parecidas e a busca; não chuta.
- **Nada sai do navegador.** A conversa fica em `sessionStorage` e some ao fechar a aba.
- **Custo de download:** o botão acrescenta 0,6 KB gzip ao JS inicial de cada rota; o painel e o motor
  (37 KB gzip) só são baixados na primeira abertura. Um índice gerado na build, `assistente.json` (10 KB gzip),
  evita baixar os 200 KB de `bdrs.json` para perguntar a depositária de um BDR.
- **Porta aberta para tool use.** Cada consulta tem `id`, descrição em pt-BR e parâmetros validados por zod
  (`web/lib/assistente/consultas/`). Se um dia houver um modelo, ele escolhe a consulta e os parâmetros, e a
  resposta continua vindo das mesmas consultas exatas. Nada disso foi implementado.

## Alternativas descartadas
- **Modelo de linguagem atrás de uma função serverless:** exige servidor e uma chave de API guardada como
  segredo, tem custo por pergunta e envia a pergunta para fora do navegador. Fere o ADR 0002 e a CSP.
- **Chave de API do próprio visitante:** pede um segredo a quem visita, manda as perguntas a terceiros, exige
  abrir a CSP e dá respostas que variam e podem trazer números que não estão nos dados.
- **Modelo rodando no navegador (WebGPU):** centenas de MB de download contra um orçamento de 200 KB por rota,
  sem suporte em boa parte dos celulares, e o mesmo risco de inventar números.

## Consequências
- O assistente só entende o que o catálogo prevê. Nomes antigos e apelidos (Magalu, Google), comparações entre
  duas companhias e "esta semana" não são entendidos; a lista atualizada fica em `docs/assistente-etapa1.md` e
  no relatório final.
- Uma pergunta nova exige uma regra ou uma consulta nova, com casos no conjunto dourado
  (`web/tests/unit/assistente-dourado.test.ts`).
- Uma pergunta sobre dado que o site não publica (cotação em tempo real, dividendos, balanço) recebe "não há
  esse dado no linkinstonks", e não uma resposta de outra fonte.
