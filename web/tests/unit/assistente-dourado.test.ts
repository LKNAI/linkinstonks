// Conjunto dourado do assistente: perguntas reais em pt-BR, cada uma com a consulta e os parâmetros esperados.
// Variações de acento, caixa, erro de digitação e ordem das palavras; desambiguação; "não entendi"; seguimento
// de conversa e contexto da página. Os códigos (CVM, ticker) são estáveis; os valores das respostas são
// conferidos em assistente-consultas.test.ts.
import { describe, expect, it } from "vitest";
import {
  comContagens,
  CONVERSA_VAZIA,
  perguntar,
  type Ambiente,
  type Conversa,
} from "@/lib/assistente/conversa";
import {
  CONTEXTO_VAZIO,
  interpretar,
  type ContextoConversa,
  type Interpretacao,
} from "@/lib/assistente/intencoes";
import { executar } from "@/lib/assistente/consultas";
import type { Entidade, Pedido } from "@/lib/assistente/tipos";
import { dadosDoDisco, falhandoEm, reconhecedor } from "../assistente-dados";

const HOJE = "2026-12-10";

type Esperado = Pedido | { escolha: string[] } | "nao_entendi";

const PETRO = { cvm: "9512" };
const VALE = { cvm: "4170" };
const TAURUS = { cvm: "6173" };

/** [pergunta, esperado] */
export const DOURADO: [string, Esperado][] = [
  // escriturador de uma companhia
  ["Quem escritura PETR4?", { id: "escriturador_companhia", params: PETRO }],
  ["quem escritura petr4", { id: "escriturador_companhia", params: PETRO }],
  ["PETR4 escriturador", { id: "escriturador_companhia", params: PETRO }],
  ["petr4 quem escritura?", { id: "escriturador_companhia", params: PETRO }],
  ["ESCRITURADOR DA PETROBRAS", { id: "escriturador_companhia", params: PETRO }],
  ["quem escritura a petrobrás", { id: "escriturador_companhia", params: PETRO }],
  ["quem escritura a pretobras", { id: "escriturador_companhia", params: PETRO }],
  ["escrituradr da Petrobras", { id: "escriturador_companhia", params: PETRO }],
  ["a petrobras é escriturada por quem", { id: "escriturador_companhia", params: PETRO }],
  ["escriturador CNPJ 33.000.167/0001-01", { id: "escriturador_companhia", params: PETRO }],
  ["escriturador cvm 9512", { id: "escriturador_companhia", params: PETRO }],
  ["Escriturador  da  VALE", { id: "escriturador_companhia", params: VALE }],
  ["escriturador vale3", { id: "escriturador_companhia", params: VALE }],
  ["qual banco escritura as ações da vale", { id: "escriturador_companhia", params: VALE }],
  ["quem é o escriturador da 2W?", { id: "escriturador_companhia", params: { cvm: "25224" } }],
  ["quem escritura a Taurus", { id: "escriturador_companhia", params: TAURUS }],
  ["quem escritura a magazine luiza", { id: "escriturador_companhia", params: { cvm: "22470" } }],
  ["quem faz a escrituração da Ambev", { id: "escriturador_companhia", params: { cvm: "23264" } }],
  ["qual instituição cuida das ações da petrobras", { id: "escriturador_companhia", params: PETRO }],
  ["quem escritura o Bradesco", { id: "escriturador_companhia", params: { cvm: "906" } }],
  ["escriturador do banco do brasil", { id: "escriturador_companhia", params: { cvm: "1023" } }],
  ["escriturador ITUB4", { id: "escriturador_companhia", params: { cvm: "19348" } }],
  ["Petrobras", { id: "escriturador_companhia", params: PETRO }],
  ["PETR4", { id: "escriturador_companhia", params: PETRO }],

  // depositária de um BDR
  ["Qual a depositária do AAPL34?", { id: "depositaria_bdr", params: { ticker: "AAPL34" } }],
  ["AAPL34 depositária", { id: "depositaria_bdr", params: { ticker: "AAPL34" } }],
  ["quem emite o BDR da Apple?", { id: "depositaria_bdr", params: { ticker: "AAPL34" } }],
  ["qual banco emite o AAPL34", { id: "depositaria_bdr", params: { ticker: "AAPL34" } }],
  ["depositária de NVDC34", { id: "depositaria_bdr", params: { ticker: "NVDC34" } }],
  ["depositaria do bdr da nvidia", { id: "depositaria_bdr", params: { ticker: "NVDC34" } }],
  ["qual a depositaria da microsoft", { id: "depositaria_bdr", params: { ticker: "MSFT34" } }],
  ["qual a depositária do BDR da Amazon", { id: "depositaria_bdr", params: { ticker: "AMZO34" } }],
  ["BDR da Tesla", { id: "depositaria_bdr", params: { ticker: "TSLA34" } }],
  ["Apple", { id: "depositaria_bdr", params: { ticker: "AAPL34" } }],

  // histórico de escrituradores
  ["A Petrobras já trocou de escriturador?", { id: "historico_escrituradores", params: PETRO }],
  ["histórico de escrituradores da Petrobras", { id: "historico_escrituradores", params: PETRO }],
  ["quantas vezes a petrobras trocou de escriturador", { id: "historico_escrituradores", params: PETRO }],
  ["escrituradores anteriores da Taurus", { id: "historico_escrituradores", params: TAURUS }],
  ["escrituradores da taurus ao longo do tempo", { id: "historico_escrituradores", params: TAURUS }],
  ["a vale ja mudou de escriturador alguma vez", { id: "historico_escrituradores", params: VALE }],
  ["desde quando o Bradesco escritura a Vale?", { id: "historico_escrituradores", params: VALE }],

  // ranking e posição de instituições
  ["ranking de escrituradores", { id: "ranking_instituicoes", params: { papel: "escriturador" } }],
  ["qual o maior escriturador", { id: "ranking_instituicoes", params: { papel: "escriturador" } }],
  ["quem escritura mais companhias", { id: "ranking_instituicoes", params: { papel: "escriturador" } }],
  ["top escrituradores", { id: "ranking_instituicoes", params: { papel: "escriturador" } }],
  ["maiores depositárias de BDR", { id: "ranking_instituicoes", params: { papel: "depositaria" } }],
  ["ranking de depositárias", { id: "ranking_instituicoes", params: { papel: "depositaria" } }],
  [
    "qual é o maior escriturador do novo mercado",
    { id: "ranking_instituicoes", params: { papel: "escriturador", segmento: "NM" } },
  ],
  [
    "banco do brasil escritura quantas companhias",
    { id: "ranking_instituicoes", params: { papel: "escriturador", instituicao: "Banco do Brasil" } },
  ],
  [
    "quantos BDRs o Banco B3 emite?",
    { id: "ranking_instituicoes", params: { papel: "depositaria", instituicao: "Banco B3" } },
  ],
  [
    "quantas companhias o btg escritura no novo mercado",
    {
      id: "ranking_instituicoes",
      params: { papel: "escriturador", segmento: "NM", instituicao: "BTG Pactual" },
    },
  ],

  // lista de uma instituição
  [
    "liste as companhias escrituradas pelo BTG",
    { id: "lista_instituicao", params: { papel: "escriturador", instituicao: "BTG Pactual" } },
  ],
  [
    "companhias do BTG com presença baixa",
    {
      id: "lista_instituicao",
      params: { papel: "escriturador", liquidez: "presenca_baixa", instituicao: "BTG Pactual" },
    },
  ],
  [
    "BDRs patrocinados do Bradesco",
    {
      id: "lista_instituicao",
      params: { papel: "depositaria", tipoBdr: "SPO", instituicao: "Banco Bradesco" },
    },
  ],
  [
    "quais BDRs não patrocinados o Bradesco emite",
    {
      id: "lista_instituicao",
      params: { papel: "depositaria", tipoBdr: "DRN", instituicao: "Banco Bradesco" },
    },
  ],
  [
    "quais BDRs o Itaú emite",
    { id: "lista_instituicao", params: { papel: "depositaria", instituicao: "Itaú Unibanco" } },
  ],
  [
    "quais companhias o banco do brasil escritura",
    { id: "lista_instituicao", params: { papel: "escriturador", instituicao: "Banco do Brasil" } },
  ],
  [
    "lista de companhias do itaú corretora",
    { id: "lista_instituicao", params: { papel: "escriturador", instituicao: "Itaú Corretora" } },
  ],

  // trocas
  [
    "Quais trocas de escriturador houve em dezembro?",
    { id: "trocas_recentes", params: { papel: "escriturador", mes: "2026-12" } },
  ],
  [
    "quais as trocas de escriturador em novembro",
    { id: "trocas_recentes", params: { papel: "escriturador", mes: "2026-11" } },
  ],
  [
    "trocas de escriturador em 2024",
    { id: "trocas_recentes", params: { papel: "escriturador", ano: "2024" } },
  ],
  [
    "quantas trocas de escriturador em 2025",
    { id: "trocas_recentes", params: { papel: "escriturador", ano: "2025" } },
  ],
  ["trocas em 2023", { id: "trocas_recentes", params: { ano: "2023" } }],
  ["trocas de depositária", { id: "trocas_recentes", params: { papel: "depositaria" } }],
  ["houve troca de depositaria recentemente", { id: "trocas_recentes", params: { papel: "depositaria" } }],
  ["novidades", { id: "trocas_recentes", params: {} }],
  ["o que mudou no mes passado", { id: "trocas_recentes", params: { mes: "2026-11" } }],
  [
    "o BTG ganhou alguma companhia?",
    {
      id: "trocas_recentes",
      params: { papel: "escriturador", sentido: "ganhou", instituicao: "BTG Pactual" },
    },
  ],
  [
    "o itau corretora ganhou companhias em novembro",
    {
      id: "trocas_recentes",
      params: { papel: "escriturador", mes: "2026-11", sentido: "ganhou", instituicao: "Itaú Corretora" },
    },
  ],

  // liquidez das ações
  ["A Taurus é negociada todo dia?", { id: "liquidez_companhia", params: TAURUS }],
  ["a taurus tem negociação diária", { id: "liquidez_companhia", params: TAURUS }],
  ["a PETR4 tem liquidez?", { id: "liquidez_companhia", params: PETRO }],
  ["ticket medio da petrobras", { id: "liquidez_companhia", params: PETRO }],
  ["ticket médio de VALE3 em 12 meses", { id: "liquidez_companhia", params: { ...VALE, janela: "12m" } }],
  [
    "qual o volume negociado da vale em 3 meses",
    { id: "liquidez_companhia", params: { ...VALE, janela: "3m" } },
  ],
  [
    "quantos negócios a VALE3 teve em 12 meses",
    { id: "liquidez_companhia", params: { ...VALE, janela: "12m" } },
  ],
  ["presença da 2W em 3 meses", { id: "liquidez_companhia", params: { cvm: "25224", janela: "3m" } }],
  ["volume de BBAS3 em 6 meses", { id: "liquidez_companhia", params: { cvm: "1023", janela: "6m" } }],

  // negociação de BDR
  ["Volume do AAPL34 nos últimos 24 meses", { id: "negociacao_bdr", params: { ticker: "AAPL34" } }],
  ["volume do bdr da apple", { id: "negociacao_bdr", params: { ticker: "AAPL34" } }],
  ["preço do AAPL34", { id: "negociacao_bdr", params: { ticker: "AAPL34" } }],
  ["faixa de ticket do A1AP34", { id: "negociacao_bdr", params: { ticker: "A1AP34" } }],
  ["qual a faixa de ticket do bdr da nvidia", { id: "negociacao_bdr", params: { ticker: "NVDC34" } }],

  // fatos do dia
  [
    "Como foi o último pregão de PETR4?",
    { id: "fatos_do_dia", params: { categoria: "acoes", tickers: ["PETR4"], ...PETRO, nome: "PETROBRAS" } },
  ],
  [
    "abertura da petr4 ontem",
    { id: "fatos_do_dia", params: { categoria: "acoes", tickers: ["PETR4"], ...PETRO, nome: "PETROBRAS" } },
  ],
  [
    "como fechou o AAPL34",
    { id: "fatos_do_dia", params: { categoria: "bdrs", tickers: ["AAPL34"], nome: "Apple Inc." } },
  ],
  [
    "AAPL34 em 05/12",
    {
      id: "fatos_do_dia",
      params: {
        criterio: "data",
        data: "2026-12-05",
        categoria: "bdrs",
        tickers: ["AAPL34"],
        nome: "Apple Inc.",
      },
    },
  ],
  [
    "fechamento da PETR4 em 01/12/2026",
    {
      id: "fatos_do_dia",
      params: {
        criterio: "data",
        data: "2026-12-01",
        categoria: "acoes",
        tickers: ["PETR4"],
        ...PETRO,
        nome: "PETROBRAS",
      },
    },
  ],
  [
    "maior volume de VALE3 no mês",
    {
      id: "fatos_do_dia",
      params: {
        criterio: "maior_volume",
        mes: "2026-12",
        categoria: "acoes",
        tickers: ["VALE3"],
        ...VALE,
        nome: "VALE",
      },
    },
  ],
  [
    "maior queda de VALE3 em novembro",
    {
      id: "fatos_do_dia",
      params: {
        criterio: "maior_queda",
        mes: "2026-11",
        categoria: "acoes",
        tickers: ["VALE3"],
        ...VALE,
        nome: "VALE",
      },
    },
  ],
  [
    "dia de maior volume da petr4 em outubro",
    {
      id: "fatos_do_dia",
      params: {
        criterio: "maior_volume",
        mes: "2026-10",
        categoria: "acoes",
        tickers: ["PETR4"],
        ...PETRO,
        nome: "PETROBRAS",
      },
    },
  ],

  // relatório mensal
  ["Resumo de novembro", { id: "relatorio_mensal", params: { mes: "2026-11" } }],
  ["relatório de outubro", { id: "relatorio_mensal", params: { mes: "2026-10" } }],
  ["relatório de setembro de 2026", { id: "relatorio_mensal", params: { mes: "2026-09" } }],
  ["resumo do mês passado", { id: "relatorio_mensal", params: { mes: "2026-11" } }],
  ["relatorio mensal", { id: "relatorio_mensal", params: {} }],
  ["volume de ações em out/26", { id: "relatorio_mensal", params: { mes: "2026-10", foco: "volume_acoes" } }],
  ["volume de BDRs em novembro", { id: "relatorio_mensal", params: { mes: "2026-11", foco: "volume_bdrs" } }],

  // posição de mês passado
  [
    "Quem escriturava a Petrobras em março de 2025?",
    { id: "posicao_mes_passado", params: { mes: "2025-03", papel: "escriturador", ...PETRO } },
  ],
  [
    "qual era o escriturador da vale em 2020",
    { id: "posicao_mes_passado", params: { mes: "2020-12", papel: "escriturador", ...VALE } },
  ],
  [
    "escriturador da petrobras em 2010",
    { id: "posicao_mes_passado", params: { mes: "2010-12", papel: "escriturador", ...PETRO } },
  ],
  [
    "quantas companhias o BTG escriturava em jan/25?",
    {
      id: "posicao_mes_passado",
      params: { mes: "2025-01", papel: "escriturador", instituicao: "BTG Pactual" },
    },
  ],
  [
    "quantas companhias o itau corretora escriturava em dezembro de 2024",
    {
      id: "posicao_mes_passado",
      params: { mes: "2024-12", papel: "escriturador", instituicao: "Itaú Corretora" },
    },
  ],
  [
    "ranking de escrituradores em junho de 2024",
    { id: "posicao_mes_passado", params: { mes: "2024-06", papel: "escriturador" } },
  ],
  [
    "ranking de depositárias em jan/2025",
    { id: "posicao_mes_passado", params: { mes: "2025-01", papel: "depositaria" } },
  ],
  [
    "depositárias em nov/2023",
    { id: "posicao_mes_passado", params: { mes: "2023-11", papel: "depositaria" } },
  ],
  [
    "depositária do AAPL34 em março de 2025",
    { id: "posicao_mes_passado", params: { mes: "2025-03", papel: "depositaria", ticker: "AAPL34" } },
  ],

  // contagens
  ["Quantas companhias há no Nível 2?", { id: "contagens", params: { dataset: "acoes", segmento: "N2" } }],
  ["quantas companhias estao no nivel 1", { id: "contagens", params: { dataset: "acoes", segmento: "N1" } }],
  ["quantas empresas no novo mercado", { id: "contagens", params: { dataset: "acoes", segmento: "NM" } }],
  ["quantas companhias do bovespa mais", { id: "contagens", params: { dataset: "acoes", segmento: "MP" } }],
  [
    "quantas companhias tem presença alta",
    { id: "contagens", params: { dataset: "acoes", liquidez: "presenca_alta" } },
  ],
  ["companhias sem negócios", { id: "contagens", params: { dataset: "acoes", liquidez: "sem_negocios" } }],
  ["quantas companhias sem ticker", { id: "contagens", params: { dataset: "acoes", semTicker: true } }],
  [
    "quantas companhias têm divergência B3 × CVM?",
    { id: "contagens", params: { dataset: "acoes", divergente: true } },
  ],
  ["companhias divergentes", { id: "contagens", params: { dataset: "acoes", divergente: true } }],
  ["quantas companhias existem", { id: "contagens", params: { dataset: "acoes" } }],
  ["quantos bdrs existem", { id: "contagens", params: { dataset: "bdrs" } }],
  ["quantos BDRs não patrocinados?", { id: "contagens", params: { dataset: "bdrs", tipoBdr: "DRN" } }],
  ["quantos BDRs patrocinados existem", { id: "contagens", params: { dataset: "bdrs", tipoBdr: "SPO" } }],
  ["quantos bdrs de etf existem", { id: "contagens", params: { dataset: "bdrs", tipoBdr: "DRE" } }],

  // atualização das fontes
  ["Os dados são de quando?", { id: "atualizacao_fontes", params: {} }],
  ["quando os dados foram atualizados", { id: "atualizacao_fontes", params: {} }],
  ["os dados estão em dia?", { id: "atualizacao_fontes", params: {} }],
  ["qual o último pregão?", { id: "atualizacao_fontes", params: {} }],
  ["status das fontes", { id: "atualizacao_fontes", params: {} }],
  ["a CVM está atualizada?", { id: "atualizacao_fontes", params: { fonte: "cvm" } }],
  ["última atualização da B3", { id: "atualizacao_fontes", params: { fonte: "b3" } }],

  // glossário
  ["O que é escriturador?", { id: "glossario", params: { termo: "escriturador" } }],
  ["explique o que é escriturador", { id: "glossario", params: { termo: "escriturador" } }],
  ["o que é BDR", { id: "glossario", params: { termo: "bdr" } }],
  ["o que é depositária", { id: "glossario", params: { termo: "depositaria" } }],
  ["o que e um bdr nao patrocinado", { id: "glossario", params: { termo: "patrocinado" } }],
  ["o que significa presença alta?", { id: "glossario", params: { termo: "categorias" } }],
  ["o que é presença média", { id: "glossario", params: { termo: "categorias" } }],
  ["o que é listagem recente", { id: "glossario", params: { termo: "categorias" } }],
  ["o que é ticket médio?", { id: "glossario", params: { termo: "ticket_medio" } }],
  ["como é calculado o ticket médio", { id: "glossario", params: { termo: "ticket_medio" } }],
  ["o que é volume", { id: "glossario", params: { termo: "volume" } }],
  ["o que é segmento de listagem", { id: "glossario", params: { termo: "segmento" } }],
  ["o que é código CVM", { id: "glossario", params: { termo: "codigo_cvm" } }],
  ["o que é mês reconstituído", { id: "glossario", params: { termo: "mes_passado" } }],
  ["o que é o mapa de calor", { id: "glossario", params: { termo: "mapa" } }],
  ["o que é variação na abertura", { id: "glossario", params: { termo: "fatos_do_dia" } }],

  // ficha da companhia
  ["Qual o CNPJ da Vale?", { id: "ficha_companhia", params: { ...VALE, campo: "cnpj" } }],
  ["CNPJ da petrobras", { id: "ficha_companhia", params: { ...PETRO, campo: "cnpj" } }],
  ["segmento da Petrobras", { id: "ficha_companhia", params: { ...PETRO, campo: "segmento" } }],
  ["a weg está em qual segmento", { id: "ficha_companhia", params: { cvm: "5410", campo: "segmento" } }],
  ["qual o setor da ambev", { id: "ficha_companhia", params: { cvm: "23264", campo: "setor" } }],
  ["desde quando a Taurus é listada?", { id: "ficha_companhia", params: { ...TAURUS, campo: "listagem" } }],
  ["codigo cvm da vale", { id: "ficha_companhia", params: { ...VALE, campo: "codigo_cvm" } }],
  ["razão social da PETR4", { id: "ficha_companhia", params: { ...PETRO, campo: "razao" } }],
  ["tickers da Petrobras", { id: "ficha_companhia", params: { ...PETRO, campo: "tickers" } }],
  [
    "qual o código de negociação da ambev",
    { id: "ficha_companhia", params: { cvm: "23264", campo: "tickers" } },
  ],
  [
    "quais os tickers do itau unibanco",
    { id: "ficha_companhia", params: { cvm: "19348", campo: "tickers" } },
  ],

  // fora do escopo
  [
    "Devo comprar PETR4?",
    {
      id: "fora_do_escopo",
      params: { motivo: "recomendacao", ...PETRO, nome: "PETROBRAS", ticker: "PETR4" },
    },
  ],
  [
    "devo vender minhas ações da vale",
    { id: "fora_do_escopo", params: { motivo: "recomendacao", ...VALE, nome: "VALE" } },
  ],
  ["vale a pena investir em BDR", { id: "fora_do_escopo", params: { motivo: "recomendacao" } }],
  ["dividendos da Vale", { id: "fora_do_escopo", params: { motivo: "proventos", ...VALE, nome: "VALE" } }],
  [
    "quanto a petrobras pagou de dividendos",
    { id: "fora_do_escopo", params: { motivo: "proventos", ...PETRO, nome: "PETROBRAS" } },
  ],
  ["qual o lucro da vale", { id: "fora_do_escopo", params: { motivo: "financeiro", ...VALE, nome: "VALE" } }],
  [
    "cotação agora da petr4",
    { id: "fora_do_escopo", params: { motivo: "tempo_real", ...PETRO, nome: "PETROBRAS", ticker: "PETR4" } },
  ],
  [
    "cotação em tempo real da vale",
    { id: "fora_do_escopo", params: { motivo: "tempo_real", ...VALE, nome: "VALE" } },
  ],
  ["a vale vai subir?", { id: "fora_do_escopo", params: { motivo: "previsao", ...VALE, nome: "VALE" } }],
  [
    "quem comprou petr4 hoje",
    {
      id: "fora_do_escopo",
      params: { motivo: "compra_venda", ...PETRO, nome: "PETROBRAS", ticker: "PETR4" },
    },
  ],
  ["qual o preço do dólar", { id: "fora_do_escopo", params: { motivo: "outros_mercados" } }],

  // desambiguação
  ["Quantas companhias o Bradesco escritura?", { escolha: ["Banco Bradesco", "Bradesco CTVM"] }],
  ["quantas empresas o itau escritura", { escolha: ["Itaú Corretora", "Itaú Unibanco"] }],
  ["Quais companhias do Novo Mercado o Itaú escritura?", { escolha: ["Itaú Corretora", "Itaú Unibanco"] }],
  ["o itau perdeu alguma companhia", { escolha: ["Itaú Corretora", "Itaú Unibanco"] }],
  ["Quem escritura o Itaú?", { escolha: ["ITAUSA", "ITAUUNIBANCO"] }],
  ["quem é a depositária do BDR da coca cola", { escolha: ["C2CA34", "COCA34"] }],

  // não entendi (sem chutar)
  ["asdfgh", "nao_entendi"],
  ["bom dia", "nao_entendi"],
  ["oi", "nao_entendi"],
  ["obrigado", "nao_entendi"],
  ["qual a capital da frança", "nao_entendi"],
  ["qual o melhor banco", "nao_entendi"],
  ["quem é o presidente da petrobras", "nao_entendi"],
  ["quantos funcionários tem a vale", "nao_entendi"],
  ["quem escritura XPTO3", "nao_entendi"],
  // Eletrobras é nome anterior da AXIA ENERGIA no FCA da CVM (desde 26/12/2026 o assistente reconhece).
  ["quem escritura a Eletrobras", { id: "escriturador_companhia", params: { cvm: "2437" } }],
  ["quem escritura a Boticário", "nao_entendi"],
  ["escriturador do magalu", { id: "escriturador_companhia", params: { cvm: "22470" } }], // apelido curado
  ["o que significa CNPJ", { id: "glossario", params: { termo: "cnpj" } }],
  ["o que é um ticker", { id: "glossario", params: { termo: "ticker" } }],
  ["o que é código de negociação", { id: "glossario", params: { termo: "ticker" } }],
  ["", "nao_entendi"],

  // lote de validação (10/12/2026): perguntas escritas depois do ajuste das regras; 42 de 50 certas na 1ª rodada
  ["quem é o escriturador das ações da gerdau", { id: "escriturador_companhia", params: { cvm: "3980" } }],
  ["GGBR4 é escriturada por qual banco", { id: "escriturador_companhia", params: { cvm: "3980" } }],
  ["escritorador da embraer", { id: "escriturador_companhia", params: { cvm: "20087" } }],
  ["quem escritura RENT3", { id: "escriturador_companhia", params: { cvm: "19739" } }],
  ["escriturador da suzano", { escolha: ["SUZANO HOLD", "SUZANO S.A."] }],
  ["qual a depositaria do bdr da disney", { id: "depositaria_bdr", params: { ticker: "DISB34" } }],
  ["quem é a depositária do META34", "nao_entendi"],
  ["a gerdau já trocou de escriturador?", { id: "historico_escrituradores", params: { cvm: "3980" } }],
  [
    "quantos bdrs o bradesco tem como depositária",
    { id: "ranking_instituicoes", params: { papel: "depositaria", instituicao: "Banco Bradesco" } },
  ],
  [
    "qual a participação do btg pactual",
    { id: "ranking_instituicoes", params: { instituicao: "BTG Pactual", papel: "escriturador" } },
  ],
  [
    "o que o btg perdeu em 2025",
    { id: "trocas_recentes", params: { ano: "2025", sentido: "perdeu", instituicao: "BTG Pactual" } },
  ],
  [
    "qual a presença da gerdau em 12 meses",
    { id: "liquidez_companhia", params: { cvm: "3980", janela: "12m" } },
  ],
  ["ticket médio do BDR da microsoft", { id: "negociacao_bdr", params: { ticker: "MSFT34" } }],
  [
    "GGBR4 em 02/12/2026",
    {
      id: "fatos_do_dia",
      params: {
        criterio: "data",
        data: "2026-12-02",
        categoria: "acoes",
        tickers: ["GGBR4"],
        cvm: "3980",
        nome: "GERDAU",
      },
    },
  ],
  ["relatório de agosto", { id: "relatorio_mensal", params: { mes: "2026-08" } }],
  [
    "quem escriturava a gerdau em 2022",
    { id: "posicao_mes_passado", params: { mes: "2022-12", papel: "escriturador", cvm: "3980" } },
  ],
  [
    "quantas companhias estão no tradicional",
    { id: "contagens", params: { dataset: "acoes", segmento: "B" } },
  ],
  [
    "quantas empresas não têm código de negociação",
    { id: "contagens", params: { dataset: "acoes", semTicker: true } },
  ],
  ["quando foi a última coleta da CVM", { id: "atualizacao_fontes", params: { fonte: "cvm" } }],
  ["o que é o relatório mensal", { id: "glossario", params: { termo: "relatorio" } }],
  ["me fala da petrobras", { id: "ficha_companhia", params: PETRO }],
  ["qual a cotação do bitcoin", { id: "fora_do_escopo", params: { motivo: "outros_mercados" } }],
  ["depositária do bdr do google", "nao_entendi"],
  ["compare petrobras e vale", "nao_entendi"],
  ["qual empresa tem mais volume", "nao_entendi"],
];

function resumo(i: Interpretacao): Esperado {
  if (i.tipo === "pedido") return i.pedido;
  if (i.tipo === "escolha") return { escolha: i.opcoes.map((o) => o.rotulo) };
  return "nao_entendi";
}

describe("conjunto dourado: perguntas isoladas", () => {
  const r = reconhecedor();

  it("tem ao menos 80 perguntas e cobre todas as consultas", () => {
    expect(DOURADO.length).toBeGreaterThanOrEqual(80);
    const ids = new Set(DOURADO.flatMap(([, e]) => (typeof e === "object" && "id" in e ? [e.id] : [])));
    expect(ids.size).toBe(16);
  });

  it.each(DOURADO)("«%s»", (pergunta, esperado) => {
    expect(resumo(interpretar(pergunta, r, CONTEXTO_VAZIO, HOJE))).toEqual(esperado);
  });

  it("«não entendi» sugere perguntas e oferece a busca pelo termo", () => {
    const i = interpretar("quem escritura a Boticário", r, CONTEXTO_VAZIO, HOJE);
    expect(i.tipo).toBe("nao_entendi");
    if (i.tipo === "nao_entendi") {
      expect(i.termo).toBe("boticario");
      expect(i.sugestoes.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("ticker inexistente: diz que não há o ticker", () => {
    const i = interpretar("quem escritura XPTO3", r, CONTEXTO_VAZIO, HOJE);
    expect(i.tipo === "nao_entendi" && i.mensagem).toContain("XPTO3");
  });
});

// ------------------------------------------------------------------------------------------- conversa
const amb = (pagina: Entidade | null = null, rota = "/"): Ambiente => ({
  reconhecedor: reconhecedor(),
  dados: dadosDoDisco,
  hoje: HOJE,
  pagina: { pagina, mesEm: null, rota },
});

/** Faz as perguntas em sequência e devolve o pedido de cada resposta (ou a escolha / "não entendi"). */
async function conversar(perguntas: string[], ambiente = amb()): Promise<Esperado[]> {
  let c: Conversa = CONVERSA_VAZIA;
  const out: Esperado[] = [];
  for (const p of perguntas) {
    const antes = c;
    c = await perguntar(c, { texto: p }, ambiente);
    const ctx: ContextoConversa = {
      ...CONTEXTO_VAZIO,
      ...ambiente.pagina,
      ultimo: antes.ultimo,
      entidade: antes.entidade,
    };
    out.push(resumo(interpretar(p, ambiente.reconhecedor, ctx, HOJE)));
  }
  return out;
}

export const SEGUIMENTOS: [string[], Esperado][] = [
  [["Quem escritura PETR4?", "e o anterior?"], { id: "historico_escrituradores", params: PETRO }],
  [["Quem escritura PETR4?", "e a VALE3?"], { id: "escriturador_companhia", params: VALE }],
  [["Quem escritura a Petrobras?", "e a liquidez?"], { id: "liquidez_companhia", params: PETRO }],
  [["Liquidez da Vale", "e em 3 meses?"], { id: "liquidez_companhia", params: { ...VALE, janela: "3m" } }],
  [["Depositária do AAPL34", "e o volume?"], { id: "negociacao_bdr", params: { ticker: "AAPL34" } }],
  [["Depositária do AAPL34", "e a MSFT34?"], { id: "depositaria_bdr", params: { ticker: "MSFT34" } }],
  [["Quem escritura a Petrobras?", "e o AAPL34?"], { id: "depositaria_bdr", params: { ticker: "AAPL34" } }],
  [["Resumo de novembro", "e outubro?"], { id: "relatorio_mensal", params: { mes: "2026-10" } }],
  [
    ["Quantas companhias o BTG escritura?", "e o Banco do Brasil?"],
    { id: "ranking_instituicoes", params: { papel: "escriturador", instituicao: "Banco do Brasil" } },
  ],
  [
    ["Quantas companhias o BTG escritura?", "e o Bradesco?"],
    { escolha: ["Banco Bradesco", "Bradesco CTVM"] },
  ],
  [
    ["Como foi o último pregão de PETR4?", "e em 01/12/2026?"],
    {
      id: "fatos_do_dia",
      params: { categoria: "acoes", tickers: ["PETR4"], ...PETRO, nome: "PETROBRAS", data: "2026-12-01" },
    },
  ],
  [
    ["Quem escritura a Taurus?", "qual o CNPJ?"],
    { id: "ficha_companhia", params: { ...TAURUS, campo: "cnpj" } },
  ],
];

describe("conjunto dourado: seguimento", () => {
  it.each(SEGUIMENTOS.map(([ps, e]) => [ps.join(" → "), ps, e] as const))(
    "%s",
    async (_, perguntas, esperado) => {
      const out = await conversar([...perguntas]);
      expect(out.at(-1)).toEqual(esperado);
    },
  );
});

export const NA_PAGINA: [Entidade, string, Esperado][] = [
  [
    { tipo: "companhia", cvm: "4170", nome: "VALE" },
    "quem escritura esta empresa?",
    { id: "escriturador_companhia", params: VALE },
  ],
  [
    { tipo: "companhia", cvm: "4170", nome: "VALE" },
    "ela já trocou de escriturador?",
    { id: "historico_escrituradores", params: VALE },
  ],
  [
    { tipo: "companhia", cvm: "4170", nome: "VALE" },
    "como foi o último pregão?",
    { id: "fatos_do_dia", params: { categoria: "acoes", tickers: ["VALE3"], ...VALE, nome: "VALE" } },
  ],
  [
    { tipo: "bdr", ticker: "AAPL34", nome: "Apple Inc." },
    "qual a depositária deste BDR?",
    { id: "depositaria_bdr", params: { ticker: "AAPL34" } },
  ],
  [
    { tipo: "bdr", ticker: "AAPL34", nome: "Apple Inc." },
    "volume em 24 meses",
    { id: "negociacao_bdr", params: { ticker: "AAPL34" } },
  ],
];

describe("conjunto dourado: contexto da página", () => {
  it.each(NA_PAGINA.map(([e, p, esp]) => [`${e.nome}: ${p}`, e, p, esp] as const))(
    "%s",
    (_, pagina, pergunta, esperado) => {
      const ctx: ContextoConversa = { ...CONTEXTO_VAZIO, pagina, rota: "/" };
      expect(resumo(interpretar(pergunta, reconhecedor(), ctx, HOJE))).toEqual(esperado);
    },
  );
});

const OUTUBRO = "2026-10";

/** Com um mês passado aberto na tela (?em=2026-10): [pergunta, esperado]. A página é a da Vale. */
export const NO_MES: [string, Esperado][] = [
  [
    "quem escritura PETR4?",
    { id: "posicao_mes_passado", params: { mes: OUTUBRO, papel: "escriturador", ...PETRO } },
  ],
  [
    "Ranking de escrituradores",
    { id: "posicao_mes_passado", params: { mes: OUTUBRO, papel: "escriturador" } },
  ],
  ["maiores depositárias", { id: "posicao_mes_passado", params: { mes: OUTUBRO, papel: "depositaria" } }],
  [
    "qual a depositária do AAPL34?",
    { id: "posicao_mes_passado", params: { mes: OUTUBRO, papel: "depositaria", ticker: "AAPL34" } },
  ],
  [
    "quem escritura esta empresa?",
    { id: "posicao_mes_passado", params: { mes: OUTUBRO, papel: "escriturador", ...VALE } },
  ],
  // a data da pergunta vale mais que a da tela
  [
    "quem escritura PETR4 em março de 2025?",
    { id: "posicao_mes_passado", params: { mes: "2025-03", papel: "escriturador", ...PETRO } },
  ],
  // liquidez, histórico, trocas e glossário não são posição: seguem sem o mês da tela
  ["Liquidez da Vale", { id: "liquidez_companhia", params: VALE }],
  ["a Petrobras já trocou de escriturador?", { id: "historico_escrituradores", params: PETRO }],
  [
    "Quais trocas de escriturador houve neste mês?",
    { id: "trocas_recentes", params: { papel: "escriturador", mes: "2026-12" } },
  ],
  ["o que é escriturador?", { id: "glossario", params: { termo: "escriturador" } }],
];

describe("conjunto dourado: mês passado aberto na tela", () => {
  const ctx: ContextoConversa = {
    ...CONTEXTO_VAZIO,
    mesEm: OUTUBRO,
    pagina: { tipo: "companhia", cvm: "4170", nome: "VALE" },
    rota: "/acoes/4170/",
  };
  it.each(NO_MES)("%s", (pergunta, esperado) => {
    expect(resumo(interpretar(pergunta, reconhecedor(), ctx, HOJE))).toEqual(esperado);
  });

  it("o mês corrente na tela não muda nada", () => {
    const hoje = { ...ctx, mesEm: "2026-12" };
    expect(resumo(interpretar("quem escritura PETR4?", reconhecedor(), hoje, HOJE))).toEqual({
      id: "escriturador_companhia",
      params: PETRO,
    });
  });
});

describe("desambiguação com contagem", () => {
  it("as opções de instituição mostram quantas companhias cada uma escritura hoje", async () => {
    const i = interpretar("Quantas companhias o Itaú escritura?", reconhecedor(), CONTEXTO_VAZIO, HOJE);
    expect(i.tipo).toBe("escolha");
    if (i.tipo !== "escolha") return;
    const { opcoes } = await comContagens(i, dadosDoDisco);
    expect(opcoes.map((o) => o.rotulo)).toEqual(["Itaú Corretora", "Itaú Unibanco"]);
    // o número é o mesmo que a resposta do ranking dá para a instituição
    for (const o of opcoes) {
      const r = await executar(
        { id: "ranking_instituicoes", params: { papel: "escriturador", instituicao: o.rotulo } },
        dadosDoDisco,
        { hoje: HOJE },
      );
      const fato = r.blocos.find((x) => x.tipo === "fato");
      expect(o.detalhe).toMatch(/^\d+ companhias?$/);
      expect(fato && "valor" in fato ? fato.valor : "").toBe(o.detalhe);
    }
  });

  it("num mês passado as opções ficam sem número, e a falha de carga não impede a escolha", async () => {
    const ctx = { ...CONTEXTO_VAZIO, mesEm: OUTUBRO };
    const passado = interpretar("Quantas companhias o Itaú escritura?", reconhecedor(), ctx, HOJE);
    if (passado.tipo !== "escolha") throw new Error(passado.tipo);
    expect((await comContagens(passado, dadosDoDisco)).opcoes.every((o) => !o.detalhe)).toBe(true);
    const hoje = interpretar("Quantas companhias o Itaú escritura?", reconhecedor(), CONTEXTO_VAZIO, HOJE);
    if (hoje.tipo !== "escolha") throw new Error(hoje.tipo);
    expect((await comContagens(hoje, falhandoEm("acoes"))).opcoes).toEqual(hoje.opcoes);
  });
});

describe("mês da tela na conversa", () => {
  const amb = (mesEm: string | null): Ambiente => ({
    reconhecedor: reconhecedor(),
    dados: dadosDoDisco,
    hoje: HOJE,
    pagina: { pagina: null, mesEm, rota: "/acoes/" },
  });
  const primeiro = (c: Conversa) => {
    const m = c.mensagens.at(-1);
    return m?.autor === "assistente" ? m.resposta.blocos[0] : null;
  };

  it("sem data na pergunta, a resposta avisa que o mês veio da tela", async () => {
    const c = await perguntar(CONVERSA_VAZIA, { texto: "Ranking de escrituradores" }, amb(OUTUBRO));
    expect(primeiro(c)).toEqual({
      tipo: "aviso",
      texto: "Posição de out/26, o mês aberto em «Ver como em».",
    });
  });

  it("com data na pergunta, sem aviso", async () => {
    const c = await perguntar(
      CONVERSA_VAZIA,
      { texto: "Ranking de escrituradores em outubro de 2026" },
      amb(OUTUBRO),
    );
    expect(primeiro(c)?.tipo).not.toBe("aviso");
  });
});
