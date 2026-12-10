# Assistente de perguntas · relatório final

Escrito em 10/12/2026, no branch `feat/assistente` (atualizado com o `main` em 066eb5e). Fecha as Etapas 0 a 4 de
`PROMPT_ASSISTENTE.md`. Detalhes de cada etapa: `docs/assistente-etapa0.md` a `docs/assistente-etapa3.md`.

## 1. O que foi feito

- Botão "Perguntar" no cabeçalho (Alt P) e painel lateral: empurra a página a partir de 1280 px, fica sobre ela de
  641 a 1279 px e vira tela cheia até 640 px.
- Sem IA generativa ([ADR 0014](decisoes/0014-assistente-sem-ia-generativa.md)): a pergunta vira uma de 16
  consultas exatas sobre os mesmos JSON das telas. Nada sai do navegador; a conversa some ao fechar a aba.
- Cada resposta traz fonte, data, "ver na tela", copiar e a estrela da "Minha lista".
- Entende contexto (a companhia ou o BDR aberto, o mês de "Ver como em", a pergunta anterior) e pede para escolher
  quando um nome tem mais de um dono, com a contagem de cada opção.
- Documentação: metodologia, design system, `/sobre`, seção em `/design` e ADR 0014.

## 2. Medições

| | medido | meta |
|---|---|---|
| acerto em 50 perguntas novas (Etapa 1) | 84% na primeira medição, 92% após correções | — |
| botão no JS inicial de cada rota | +0,6 KB gzip | < 2 KB |
| pedaço baixado ao abrir o painel | 39,3 KB gzip | ≤ 40 KB |
| maior rota (`pnpm budget`) | 199,3 KB (`/design/`); detalhes com 198,2 KB | ≤ 200 KB |
| testes | 582 unitários e 138 e2e passando, axe sem violações no painel | — |

## 3. Perguntas que não entende

- Nomes antigos e apelidos (Magalu, Google, Eletrobras).
- Comparações ("PETR4 ou VALE3?"), "qual empresa tem mais volume" e "esta semana".
- Dados que o site não publica (cotação em tempo real, dividendos, balanço, câmbio, índices): responde "não há
  esse dado no linkinstonks".

## 4. Riscos

- **Orçamento apertado:** 0,7 KB de folga no pedaço do painel e 0,7 KB na `/design/`. Qualquer acréscimo precisa
  de um corte equivalente.
- **Regras fixas:** cada pergunta nova exige regra ou consulta nova, com casos no conjunto dourado
  (`web/tests/unit/assistente-dourado.test.ts`).
- **Links de detalhe:** as páginas de detalhe são publicadas sem o arquivo de navegação do Next (ADR 0002); os
  links do assistente usam `LinkInterno`, como o resto do site.

## 5. Próximos passos sugeridos

1. Sinônimos e nomes antigos para as companhias mais buscadas (Magalu, Eletrobras), em lista curada.
2. Decidir se instituições sem companhias hoje (ex.: Bradesco CTVM, só escrituradora anterior de 3) continuam nas
   opções de escolha.
3. Comparação entre dois tickers, se o orçamento permitir.
