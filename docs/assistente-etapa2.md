# Assistente de perguntas · Etapa 2 (painel)

Escrito em 10/12/2026, no branch `feat/assistente`. Executa a Etapa 2 de `PROMPT_ASSISTENTE.md`: botão, painel,
blocos de resposta, estados, celular, acessibilidade e orçamento. A direção visual é a aprovada na Etapa 0
(`docs/assistente-etapa0.md`, seções 5 a 7); nada de paleta, fonte ou layout de tela mudou.

## 1. O que foi feito

- **Botão "Perguntar"** ao lado de "Buscar" (`components/assistente/BotaoAssistente.tsx`), com `Alt P`
  (`aria-keyshortcuts`, `event.code`, só fora de campos de texto) e `aria-expanded`. Clicar de novo fecha.
- **Painel** (`PainelAssistente.tsx`, baixado na primeira abertura): a partir de 1280 px empurra a página
  (`body[data-assistente]` ganha `padding-right: var(--assistente-w)`, e a faixa de mês passado acompanha); de 641 a
  1279 px fica sobre a página, sem véu e sem prender o foco; até 640 px é um sheet de tela cheia, modal, com o foco
  preso. `Esc` fecha e devolve o foco ao botão.
- **Segue aberto ao trocar de página:** o estado "aberto" e a conversa ficam em `sessionStorage`. Nas páginas que
  recarregam por inteiro, o painel reabre sozinho, sem roubar o foco.
- **Blocos** (`Blocos.tsx`, sem lógica de domínio): fato (com o ponto da cor de marca), texto, pares, tabela,
  série (área sob a linha, na cor de destaque, com descrição para leitor de tela), lista, aviso e escolha. Cada
  resposta mostra a fonte e a data, e o link "ver na tela" na mesma aba.
- **Estados:** vazio (sugestões pela rota e o aviso de privacidade), carregando (esqueleto no formato da
  resposta, `role="status"`), resposta, desambiguação, "não entendi" (com "Buscar «termo»", que abre a busca global
  já com o termo), "sem dado" e erro de carga (diz qual dado falhou e oferece "Tentar de novo").
- **Dados no navegador** (`lib/assistente/navegador.ts`): o mesmo cache e a mesma validação de `lib/data.ts`; cada
  consulta baixa só o arquivo de que precisa.
- Um token novo, `--assistente-w: 400px`. Nenhum valor literal de cor, fonte ou espaço no CSS do painel.

## 2. Medições

| | medido | meta |
|---|---|---|
| botão no JS inicial | +0,6 KB gzip por rota (`/` de 191,6 para 192,2 KB) | < 2 KB |
| pedaço lazy (painel + motor), medido na rede ao abrir e responder | 37,0 KB gzip (8,4 + 28,5 KB) | ≤ 40 KB |
| maior rota (`pnpm budget`) | 198,9 KB (`/design/`); detalhes de ação e BDR com 198,1 KB | ≤ 200 KB |

O botão fez a `/design/` passar do limite (200,0 KB): ela já estava em 199,4 KB. A legenda do mapa de calor foi
para um módulo próprio (`components/paineis/LegendaMapa.tsx`), e o catálogo deixou de baixar o mapa inteiro só
para mostrar a legenda (−1,1 KB). **Risco:** as páginas de detalhe têm só 1,9 KB de folga.

## 3. Verificação (10/12/2026)

- `pnpm test`: 552 testes. `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm build` (1.740 páginas) e
  `pnpm budget`: sem erro.
- `tests/e2e/assistente.spec.ts`, 8 testes: abrir pelo botão e por `Alt P`, `Esc` devolve o foco, resposta com
  fonte e data, "ver na tela" com o painel reaberto e a conversa preservada, troca de aba pelo menu, nova conversa,
  desambiguação, "Buscar «termo»", erro de carga e nova tentativa, sheet a 390 px com o foco preso e sem rolagem
  horizontal, e o painel empurrando a página a 1440 px. **axe sem violações** no painel com resposta, com
  desambiguação e a 390 px.
- Suíte e2e completa: 132 passaram e 1 falhou: os links de ticker do mapa de calor de `/bdrs/` a 390 px
  (`target-size`). Não envolve o assistente: a correção já existe no commit 9c47957 (branch
  `fix/alvos-mapa-e-busca`), que ainda não está neste branch.

**Um defeito achado no caminho:** no Chromium do Playwright 1.65, `scrollIntoView` devolve uma Promise; um efeito
do React escrito em uma linha a devolvia como "limpeza" e derrubava o painel ("h is not a function"). Os efeitos
do painel usam chaves; o resto do site não tem esse padrão.

## 4. Capturas

`docs/capturas/assistente/`, em 1440, 1024 e 390 px: `antes-acoes-*` (sem o botão) e, com o painel, `vazio`,
`carregando`, `resposta`, `desambiguacao`, `nao-entendi` e `erro`. Para refazer:
`pnpm build && node scripts/capturas-assistente.mjs depois`.

## 5. Fica para a Etapa 3

Contexto da página (a companhia ou o BDR aberto, o mês de `?em=`), número de itens nas opções de desambiguação
(como na maquete: "Itaú Corretora · 177"), ações por resposta (copiar e a estrela da "Minha lista"), a seção do
painel em `/design` e em `docs/design-system.md`, o ADR 0014, a seção "Assistente" em `docs/metodologia.md` e o
parágrafo em `/sobre`.
