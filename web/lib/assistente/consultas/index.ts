// Catálogo das consultas do assistente: o único lugar que liga um id à consulta.
import type { ContextoExecucao, Dados, IdConsulta, Pedido, Resposta } from "../tipos";
import type { Consulta } from "./comum";
import { atualizacaoFontes } from "./atualizacao-fontes";
import { contagens } from "./contagens";
import { depositariaBdr } from "./depositaria-bdr";
import { escrituradorCompanhia } from "./escriturador-companhia";
import { fatosDoDiaConsulta } from "./fatos-do-dia";
import { fichaCompanhia } from "./ficha-companhia";
import { foraDoEscopo } from "./fora-do-escopo";
import { glossario } from "./glossario";
import { historicoEscrituradores } from "./historico-escrituradores";
import { liquidezCompanhia } from "./liquidez-companhia";
import { listaInstituicao } from "./lista-instituicao";
import { negociacaoBdr } from "./negociacao-bdr";
import { posicaoMesPassado } from "./posicao-mes-passado";
import { rankingInstituicoes } from "./ranking-instituicoes";
import { relatorioMensal } from "./relatorio-mensal";
import { trocasRecentes } from "./trocas-recentes";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cada consulta tem os seus parâmetros
export const CATALOGO: Record<IdConsulta, Consulta<any>> = {
  escriturador_companhia: escrituradorCompanhia,
  depositaria_bdr: depositariaBdr,
  historico_escrituradores: historicoEscrituradores,
  ranking_instituicoes: rankingInstituicoes,
  lista_instituicao: listaInstituicao,
  trocas_recentes: trocasRecentes,
  liquidez_companhia: liquidezCompanhia,
  negociacao_bdr: negociacaoBdr,
  fatos_do_dia: fatosDoDiaConsulta,
  relatorio_mensal: relatorioMensal,
  posicao_mes_passado: posicaoMesPassado,
  contagens,
  atualizacao_fontes: atualizacaoFontes,
  glossario,
  ficha_companhia: fichaCompanhia,
  fora_do_escopo: foraDoEscopo,
};

/** Valida os parâmetros (zod) e executa. Parâmetro inválido é erro de programação, não do visitante. */
export async function executar(pedido: Pedido, d: Dados, ctx: ContextoExecucao): Promise<Resposta> {
  const c = CATALOGO[pedido.id];
  const params = c.params.parse(pedido.params);
  return c.executar(params, d, ctx);
}
