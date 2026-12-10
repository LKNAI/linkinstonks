// Sugestões de perguntas: as do estado vazio (conforme a página aberta) e as parecidas, quando o assistente não
// entende. Só perguntas que o catálogo responde.
import { normalizar, VAZIAS } from "./texto";
import type { Entidade } from "./tipos";

interface ContextoSugestao {
  rota: string;
  pagina: Entidade | null;
}

const GERAIS = [
  "Quem escritura PETR4?",
  "Qual a depositária do AAPL34?",
  "Ranking de escrituradores",
  "Quais trocas de escriturador houve neste mês?",
  "Os dados são de quando?",
  "O que é escriturador?",
];

const POR_ROTA: [RegExp, string[]][] = [
  [
    /^\/acoes\/liquidez\/?$/,
    [
      "Quantas companhias têm presença alta?",
      "O que significa presença baixa?",
      "A Taurus é negociada todo dia?",
      "Ticket médio de VALE3 em 12 meses",
    ],
  ],
  [
    /^\/acoes\/?$/,
    [
      "Quantas companhias há no Novo Mercado?",
      "Ranking de escrituradores",
      "Quais companhias o BTG Pactual escritura?",
      "Quantas companhias têm divergência entre B3 e CVM?",
      "O que significa presença alta?",
    ],
  ],
  [
    /^\/bdrs\/mapa\/?$/,
    [
      "O que é intensidade relativa no mapa de calor?",
      "Volume do AAPL34 nos últimos 24 meses",
      "Maiores depositárias de BDR",
    ],
  ],
  [
    /^\/bdrs\/?$/,
    [
      "Maiores depositárias de BDR",
      "Quantos BDRs não patrocinados há?",
      "Qual a depositária do AAPL34?",
      "O que é BDR?",
      "O que é faixa de ticket?",
    ],
  ],
  [
    /^\/instituicoes\/?$/,
    [
      "Ranking de escrituradores",
      "Maiores depositárias de BDR",
      "Quantas companhias o BTG Pactual escritura?",
    ],
  ],
  [
    /^\/novidades\/?$/,
    [
      "Quais trocas de escriturador houve neste mês?",
      "Houve troca de depositária recente?",
      "O BTG Pactual ganhou alguma companhia?",
    ],
  ],
  [
    /^\/relatorios\//,
    ["Resumo do mês passado", "Volume de ações no mês passado", "O que é o relatório mensal?"],
  ],
  [/^\/status\/?$/, ["Os dados são de quando?", "A CVM está atualizada?", "Qual o último pregão publicado?"]],
  [
    /^\/sobre\/?$/,
    [
      "O que é escriturador?",
      "O que é depositária de BDR?",
      "O que significa presença alta?",
      "O que é ticket médio?",
    ],
  ],
];

const DA_COMPANHIA = [
  "Quem é o escriturador desta empresa?",
  "Esta empresa já trocou de escriturador?",
  "Como foi o último pregão desta empresa?",
  "Qual a liquidez desta empresa em 12 meses?",
  "Qual o CNPJ desta empresa?",
];

const DO_BDR = [
  "Qual a depositária deste BDR?",
  "Volume deste BDR nos últimos 24 meses",
  "Como foi o último pregão deste BDR?",
  "Qual a faixa de ticket deste BDR?",
];

/** De 4 a 6 sugestões para o estado vazio, conforme a página aberta. */
export function sugestoesDaRota(ctx: ContextoSugestao): string[] {
  if (ctx.pagina?.tipo === "companhia") return DA_COMPANHIA;
  if (ctx.pagina?.tipo === "bdr") return DO_BDR;
  return POR_ROTA.find(([re]) => re.test(ctx.rota))?.[1] ?? GERAIS;
}

const BANCO = [
  ...GERAIS,
  ...POR_ROTA.flatMap(([, s]) => s),
  "A Petrobras já trocou de escriturador?",
  "Liquidez da Vale",
  "Como foi o último pregão de PETR4?",
  "Maior volume de VALE3 no mês",
  "Resumo de novembro",
  "Qual o CNPJ da Vale?",
  "Quem escriturava a Petrobras em março de 2025?",
];

const palavras = (s: string) =>
  normalizar(s)
    .split(" ")
    .filter((p) => p.length > 2 && !VAZIAS.has(p));

/** Até 4 perguntas do catálogo que mais compartilham palavras com a pergunta; sem nenhuma, as da página. */
export function parecidas(texto: string, ctx: ContextoSugestao): string[] {
  const alvo = new Set(palavras(texto));
  const nota = (s: string) =>
    palavras(s).filter((p) => [...alvo].some((a) => p.startsWith(a) || a.startsWith(p))).length;
  const unicas = [...new Set(BANCO)];
  const ranque = unicas
    .map((s) => [s, nota(s)] as const)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
  const escolhidas = ranque.slice(0, 4).map(([s]) => s);
  for (const s of sugestoesDaRota(ctx))
    if (escolhidas.length < 3 && !escolhidas.includes(s)) escolhidas.push(s);
  return escolhidas;
}
