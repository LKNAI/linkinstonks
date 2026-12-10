"use client";

// Painel e blocos de resposta do assistente no catálogo /design, com dados de exemplo (não são do site). Baixado
// sob demanda: o catálogo cabe no orçamento de 200 KB gzip por rota.
import { Blocos, CorpoResposta } from "@/components/assistente/Blocos";
import { Origem } from "@/components/assistente/Origem";
import { nova } from "@/lib/assistente/resposta";

const RESPOSTA = nova({
  consulta: "escriturador_companhia",
  frase:
    "COMPANHIA DE EXEMPLO (EXMP3 e EXMP4) tem as ações escrituradas pelo Banco Bradesco, segundo a B3 e a CVM. " +
    "No Formulário Cadastral da CVM, o Banco Bradesco consta desde 01/02/2020.",
  blocos: [
    {
      tipo: "fato",
      titulo: "COMPANHIA DE EXEMPLO · EXMP3",
      valor: "Banco Bradesco",
      marca: "Banco Bradesco",
      complemento: "segundo a B3 e a CVM",
    },
    {
      tipo: "pares",
      itens: [
        { chave: "Desde (CVM)", valor: "01/02/2020" },
        { chave: "CNPJ", valor: "00.000.000/0001-00", mono: true },
      ],
    },
    {
      tipo: "tabela",
      colunas: [
        { rotulo: "Ticker", mono: true },
        { rotulo: "Volume em 12 meses", numero: true },
      ],
      linhas: [{ celulas: ["EXMP3", "R$ 1,2 bi"] }, { celulas: ["EXMP4", "R$ 350 mi"] }],
      total: 2,
    },
    {
      tipo: "serie",
      titulo: "Volume mensal (exemplo)",
      rotulos: ["jan", "fev", "mar", "abr", "mai", "jun"],
      valores: [3, 5, 4, 8, 6, 9],
      textos: ["3", "5", "4", "8", "6", "9"],
    },
    { tipo: "aviso", texto: "Exemplo de ressalva: o dado da CVM é de outra data." },
  ],
  origem: {
    fontes: ["B3 · Empresas listadas", "CVM · Formulário Cadastral"],
    data: "2026-12-09",
    rotulo: "dados de",
  },
  verNaTela: { rotulo: "Ver a companhia", href: "/acoes/" },
  item: { tipo: "companhia", chave: "EXEMPLO-ASSISTENTE", nome: "companhia de exemplo" },
});

const ESCOLHA = nova({
  tipo: "escolha",
  blocos: [
    {
      tipo: "escolha",
      pergunta: "Qual destas instituições?",
      opcoes: [
        {
          rotulo: "Itaú Corretora",
          detalhe: "177 companhias",
          pedido: { id: "ranking_instituicoes", params: {} },
        },
        {
          rotulo: "Itaú Unibanco",
          detalhe: "8 companhias",
          pedido: { id: "ranking_instituicoes", params: {} },
        },
      ],
    },
  ],
});

export default function AssistenteDemo() {
  return (
    <div className="ds-assist">
      <p className="assist-pergunta">Quem escritura EXMP3?</p>
      <article className="assist-resposta" data-tipo="resposta">
        <CorpoResposta frase={RESPOSTA.frase} blocos={RESPOSTA.blocos} deBdr={false} aoEscolher={() => {}} />
        <Origem r={RESPOSTA} />
      </article>
      <p className="assist-pergunta">Quantas companhias o Itaú escritura?</p>
      <article className="assist-resposta" data-tipo="escolha">
        <Blocos blocos={ESCOLHA.blocos} deBdr={false} aoEscolher={() => {}} />
      </article>
      <article className="assist-resposta" data-tipo="nao_entendi">
        <p className="assist-texto">Não entendi a pergunta.</p>
        <button type="button" className="assist-chip">
          Quem escritura PETR4?
        </button>
      </article>
      <article className="assist-resposta" data-tipo="erro">
        <p className="assist-texto">
          Não foi possível carregar a lista de BDRs. A resposta não foi montada; tente de novo.
        </p>
        <button type="button" className="assist-chip">
          Tentar de novo
        </button>
      </article>
      <div className="assist-resposta assist-carregando" role="status" aria-label="Carregando (exemplo)">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}
