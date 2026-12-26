// Contrato com o ETL (seção 10 do prompt). Espelha os JSON Schemas de `schemas/`; um teste garante que
// os dois não divergem. Todo dado é validado aqui no carregamento.
import * as z from "zod/mini";

// A CSP do site proíbe `eval`. Sem isto o zod v4 tenta compilar os schemas com `new Function` (JIT) e o
// navegador registra uma violação em toda página. Com ~1.700 registros o custo do modo interpretado é desprezível.
z.config({ jitless: true });

const nomeOuNulo = z.nullable(z.string());

import { CATEGORIAS_LIQUIDEZ, CLASSES, FAIXAS_TICKET, SEGMENTOS, TIPOS_BDR } from "@/lib/constantes";

export { CATEGORIAS_LIQUIDEZ, CLASSES, FAIXAS_TICKET, SEGMENTOS, TIPOS_BDR };

// MAJOR.MINOR (ADR 0008): campo novo sobe só o minor e não pode derrubar o site; mudar o major falha aqui de propósito.
const versaoSchema = z.string().check(z.regex(/^1\.[0-9]+$/));

export const acaoSchema = z.object({
  codigo_cvm: z.string(),
  pregao: z.string(),
  razao_social: z.string(),
  emissor: z.string(),
  cnpj: z.string(),
  setor: z.string(),
  indicador_mercado: z.string(),
  segmento: z.enum(SEGMENTOS),
  tickers: z.array(z.object({ ticker: z.string(), classe: z.enum(CLASSES), negociacao_desde: nomeOuNulo })),
  escriturador_b3: z.object({
    on: nomeOuNulo,
    pn: nomeOuNulo,
    bruto_on: z.string(),
    bruto_pn: z.string(),
  }),
  detalhe_b3: z.boolean(),
  escriturador_cvm: z.nullable(
    z.object({
      atual: z.string(),
      inicio: z.string(),
      inicio_aproximado: z.boolean(),
      anterior: nomeOuNulo,
      anterior_inicio: nomeOuNulo,
      anterior_fim: nomeOuNulo,
      anterior_ultimo_ano: z.nullable(z.int()),
      n_escrituradores: z.int(),
    }),
  ),
  divergente_b3_cvm: z.boolean(),
  situacao_cvm: nomeOuNulo,
  listagem: z.nullable(
    z.object({
      desde: nomeOuNulo,
      desde_incerto: z.boolean(),
      fonte_desde: z.nullable(z.enum(["CVM FCA", "B3"])),
      mercado: nomeOuNulo,
      segmento_cvm: nomeOuNulo,
      segmento_divergente: z.boolean(),
    }),
  ),
  liquidez: z.nullable(z.object({ categoria: z.enum(CATEGORIAS_LIQUIDEZ), criterio_texto: z.string() })),
  // 1.2: nomes empresariais anteriores (FCA da CVM) e apelidos de marca (curadoria com fonte)
  nomes_anteriores: z.array(z.string()),
  apelidos: z.array(z.string()),
});

export const acoesDocSchema = z.object({
  schema_version: versaoSchema,
  companhias: z.array(acaoSchema),
});

export const bdrSchema = z.object({
  ticker: z.string(),
  nome: z.string(),
  tipo: z.enum(TIPOS_BDR),
  isin: z.string(),
  depositaria: z.string(),
  fonte_depositaria: z.string(),
  categoria: z.string(),
  qualificado: z.boolean(),
  primeiro_pregao: z.nullable(z.string()),
  ultimo_pregao: z.string(),
  ultimo_preco: z.number(),
  negocios_24m: z.int(),
  negocios_mensal: z.nullable(z.array(z.int())),
  meses_negocios_suspeitos: z.array(z.string()),
  perfil: z.nullable(
    z.object({
      faixa: z.enum(FAIXAS_TICKET),
      negocios_janela: z.int(),
      ticket_medio_janela: z.nullable(z.number()),
    }),
  ),
  volume_24m: z.int(),
  volume_mensal: z.array(z.int()),
  volume_mes_parcial: z.nullable(z.int()),
});

export const fonteVolumeSchema = z.object({
  tipo: z.enum(["mensal", "diario"]),
  arquivos: z.array(z.string()),
});

export const bdrsDocSchema = z.object({
  schema_version: versaoSchema,
  meses: z.array(z.string()),
  mes_parcial: z.nullable(z.string()),
  pagina_fonte: z.string(),
  fontes_volume: z.record(z.string(), fonteVolumeSchema),
  min_negocios_mes: z.int(),
  ticket_quartis: z.record(z.string(), z.object({ bdrs: z.int(), q1: z.number(), q3: z.number() })),
  bdrs: z.array(bdrSchema),
});

const mensalLiquidezSchema = z.object({
  dias_com_negocio: z.array(z.int()),
  negocios: z.array(z.int()),
  presenca: z.array(z.nullable(z.number())),
  quantidade: z.array(z.int()),
  ticket_medio: z.array(z.nullable(z.number())),
  volume: z.array(z.int()),
  volume_fracionario: z.array(z.int()),
  volume_medio_diario: z.array(z.int()),
});

const agregadoLiquidezSchema = z.object({
  dias_com_negocio: z.int(),
  negocios: z.int(),
  pregoes: z.int(),
  presenca: z.nullable(z.number()),
  quantidade: z.int(),
  ticket_medio: z.nullable(z.number()),
  volume: z.int(),
  volume_fracionario: z.int(),
  volume_medio_diario: z.int(),
});

const liquidezComum = {
  agregados: z.object({
    "3m": agregadoLiquidezSchema,
    "6m": agregadoLiquidezSchema,
    "12m": agregadoLiquidezSchema,
  }),
  codigo_cvm: z.string(),
  mensal: mensalLiquidezSchema,
  meses_negocios_suspeitos: z.array(z.string()),
  ultimo_pregao: nomeOuNulo,
  ultimo_preco: z.nullable(z.number()),
  volume_mes_parcial: z.nullable(z.int()),
};

const janelaResumoSchema = z.object({
  dias_com_negocio: z.int(),
  negocios: z.int(),
  pregoes: z.int(),
  presenca: z.nullable(z.number()),
  ticket_medio: z.nullable(z.number()),
  volume: z.int(),
});

export const volumeCompanhiaSchema = z.object({
  agregados: z.object({ "3m": janelaResumoSchema, "6m": janelaResumoSchema, "12m": janelaResumoSchema }),
  codigo_cvm: z.string(),
  meses_negocios_suspeitos: z.array(z.string()),
  negocios_24m: z.int(),
  pregao: z.string(),
  ticker_principal: nomeOuNulo,
  tickers: z.array(z.string()),
  ultimo_pregao: nomeOuNulo,
  volume_24m: z.int(),
  volume_mensal: z.array(z.int()),
  volume_mes_parcial: z.nullable(z.int()),
});

export const acoesResumoDocSchema = z.object({
  schema_version: versaoSchema,
  meses: z.array(z.string()),
  mes_parcial: z.nullable(z.string()),
  pregoes_mes: z.array(z.int()),
  pagina_fonte: z.string(),
  fontes_volume: z.record(z.string(), fonteVolumeSchema),
  nao_atribuido: z.object({ tickers: z.int(), volume_mensal: z.array(z.int()) }),
  companhias: z.array(volumeCompanhiaSchema),
});

export const acoesLiquidezDocSchema = z.object({
  schema_version: versaoSchema,
  meses: z.array(z.string()),
  mes_parcial: z.nullable(z.string()),
  pregoes_mes: z.array(z.int()),
  pagina_fonte: z.string(),
  fontes_volume: z.record(z.string(), fonteVolumeSchema),
  nao_atribuido: z.object({ tickers: z.int(), volume_mensal: z.array(z.int()) }),
  companhias: z.array(
    z.object({
      ...liquidezComum,
      pregao: z.string(),
      ticker_principal: nomeOuNulo,
      tickers: z.array(z.string()),
    }),
  ),
  tickers: z.array(z.object({ ...liquidezComum, historico: z.boolean(), ticker: z.string() })),
});

export const segmentosDocSchema = z.object({
  schema_version: versaoSchema,
  companhias: z.record(
    z.string(),
    z.array(
      z.object({
        segmento: z.string(),
        desde: z.string(),
        data_aproximada: z.literal(true),
        fonte: z.literal("CVM FCA"),
      }),
    ),
  ),
});

export const metaSchema = z.object({
  schema_version: versaoSchema,
  datasets: z.record(z.string(), z.object({ atualizado_em: z.string(), contagem: z.int() })),
  fontes: z.record(
    z.string(),
    z.object({
      status: z.enum(["ok", "desatualizado", "erro"]),
      ultimo_sucesso: z.nullable(z.string()),
      contagem: z.optional(z.int()),
      ultimo_pregao: z.optional(z.string()),
      mensagem: z.optional(z.string()),
    }),
  ),
});

export const eventoSchema = z.object({
  data: z.string(),
  dataset: z.enum(["acoes", "bdrs"]),
  tipo: z.string(),
  chave: z.string(),
  de: nomeOuNulo,
  para: nomeOuNulo,
  fonte: z.string(),
});

export const eventosDocSchema = z.object({
  schema_version: versaoSchema,
  eventos: z.array(eventoSchema),
});

export type Acao = z.infer<typeof acaoSchema>;
export type Bdr = z.infer<typeof bdrSchema>;
export type VolumeCompanhia = z.infer<typeof volumeCompanhiaSchema>;
export type LiquidezCompanhia = z.infer<typeof acoesLiquidezDocSchema>["companhias"][number];
export type TrechoSegmento = z.infer<typeof segmentosDocSchema>["companhias"][string][number];
export type CategoriaLiquidez = (typeof CATEGORIAS_LIQUIDEZ)[number];
export type FaixaTicket = (typeof FAIXAS_TICKET)[number];
export type Meta = z.infer<typeof metaSchema>;
export type Evento = z.infer<typeof eventoSchema>;

export const passagemSchema = z.object({
  instituicao: z.string(),
  inicio: nomeOuNulo,
  inicio_aproximado: z.boolean(),
  fim: nomeOuNulo,
  primeiro_ano: z.int(),
  ultimo_ano: z.int(),
  fonte: z.string(),
});

export const historicoDocSchema = z.object({
  schema_version: versaoSchema,
  companhias: z.record(z.string(), z.array(passagemSchema)),
});

export type Passagem = z.infer<typeof passagemSchema>;

// Instituições (config/instituicoes.yaml): papéis e aliases, usados pelo assistente para reconhecer nomes.
export const instituicaoSchema = z.object({
  id: z.string(),
  nome: z.string(),
  nome_curto: z.string(),
  cor: z.string(),
  cor_depositaria: nomeOuNulo,
  papeis: z.array(z.enum(["escriturador", "depositaria"])),
  cnpjs: z.array(z.string()),
  aliases: z.optional(z.array(z.string())),
});

export const instituicoesDocSchema = z.object({
  schema_version: versaoSchema,
  instituicoes: z.array(instituicaoSchema),
});

export type Instituicao = z.infer<typeof instituicaoSchema>;

// Relatório mensal (lido na build) e posição compacta de um mês passado (lida sob demanda).
export const relatorioSchema = z.object({
  schema_version: versaoSchema,
  mes: z.string(),
  titulo: z.string(),
  resumo: z.object({
    companhias: z.int(),
    bdrs: z.int(),
    volume_acoes: z.int(),
    volume_acoes_anterior: z.int(),
    volume_bdrs: z.int(),
    volume_bdrs_anterior: z.int(),
  }),
  secoes: z.array(
    z.object({
      id: z.string(),
      titulo: z.string(),
      vazio: z.string(),
      itens: z.array(z.object({ texto: z.string(), href: nomeOuNulo })),
    }),
  ),
});
export type Relatorio = z.infer<typeof relatorioSchema>;

export const snapshotAcoesSchema = z.object({
  schema_version: versaoSchema,
  mes: z.string(),
  reconstituido: z.boolean(),
  coletado_em: nomeOuNulo,
  companhias: z.array(
    z.object({
      codigo_cvm: z.string(),
      pregao: z.string(),
      razao_social: z.string(),
      emissor: z.string(),
      cnpj: z.string(),
      setor: z.string(),
      segmento: z.enum(SEGMENTOS),
      tickers: z.array(z.object({ ticker: z.string(), classe: z.enum(CLASSES) })),
      // 1.1: liquidez no mês (item 3), calculada com as janelas terminando nele
      liquidez: z.optional(acaoSchema.shape.liquidez),
      escriturador: nomeOuNulo,
      escriturador_cvm: z.nullable(
        z.object({
          atual: z.string(),
          inicio: z.string(),
          inicio_aproximado: z.boolean(),
          anterior: nomeOuNulo,
          anterior_inicio: nomeOuNulo,
          anterior_fim: nomeOuNulo,
        }),
      ),
    }),
  ),
});

export const snapshotBdrsSchema = z.object({
  schema_version: versaoSchema,
  mes: z.string(),
  reconstituido: z.boolean(),
  coletado_em: nomeOuNulo,
  meses: z.array(z.string()),
  // 1.1: faixa de ticket no mês (item 3)
  min_negocios_mes: z.optional(z.int()),
  ticket_quartis: z.optional(bdrsDocSchema.shape.ticket_quartis),
  bdrs: z.array(
    z.object({
      ticker: z.string(),
      nome: z.string(),
      perfil: z.optional(bdrSchema.shape.perfil),
      tipo: z.enum(TIPOS_BDR),
      isin: z.string(),
      depositaria: z.string(),
      fonte_depositaria: z.string(),
      categoria: z.string(),
      qualificado: z.boolean(),
      primeiro_pregao: nomeOuNulo,
      ultimo_pregao: z.string(),
      ultimo_preco: z.number(),
      negocios_24m: z.int(),
      volume_24m: z.int(),
      volume_mensal: z.array(z.int()),
    }),
  ),
});

// Fatos do dia (ADR 0013): data/public/pregoes/{acoes,bdrs}/indice.json e AAAA-MM.json.
export const pregoesIndiceSchema = z.object({
  schema_version: versaoSchema,
  desde: z.string(),
  ultimo_pregao: z.string(),
  meses: z.array(z.string()),
  limite_salto_abertura: z.number(),
  pagina_fonte: z.string(),
});

const precoOuNulo = z.nullable(z.number());

export const pregoesMesSchema = z.object({
  schema_version: versaoSchema,
  mes: z.string(),
  fonte: z.enum(["mensal", "diario"]),
  colunas: z.array(z.string()),
  pregoes: z.array(z.string()),
  tickers: z.record(
    z.string(),
    z.object({
      anterior: z.nullable(z.tuple([z.string(), z.number()])),
      // data, abertura, máxima, mínima, fechamento, volume (R$), negócios; preços nulos em dia só no fracionário
      dias: z.array(
        z.tuple([z.string(), precoOuNulo, precoOuNulo, precoOuNulo, precoOuNulo, z.int(), z.int()]),
      ),
    }),
  ),
});

export type PregoesIndice = z.infer<typeof pregoesIndiceSchema>;
export type PregoesMes = z.infer<typeof pregoesMesSchema>;
