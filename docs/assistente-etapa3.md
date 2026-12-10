# Assistente de perguntas · Etapa 3 (acabamento)

Escrito em 10/12/2026, no branch `feat/assistente`. Executa a Etapa 3 de `PROMPT_ASSISTENTE.md`: contexto da
página, seguimento, desambiguação, ações por resposta, `/design`, e2e, ADR e documentação. Nenhuma decisão da
Etapa 0 mudou.

## 1. O que foi feito

- **Contexto da página** (`lib/assistente/conversa.ts`, `entidades.ts`, `intencoes.ts`): na página de uma
  companhia ou de um BDR, "esta empresa" e "este BDR" são o item aberto. Com "Ver como em" num mês passado
  (`?em=`), uma pergunta sobre a posição sem data própria vale para esse mês, e a resposta avisa ("Posição de
  out/26, o mês aberto em «Ver como em»"). Com data na pergunta, vale a data da pergunta e não há aviso.
- **Desambiguação com contagem:** nas opções de instituição aparece quantas companhias ou BDRs cada uma tem hoje
  ("Banco Bradesco · 67 companhias"), como na maquete. Num mês passado as opções ficam sem número; se a contagem
  não carregar, a escolha continua funcionando.
- **Ações por resposta** (`components/assistente/Origem.tsx`): copiar (a resposta em texto, com a fonte e a data)
  e a estrela da "Minha lista" quando a resposta é sobre uma companhia ou um BDR.
- **Campo de 1 a 3 linhas:** Enter envia e Shift+Enter quebra a linha.
- **Painel empurrando a página entre 1280 e 1580 px** (`app/dashboard.css`): o conteúdo fica 400 px mais estreito
  que a janela, então as grades que dependem da largura da janela passam a seguir a largura que sobra (KPIs em 3
  colunas, cartões em largura cheia) e, até 1423 px, o mapa de calor rola na horizontal, sem as colunas da direita.
- **Catálogo:** seção "Assistente" em `/design` (`components/design/AssistenteDemo.tsx`), com dados de exemplo e
  baixada sob demanda.
- **Documentação:** [ADR 0014](decisoes/0014-assistente-sem-ia-generativa.md) (assistente sem IA generativa e as
  alternativas descartadas), seção "Assistente de perguntas" em `docs/metodologia.md` (o que responde, como
  entende, contexto, origem, acerto medido e limitações), seção em `docs/design-system.md`, parágrafo em `/sobre`
  (`#metodologia-assistente`), o comando das capturas e a armadilha do `scrollIntoView` em `AGENTS.md`.

## 2. Medições

| | medido | meta |
|---|---|---|
| pedaço lazy (painel + motor), medido na rede ao abrir e responder | **39,3 KB gzip** (11,3 + 28,0 KB) | ≤ 40 KB |
| maior rota (`pnpm budget`) | 199,2 KB (`/design/`); detalhes de ação e BDR com 198,1 KB | ≤ 200 KB |

O pedaço lazy cresceu 2,3 KB desde a Etapa 2 (37,0 KB), quase todo no painel (copiar, estrela, origem).
**Risco:** sobram 0,7 KB até o teto do pedaço lazy e 0,8 KB na `/design/`; as rotas de detalhe seguem com 1,9 KB.
A próxima funcionalidade do assistente deve vir com um corte equivalente.

## 3. Verificação (10/12/2026)

- `pnpm test`: 579 testes (eram 552), incluindo os casos novos do conjunto dourado (mês da tela, seguimento,
  contexto da página) e da desambiguação com contagem. `pnpm lint`, `pnpm typecheck`, `pnpm format:check`,
  `pnpm build` e `pnpm budget`: sem erro.
- `tests/e2e/assistente.spec.ts`, 12 testes: aos 8 da Etapa 2 somam-se "esta empresa" na página da companhia com
  copiar e estrela, a posição de um mês passado com "Ver como em", Shift+Enter e o painel a 1024 px (sobre a
  página, não modal). **axe sem violações** no painel.
- Suíte e2e completa: 136 passaram e 1 falhou, os links de ticker do mapa de calor de `/bdrs/` a 390 px
  (`target-size`). Não envolve o assistente: a correção está no `main` (PR #33, 9081fca), que este branch ainda
  não tem. Ao atualizar o branch com o `main`, o teste deve passar.

## 4. Capturas

`docs/capturas/assistente/`, em 1440, 1024 e 390 px, refeitas depois do último ajuste de CSS. Às da Etapa 2
somam-se `contexto` ("quem escritura esta empresa?" na página da VALE) e `mes-passado` (ranking com `?em=2026-10`).
Para refazer: `pnpm build && node scripts/capturas-assistente.mjs depois`.

## 5. Observação

Em "Quantas companhias o Bradesco escritura?", a opção "Bradesco CTVM" aparece com "0 companhias": o dado está
certo (hoje ela não escritura nenhuma; aparece só como escrituradora anterior de 3 companhias, segundo a CVM), mas
a opção ajuda pouco nessa pergunta. Fica como sugestão para a Etapa 4: decidir se as instituições sem companhias
hoje continuam entre as opções, já que a pergunta pode ser sobre o histórico.

## 6. Fica para a Etapa 4

O relatório final em `docs/assistente-relatorio.md` (o que foi feito, medições, perguntas que não entende, riscos
e próximos passos) e a pergunta sobre push e PR.
