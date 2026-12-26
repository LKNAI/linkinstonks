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

## 6. Respostas em linguagem natural (PR #35, 10/12/2026)

Depois do lançamento, o dono pediu respostas em linguagem natural, baseadas nos dados publicados. Das duas opções
apresentadas (frases montadas sem IA, ou um modelo de linguagem com função no servidor, que revogaria parte do
ADR 0002), escolheu **frases sem IA**, com a ficha recolhida.

- Cada consulta com dado monta uma frase corrida com os mesmos campos que a ficha mostra; nenhum número é calculado
  só para a frase. Peças comuns em `web/lib/assistente/frase.ts` (artigo da instituição, mês por extenso, listas,
  variação em texto). Glossário, "fora do escopo" e "não entendi" já eram texto.
- No painel: a frase primeiro, avisos e escolhas à vista, o resto em "Ver detalhes" (fechado). O texto copiado
  começa pela frase.
- Medições: 582 unitários e 138 e2e passando; maior rota segue em 199,3 KB (`/design/`), detalhes em 198,2 KB. O
  pedaço do painel não foi medido de novo pela rede, como na seção 2.
- Limite: a frase soa natural, mas o assistente continua entendendo só as perguntas das 16 consultas.
- Teste intermitente: o e2e "celular, 390 px, sheet de tela cheia" falhou uma vez no CI do `main` após o #34 e
  passou em todas as execuções seguintes. Se voltar a falhar, investigar a medida da largura do sheet.

Com isso, o trabalho do assistente está encerrado. Os próximos passos da seção 5 continuam valendo.

## 7. Nomes anteriores e apelidos (26/12/2026)

Item 1 da seção 5. O assistente e a busca global passam a achar a companhia:
- pelos **nomes anteriores do FCA da CVM**, desde 2010 (`nomes_anteriores` em `acoes.json`, `schema_version` 1.2): 217
  nomes de 168 companhias, como Eletrobras (AXIA ENERGIA), Via Varejo (Casas Bahia), Kroton (Cogna) e CCR (Motiva).
  A resposta avisa "X é um nome anterior (FCA da CVM). Hoje: Y", e a busca mostra "antes: X";
- por **apelidos de marca** da curadoria com fonte, `config/overrides/apelidos.csv`, sem aviso.

Regras: no empate, vence o nome de hoje ("pretobras" é a Petrobras, não a Vibra pelo antigo "Petrobras Distribuidora");
palavra comum de nome anterior não identifica a companhia sozinha ("via", de VIA S.A.). Limite: companhias fora do
cadastro atual continuam fora, e o apelido só entra com fonte na página da própria companhia (vários sites de RI
recusam acesso automático, e o bloqueio não é contornado).
