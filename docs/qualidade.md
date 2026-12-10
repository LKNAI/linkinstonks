# Qualidade do site (Fase 7)

Metas do prompt (seção 11.4): JS inicial ≤ 200 KB gzip por rota, Lighthouse ≥ 90 nas quatro categorias em mobile, WCAG 2.2 AA. Medido em 2026-10-29 sobre o build estático servido com os cabeçalhos e a compressão da Vercel (`web/scripts/serve.mjs`).

## Resultado
| meta | resultado | status |
|---|---|---|
| JS inicial ≤ 200 KB gzip por rota | maior rota 190 KB (era 239 KB) | atingida; vigiada no CI (`pnpm budget`) |
| WCAG 2.2 AA (axe-core, regras A e AA até 2.2) | 0 violações em 10 rotas e 3 estados interativos | atingida; vigiada no CI (`tests/e2e/acessibilidade.spec.ts`) |
| Lighthouse, Acessibilidade ≥ 90 | 94 a 98 | atingida |
| Lighthouse, Melhores Práticas ≥ 90 | 100 | atingida |
| Lighthouse, SEO ≥ 90 | 100 | atingida |
| Lighthouse, Desempenho ≥ 90 | **97 a 100** no PageSpeed Insights (celular); 58 a 76 na máquina local | **atingida** (medição oficial abaixo) |

Lighthouse 13.5.0, mobile (4× de CPU e rede 4G simulados), nesta máquina de desenvolvimento (benchmarkIndex 709 a 892, abaixo da referência do Lighthouse):

| rota | Desempenho | Acessib. | LCP simulado | TBT | CLS |
|---|---|---|---|---|---|
| `/` | 58 | 98 | 4,7 s | 1,25 s | 0 |
| `/acoes/` | 68 | 95 | 3,6 s | 0,93 s | 0 |
| `/acoes/tabela/` (removida; unida a `/acoes/`) | 74 | 98 | 3,6 s | 0,60 s | 0 |
| `/bdrs/` | 60 | 95 | 4,4 s | 1,15 s | 0 |
| `/bdrs/{ticker}` | 74 | 94 | 3,5 s | 0,71 s | 0 |
| `/acoes/{codigo}` | 76 | 98 | 3,5 s | 0,62 s | 0 |
| `/status/` | 65 | 98 | 4,4 s | 0,70 s | 0 |
| `/sobre/` (sem dados) | 71 | 98 | 3,6 s | 0,66 s | 0 |

### Medição oficial no PageSpeed Insights (hardware de referência)
Em 2026-10-29, pagespeed.web.dev (Lighthouse 13.6.0, Moto G Power emulado, 4G lento) na **home**: **Desempenho 100**, Acessibilidade 98, Práticas recomendadas 100, SEO 100 (LCP 0,9 s, TBT 30 ms, CLS 0). No computador: 100, 98, 100, 100. O TBT de 30 ms contra 700 a 1.800 ms nas medições locais mostra que a máquina de desenvolvimento distorcia o Desempenho para bem pior. A única observação de acessibilidade era a falta do landmark `<main>`, corrigida (um `<main>` por página, verificado em `tests/e2e/acessibilidade.spec.ts`). Os painéis foram medidos depois, também no PageSpeed Insights (2026-10-29), e fecharam acima de 90:

| rota | dispositivo | Desempenho | Acessib. | Práticas | SEO | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|---|
| `/` | celular | 100 | 98 | 100 | 100 | 0,9 s | 30 ms | 0 |
| `/` | computador | 100 | 98 | 100 | 100 | 0,2 s | 0 ms | 0,018 |
| `/acoes/` | celular | 97 | 96 | 100 | 100 | 1,5 s | 0 ms | 0 |
| `/acoes/` | computador | 100 | 100 | 100 | 100 | 0,2 s | 0 ms | 0 |
| `/bdrs/` | celular | 100 | 96 | 100 | 100 | 0,9 s | 0 ms | 0 |
| `/bdrs/` | computador | 100 | 100 | 100 | 100 | 0,2 s | 30 ms | 0 |

Os relatórios em PDF foram salvos pelo dono em `various/` (fora do Git). A Acessibilidade de 96 a 98 no celular vem do landmark `<main>` ausente na época da medição, corrigido no commit seguinte (`7bda5b3`); convém remedir.

A medição de `/acoes/` acima é anterior à unificação com a Tabela e o Volume de ações (2026-10-30): a página carrega agora também `acoes_volume.json` e mais gráficos (JS de 197,5 KB, Lighthouse local 58 contra 68 antes), então precisa ser remedida no PageSpeed Insights depois do deploy.

### Medição local no site em produção (Vercel)
Mesma máquina e mesmo Lighthouse, contra `https://linkinstonks.vercel.app` (compressão e CDN reais): `/sobre/` **89**, `/` 79, `/bdrs/{ticker}` 76, `/acoes/` 67, `/bdrs/` 64; Acessibilidade 94 a 98, Melhores Práticas 100, SEO 100, CLS 0. A página sem dados chega perto de 90; os painéis com dados ficam entre 64 e 79.

## Por que a medição local deu abaixo de 90 (e o PageSpeed não)
- **O piso do framework já é ~75 a 82 nesta medição.** `/sobre/`, uma página de texto sem nenhum dado, marca TBT de 420 a 660 ms, por uma tarefa de ~570 ms que só carrega React e o cliente do Next (App Router).
- **Os painéis ficam 10 a 20 pontos acima desse piso**, por montar gráficos e tabelas depois de baixar os JSON (`bdrs.json` tem 640 KB, 140 KB em gzip).
- **O LCP real é bom** (0,8 a 1,1 s, igual ao FCP: o texto de apresentação está no HTML). O LCP de 3,5 a 4,7 s é a estimativa do simulador do Lighthouse, que multiplica por 4 as tarefas longas de JS anteriores à pintura.
- **A máquina distorce para pior.** Verifique contra a produção no PageSpeed Insights (hardware de referência) antes de concluir; não foi possível verificar nesta sessão.

## O que foi feito (com ganho medido)
- `zod` completo → `zod/mini` e carregamento sob demanda dos schemas e da tabela (TanStack): JS inicial de 239 → 190 KB.
- Texto de apresentação persistente entre "carregando" e "pronto" (o mesmo elemento do DOM): LCP de `/acoes/` de 4,3 → 2,1 s em uma das medições; área de carregamento com altura da tela: CLS de 0,1 → 0.
- Dados renderizados em transição (`startTransition`): TBT de `/bdrs/` de 1,8 → 1,3 s.
- Compressão gzip no servidor de teste, como na Vercel (sem ela a medição acusava 627 KB de JSON).

## O que foi tentado e descartado
- Montar o painel em etapas (uma seção por tarefa): não reduziu o TBT, então saiu. Não é o painel que domina o TBT; é o piso do framework.

## Opções para melhorar o Desempenho (não necessárias: a meta foi atingida no PageSpeed Insights)
1. **Pré-renderizar os painéis no build** (os dados já existem na build): HTML com KPIs e gráficos prontos, hidratação mínima. Maior ganho; exige reestruturar os painéis e inflar o HTML.
2. **Reduzir o cliente**: separar páginas estáticas (`/sobre`, `/status`) de ilhas interativas, ou trocar o App Router por HTML estático com scripts só onde há interação. Ganho no piso; é troca de arquitetura.
3. **Reduzir `bdrs.json`**: servir só o necessário para a primeira tela e o resto sob demanda. Ganho moderado.
4. **Aceitar** o patamar atual se a produção, medida no PageSpeed Insights, já estiver ≥ 90.

## Como reproduzir
```bash
cd web && pnpm build && pnpm budget                       # orçamento de JS por rota
pnpm exec playwright test tests/e2e/acessibilidade.spec.ts  # axe, WCAG 2.2 AA
node scripts/serve.mjs 4173 &                              # servidor com os cabeçalhos e o gzip da Vercel
npx lighthouse@13.5.0 http://127.0.0.1:4173/bdrs/ --form-factor=mobile --only-categories=performance,accessibility,best-practices,seo
```

## Correções de acessibilidade desta fase
Cinza de apoio `--ink-3` `#7c7b93` → `#66657f`; `--gain` `#14a06b` → `#0a7a50`; `--loss` `#e0413f` → `#c62a28` (todos ≥ 4,5:1 sobre os fundos do site); texto escuro nos chips de categoria claros (`textoSobre()`); tooltip só com papel `tooltip` quando aberto; `role="group"` nos filtros ativos; alvos de toque ≥ 24 px nos links de fonte. Divergência de cor em relação ao seed (registrada em `docs/paridade.md`): só estes tons de texto; as cores de gráfico e de marca não mudaram.

## Pendências
- **Alvo de toque no mapa de calor do `/bdrs/` a 390 px (dez/2026, resolvido):** com linhas de 20 px, os links dos tickers (`.mapa-tk`) ficavam a 20 px um do outro, abaixo dos 24 px do critério 2.5.8. O axe só acusava quando a caixa do link passava de ~16 px de altura, o que variava com a fonte: falhava sempre no Windows e às vezes no CI (inclusive no `main`). Abaixo de 1024 px a linha do mapa passou a 24 px (`--mapa-linha`, só no CSS; o componente lê a altura de lá), e os centros ficam a 24 px, sem depender da fonte. No desktop a linha continua com 20 px.
