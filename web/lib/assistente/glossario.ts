// Glossário do assistente. Nenhuma definição é escrita aqui: cada trecho é cópia literal de docs/metodologia.md,
// de /sobre (app/sobre/page.tsx) ou dos textos aprovados pelo dono (docs/assistente-etapa0.md, seção 3, e
// docs/assistente-etapa1.md, seção 6).
// tests/unit/assistente-glossario.test.ts confere cada trecho na origem.
import type { Link } from "./tipos";

export type OrigemTrecho = "metodologia" | "sobre" | "aprovado";

export interface Trecho {
  /** Rótulo visível antes do texto (de lib/rotulos.ts, lib/palette.ts ou do próprio título da seção). */
  rotulo?: string;
  texto: string;
  origem: OrigemTrecho;
}

export interface Verbete {
  id: string;
  titulo: string;
  /** Sobre a pergunta normalizada (sem acentos). A ordem da lista decide: o mais específico vem antes. */
  termos: RegExp;
  trechos: Trecho[];
  link: Link;
}

const SOBRE = (ancora: string, rotulo = "Ver a metodologia"): Link => ({
  rotulo,
  href: `/sobre/${ancora ? `#${ancora}` : ""}`,
});

export const GLOSSARIO: Verbete[] = [
  {
    id: "categorias",
    titulo: "Categorias de negociação",
    termos:
      /presenca (alta|media|baixa)|sem negocios|listagem recente|sem cotacao|sem codigo de negociacao|categorias? de (negociacao|liquidez)/,
    trechos: [
      { texto: "Aplicadas à companhia, nesta ordem de precedência:", origem: "sobre" },
      { texto: "Sem código de negociação: a B3 não informa ticker.", origem: "sobre" },
      { texto: "Listagem recente: listada há menos de 3 meses.", origem: "sobre" },
      { texto: "Sem cotação no período: nenhum registro nos últimos 24 meses.", origem: "sobre" },
      {
        texto: "Sem negócios: tem registro em 24 meses e nenhum nos 3 últimos meses fechados.",
        origem: "sobre",
      },
      {
        texto:
          "Presença baixa, média ou alta: presença em 6 meses abaixo de 25%, de 25% a 75%, ou acima de 75%.",
        origem: "sobre",
      },
    ],
    link: SOBRE("metodologia-categorias"),
  },
  {
    id: "presenca",
    titulo: "Presença",
    termos: /\bpresenca\b|pregoes do mes/,
    trechos: [
      {
        texto: "Pregões do mês: datas distintas do arquivo do mês, considerando todo o mercado.",
        origem: "sobre",
      },
      {
        texto: "Presença: dias com negócio ÷ pregões do mês. Dia só com negócio no fracionário conta.",
        origem: "sobre",
      },
      {
        texto: "Nas janelas de 3, 6 e 12 meses, a presença é o total de dias ÷ o total de pregões.",
        origem: "sobre",
      },
    ],
    link: SOBRE("metodologia-liquidez"),
  },
  {
    id: "faixa_ticket",
    titulo: "Faixas de ticket médio dos BDRs",
    termos: /\bfaixas?\b|ticket (alto|baixo)|intermediario|quartil/,
    trechos: [
      {
        texto: "Estimativa baseada no tamanho médio dos negócios; não identifica investidores.",
        origem: "metodologia",
      },
      { texto: "A cada mês, entram no cálculo os BDRs com ao menos 30 negócios.", origem: "metodologia" },
      { rotulo: "Ticket baixo", texto: "ticket médio até o 1º quartil", origem: "metodologia" },
      { rotulo: "Intermediário", texto: "acima do 1º e até o 3º quartil", origem: "metodologia" },
      { rotulo: "Ticket alto", texto: "acima do 3º quartil", origem: "metodologia" },
      { rotulo: "Dados insuficientes", texto: "menos de 30 negócios no mês", origem: "metodologia" },
      {
        texto:
          "Uma faixa descreve a posição do BDR em relação aos demais naquele mês, e não uma característica fixa.",
        origem: "metodologia",
      },
    ],
    link: SOBRE("metodologia-ticket"),
  },
  {
    id: "ticket_medio",
    titulo: "Ticket médio",
    termos: /ticket/,
    trechos: [{ texto: "Ticket médio: volume ÷ negócios, vazio em mês sem negócios.", origem: "sobre" }],
    link: SOBRE("metodologia-liquidez"),
  },
  {
    id: "negocios",
    titulo: "Negócios",
    termos: /\bnegocios\b|totneg/,
    trechos: [
      { texto: "Negócios: soma de TOTNEG.", origem: "sobre" },
      {
        texto: "TOTNEG tem 5 dígitos no layout da B3 e parece perder o que passa de 99.999.",
        origem: "metodologia",
      },
    ],
    link: SOBRE("metodologia-negocios"),
  },
  {
    id: "volume",
    titulo: "Volume",
    termos: /\bvolume\b/,
    trechos: [
      { texto: "Volume: soma de VOLTOT, em R$.", origem: "sobre" },
      {
        texto:
          "Volume dos BDRs: soma dos mercados à vista e fracionário por ticker e mês, de arquivos oficiais da B3, sem opções, termo e units.",
        origem: "sobre",
      },
    ],
    link: SOBRE("metodologia-liquidez"),
  },
  {
    id: "selo",
    titulo: "Selo de preço sem ajuste",
    termos: /\bselo\b|desdobramento|grupamento|sem ajuste/,
    trechos: [
      {
        texto: "O COTAHIST não ajusta preços por desdobramento, grupamento ou proventos.",
        origem: "metodologia",
      },
      {
        texto:
          'Quando a variação na abertura chega a 40%, para cima ou para baixo, o pregão recebe o selo "pode refletir desdobramento, grupamento ou outro evento". O selo não diz a causa.',
        origem: "metodologia",
      },
    ],
    link: SOBRE("metodologia-pregoes"),
  },
  {
    id: "mapa",
    titulo: "Mapa de calor",
    termos: /mapa|intensidade|tendencia|contra a media/,
    trechos: [
      {
        texto:
          "Intensidade relativa: volume do mês ÷ maior volume mensal do próprio BDR em 24 meses, em 7 tons.",
        origem: "metodologia",
      },
      {
        texto:
          "Variação contra a média: volume do mês ÷ média dos 12 meses anteriores, em escala logarítmica de ×0,25 a ×4, com ×1 no centro.",
        origem: "metodologia",
      },
      { texto: "Tendência: média dos últimos 6 meses ÷ média dos 6 anteriores.", origem: "metodologia" },
    ],
    link: SOBRE("metodologia-mapa"),
  },
  {
    id: "fatos_do_dia",
    titulo: "Fatos do dia",
    termos: /variac|fechamento|abertura|intervalo|fatos do dia|pregao/,
    trechos: [
      {
        texto:
          "Descrevem o preço e o volume de cada pregão. Não medem compras e vendas: todo negócio tem um comprador e um vendedor",
        origem: "metodologia",
      },
      { rotulo: "Variação na abertura", texto: "abertura ÷ fechamento anterior − 1", origem: "metodologia" },
      { rotulo: "Variação no pregão", texto: "fechamento ÷ abertura − 1", origem: "metodologia" },
      { rotulo: "Variação no dia", texto: "fechamento ÷ fechamento anterior − 1", origem: "metodologia" },
      {
        rotulo: "Fechamento no intervalo",
        texto: "(fechamento − mínima) ÷ (máxima − mínima): 0% na mínima e 100% na máxima",
        origem: "metodologia",
      },
      {
        texto:
          "O fechamento anterior é o do último pregão em que o papel negociou no lote padrão, que pode ter sido vários dias antes.",
        origem: "metodologia",
      },
    ],
    link: SOBRE("metodologia-pregoes"),
  },
  {
    id: "divergencia",
    titulo: "Divergência entre B3 e CVM",
    termos: /diverg|discord|cvm indica/,
    trechos: [
      {
        texto: "Selo “CVM indica…”: aparece quando o escriturador do FCA difere do informado pela B3.",
        origem: "sobre",
      },
      {
        texto: "Divergência entre B3 e CVM. Vira só um selo informativo. Nenhuma fonte corrige a outra.",
        origem: "metodologia",
      },
    ],
    link: SOBRE("metodologia"),
  },
  {
    id: "mes_passado",
    titulo: "Posição de um mês passado",
    termos: /reconstitu|mes passado|posicao|snapshot/,
    trechos: [
      {
        texto:
          "Real: o CSV guardado na rotina mensal. A tela mostra a data real da coleta, porque não é a foto do último dia do mês.",
        origem: "metodologia",
      },
      {
        texto:
          "Reconstituída: montada depois, sempre marcada. Ações: escriturador vigente no último dia do mês, pelo histórico da CVM, só para companhias do cadastro atual. BDRs: volume do COTAHIST, com depositária e tipo do primeiro snapshot.",
        origem: "metodologia",
      },
    ],
    link: SOBRE("metodologia-passado"),
  },
  {
    id: "relatorio",
    titulo: "Relatório mensal",
    termos: /relatorio/,
    trechos: [
      {
        texto: "Frases fixas, sem modelo de linguagem: a mesma entrada produz o mesmo texto",
        origem: "metodologia",
      },
    ],
    link: SOBRE("metodologia-relatorio"),
  },
  {
    id: "patrocinado",
    titulo: "BDR patrocinado e não patrocinado",
    termos: /patrocinad|\bdrn\b|\bdr[123]\b|\bdre\b|\betfs?\b/,
    trechos: [
      {
        rotulo: "Patrocinado e não patrocinado",
        texto:
          "no patrocinado (níveis I, II e III), a emissora estrangeira institui o programa com a depositária. No não patrocinado, a depositária o institui sem a participação da emissora. O BDR de ETF representa cotas de um fundo de índice negociado no exterior.",
        origem: "aprovado",
      },
    ],
    link: SOBRE("", "Ver Sobre"),
  },
  {
    id: "depositaria",
    titulo: "Depositária de BDR",
    termos: /depositari/,
    trechos: [
      {
        rotulo: "Depositária de BDR",
        texto:
          "instituição que emite o BDR no Brasil. Os valores mobiliários que ele representa ficam guardados com um custodiante no exterior.",
        origem: "aprovado",
      },
      {
        texto:
          "Depositária: API da B3 (patrocinados e ETFs) > listas do Banco B3 > correções manuais com fonte e data > “Não identificado”.",
        origem: "sobre",
      },
    ],
    link: SOBRE("", "Ver Sobre"),
  },
  {
    id: "bdr",
    titulo: "BDR",
    termos: /\bbdrs?\b/,
    trechos: [
      {
        rotulo: "BDR",
        texto: "certificado negociado na B3 que representa valores mobiliários emitidos no exterior.",
        origem: "aprovado",
      },
    ],
    link: SOBRE("", "Ver Sobre"),
  },
  {
    id: "escriturador",
    titulo: "Escriturador",
    termos: /escritur/,
    trechos: [
      {
        rotulo: "Escriturador",
        texto:
          "instituição autorizada pela CVM que a companhia contrata para manter o registro das suas ações escriturais, em nome de cada titular.",
        origem: "aprovado",
      },
      {
        texto:
          "Escriturador atual (B3): campos institutionCommon (ações ON) e institutionPreferred (PN) da API de empresas listadas, normalizados para uma instituição canônica.",
        origem: "sobre",
      },
      {
        texto:
          "Escriturador atual, início e anterior (CVM): a maior versão de cada Formulário Cadastral por ano.",
        origem: "sobre",
      },
    ],
    link: SOBRE("", "Ver Sobre"),
  },
  {
    id: "segmento",
    titulo: "Segmento de listagem",
    termos: /segmento|novo mercado|nivel [12]|bovespa mais|tradicional|governanca/,
    trechos: [
      {
        rotulo: "Segmento de listagem",
        texto:
          "conjunto de regras de governança que a companhia adota ao aderir a ele (Novo Mercado, Nível 2, Nível 1, Bovespa Mais, Tradicional).",
        origem: "aprovado",
      },
    ],
    link: SOBRE("metodologia-listagem"),
  },
  {
    id: "codigo_cvm",
    titulo: "Código CVM",
    termos: /codigo (cvm|da cvm)/,
    trechos: [
      {
        rotulo: "Código CVM",
        texto:
          "número de registro da companhia na CVM, usado nos arquivos da CVM e no endereço da página dela no linkinstonks.",
        origem: "aprovado",
      },
    ],
    link: SOBRE("", "Ver Sobre"),
  },
  {
    id: "cnpj",
    titulo: "CNPJ",
    termos: /\bcnpj\b/,
    trechos: [
      {
        texto:
          "número de inscrição da companhia no Cadastro Nacional da Pessoa Jurídica, da Receita Federal.",
        origem: "aprovado",
      },
    ],
    link: SOBRE("", "Ver Sobre"),
  },
  {
    id: "ticker",
    titulo: "Ticker (código de negociação)",
    termos: /\btickers?\b|codigos? de negociacao/,
    trechos: [
      {
        texto:
          "código com que a B3 identifica cada ação, unit ou BDR no pregão, como PETR4 ou AAPL34. Uma companhia pode ter mais de um.",
        origem: "aprovado",
      },
    ],
    link: SOBRE("", "Ver Sobre"),
  },
  {
    id: "fca",
    titulo: "Formulário Cadastral (FCA) da CVM",
    termos: /\bfca\b|formulario cadastral/,
    trechos: [
      {
        rotulo: "CVM · Formulário Cadastral (FCA)",
        texto: "histórico de escrituradores de cada companhia, de 2010 em diante.",
        origem: "sobre",
      },
    ],
    link: SOBRE("", "Ver Sobre"),
  },
  {
    id: "cotahist",
    titulo: "COTAHIST (Séries Históricas da B3)",
    termos: /cotahist|series historicas/,
    trechos: [
      { rotulo: "B3 · COTAHIST", texto: "um registro por pregão, ticker e mercado", origem: "metodologia" },
    ],
    link: SOBRE("metodologia-liquidez"),
  },
];

/** Verbete da pergunta normalizada, ou nulo. */
export const verbeteDe = (texto: string): Verbete | null =>
  GLOSSARIO.find((v) => v.termos.test(texto)) ?? null;

export const verbetePorId = (id: string): Verbete | null => GLOSSARIO.find((v) => v.id === id) ?? null;
