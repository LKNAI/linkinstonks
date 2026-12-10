# Design system (direção A, "Livro-razão")

Decisões do dono em 2026-10-29. Auditoria, validações de paleta e a direção B (descartada) estão em `docs/design-auditoria.md`.
O catálogo vivo é a rota `/design` (noindex, fora do sitemap); a fonte dos valores é `web/styles/tokens.css`.

## Decisões

| tema | decisão |
|---|---|
| destaque | ameixa `--accent` (#6D1D72), ΔE2000 ≥ 20 de todas as marcas; só tema claro (sem dark) |
| tipografia | IBM Plex Sans; Plex Mono só em tickers e CNPJ; escala `--fs-xs…kpi` (12/13/14/16/20/24/36); pesos 400/500/600/700; sem caixa alta espaçada |
| categorias | rampa ameixa `--cat-1..3` (tipo de BDR, segmento NM>N2>N1, classe de ETF), `--cat-none` para "sem dados" e neutros `--cat-alt-1..4` para o que não cabe na rampa (MP, B, SO, BN e a classe Moeda). A rampa foi validada com 3 passos; os neutros dependem de rótulo visível |
| marcas | vêm de `config/instituicoes.yaml`; `gen-colors.mjs` gera `lib/colors.ts` e `coresDoConjunto()`, que aplica a variante de Santander (#FF493E) e de Itaú Unibanco (#F8AB5F) só quando o par confuso (Bradesco; Itaú Corretora) aparece no mesmo gráfico |
| texto sobre cor | `textoSobre()` escolhe branco, grafite ou preto, o primeiro com contraste ≥ 4,5:1 (o azul do Mercantil só passa com preto); teste cobre todas as marcas |
| raio | 4 px em chip, selo, input e barra; 8 px em botão, painel e tooltip; 12 px reservado a modal e sheet; 0 em tabela; `--radius-round` só para pontos e interruptor |
| elevação | borda por padrão; sombra só em elemento flutuante (`--shadow-float`) e modal (`--shadow-modal`) |
| movimento | `--dur` 150 ms, `--ease` ease-out, só como resposta a ação; `prefers-reduced-motion` desliga |
| espaço | grade de 4 px (`--space-*`); hairlines de 1–2 px e a geometria de eixos de gráfico ficam em px |
| degradê | nenhum na capa nem nos cartões; o único permitido é a área sob série temporal |
| logo | cor chapada em `--accent`, sem degradê |

| mapa de calor (Fase 8) | intensidade em rampa de um só matiz (`--seq-1..7`, ameixa); variação em `--div-frio-*`, `--div-neutro` e `--div-quente-*` (azul-petróleo e terracota, sem vermelho e verde: subir ou cair de volume não é bom nem ruim). Validação: rampa monótona e de matiz único; pares da divergente com ΔE 11,8 sob daltonismo (alvo ≥ 8) e 15,7 em visão normal (piso 15). O tom mais claro fica abaixo de 3:1, compensado por tooltip e tabela; "sem negócios" tem borda e ponto, não só cor |
| incerteza | "≈" antes do número e nota com link para a metodologia; "aprox." em datas aproximadas; "(incerta)" em datas de listagem duvidosas. Sem cor de status |

## Regras de código

- Nenhum literal de cor, tamanho de fonte, espaçamento, raio ou sombra fora de `tokens.css`. Exceções: `lib/colors.ts` (gerado), `lib/palette.ts` (espelha os tokens; `tests/unit/palette.test.ts` compara com `tokens.css`), `@media`, geometria de SVG e hairlines de 1–2 px.
- Cada tema de design vira um commit (`style(web): …`).

## Links

- **Nova aba** (`components/layout/LinkNovaAba.tsx`): registros e fontes (empresa e BDR nas tabelas, "ver na lista" nos detalhes, instituições e as listas já filtradas que elas abrem) e arquivos oficiais da B3. Ícone `ExternalLink` de 14 px e texto `sr-only` "(abre em nova aba)". Cliques em gráficos, chips, filtros e ordenação filtram a própria página; menu, logo, migalhas e botões da Capa ficam na mesma aba.
- **Divisão de seção** (`.sec-h`): título `--fs-xl` e uma linha de apoio dentro da grade de 12 colunas, para separar blocos de uma mesma tela (por exemplo, "Volume negociado" em `/acoes`).

## Fase 8 (Onda B)

Proposta aprovada em 2026-11-03: `docs/fase8-proposta-onda-b.md`, com maquetes e capturas em `docs/capturas/fase8-onda-b/`.

- **Ponto memorável:** o mapa de calor como livro-razão, com ticker à esquerda, total à direita e um fio separando os anos. Um único SVG, com um `<path>` por cor; ponteiro e teclado acham a célula por conta. O resto usa componentes que já existiam.
- **Decisões do dono:** sem donut de faixas de ticket (mostraria sempre 25%, 50% e 25%); variação só nos 12 meses com referência; `/acoes` usa `acoes_liquidez_resumo.json`, 70 KB em gzip, em vez do arquivo completo, de 530 KB.
- **`/acoes`:** a liquidez entrou na seção de volume, renomeada "Negociação", sem segundo ranking.
- **Orçamento de JS:** o conteúdo de `/acoes` e `/bdrs` é baixado sob demanda, em paralelo com os dados (`components/paineis/PaineisLazy.tsx`).

## Fase 8 (Onda C)

Dentro do sistema existente, sem mudança de direção.

- **Busca:** diálogo modal com raio de 12 px e sombra média; em tela cheia até 640 px. A opção ativa usa o fio de destaque à esquerda, como a seleção dos gráficos.
- **Estrela:** só contorno fora da lista e preenchida na cor de destaque dentro dela, com `aria-pressed` e rótulo. Nas opções da busca, é só para ponteiro; pelo teclado, Alt+A.
- **Faixa de mês passado:** fixa no rodapé da janela, para não competir com os filtros, que ficam fixos no topo. Usa o fio de destaque, sem cor de status: não é um alerta.
- **Relatório:** usa `.prose` dentro de um cartão, como `/sobre`; na impressão, A4 com cabeçalho e rodapé repetidos em cada página, e sem menu.

## Assistente de perguntas

Dentro do sistema existente, com um token novo, `--assistente-w` (400 px). Relatórios das etapas e capturas:
`docs/assistente-etapa1.md`, `docs/assistente-etapa2.md` e `docs/capturas/assistente/`.

- **Botão:** "Perguntar", irmão do "Buscar" e com o mesmo peso, ícone de conversa (sem nada que sugira IA) e
  atalho Alt P. Ctrl/Cmd K e `/` são da busca, e Alt A é da estrela.
- **Painel:** à direita, raio de 12 px só à esquerda. A partir de 1280 px empurra a página (a faixa de mês
  passado acompanha); de 641 a 1279 px fica sobre ela com `--shadow-modal`, sem véu e sem prender o foco; até
  640 px é um sheet de tela cheia, modal, com `--scrim`. Entra em `--dur` com `--ease`, só quando aberto agora
  e sem `prefers-reduced-motion`.
- **Resposta como lançamento de livro-razão:** fio de destaque à esquerda (o da opção ativa da busca). Abre com
  a frase em linguagem natural (`.assist-frase`, `--fs-md`); ressalvas e escolhas seguem à vista, e o resto fica
  em "Ver detalhes" (`<details>` fechado, `.assist-detalhes`): fato principal em `--fs-xl` com o ponto da cor de marca, pares chave-valor, mini-tabela sem raio, série com área
  sob a linha na cor de destaque, ressalvas com ícone. Rodapé com fonte e data, "ver na tela" (mesma aba),
  copiar e estrela. Erro usa fio `--error`; escolha, "não entendi" e "sem dado" usam fio neutro.
- **Pergunta:** à direita, num chip neutro (`--surface-sunken`).
- **Campo:** de 1 a 3 linhas; Enter envia e Shift+Enter quebra a linha. Botão "Enviar" com texto.
- **Catálogo:** seção "Assistente" em `/design`, com dados de exemplo e baixada sob demanda.

## Acessibilidade dos nomes

O nome lido pelo leitor de tela contém o texto visível, na mesma ordem (WCAG 2.5.3, cobrado pelo axe 4.14): quem usa comando de voz fala o que vê. Texto em elementos vizinhos precisa de um espaço no DOM, mesmo quando o layout já os separa. `BarList` monta o nome a partir do que mostra; quem chama passa só o `complementoAria`.

## Estado da implementação

Feito: tokens, fontes e cor; escala tipográfica; raio, espaço e movimento; variantes de pares de marcas; catálogo `/design`; todas as telas. `/bdrs` e `/acoes` com régua de marcas, KPIs sem cartões, grade 8+4, filtros em sheet no celular e gráficos mensais rolando no celular; `/acoes` com a Tabela e o Volume de ações unidos e links de registro em nova aba; Capa, detalhes, `/instituicoes`, `/novidades`, `/status` e `/sobre` já nos tokens, com microcopy e espaçamento ajustados.

Verificação final (2026-10-30): axe sem violações em todas as rotas (inclusive 390 px), Lighthouse Acessibilidade 100 em `/acoes/` e `/bdrs/`, orçamento de JS ≤ 197,3 KB por rota, sem literais de cor fora de `tokens.css`. Desempenho local do Lighthouse segue abaixo de 90 (58 a 62 nos painéis, nesta máquina; ver `docs/qualidade.md`); `/acoes/` piorou em relação a antes da unificação (TBT local de 0,9 s para 2,3 s) e precisa de nova medição no PageSpeed Insights depois do deploy.
