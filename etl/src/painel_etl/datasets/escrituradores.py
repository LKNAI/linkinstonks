"""Histórico de escrituradores de uma companhia a partir do FCA (seção 7.2, ajustada na Fase 0/2).

Diferenças em relação ao texto original do prompt, validadas contra o seed (427 companhias):

- Um documento pode ter MAIS DE UMA linha (o escriturador antigo com `Data_Fim_Atuacao` e o novo). O
  "atual" é a linha do documento mais recente SEM data de fim (ou, na falta, a de maior início).
- A instituição é resolvida pelo NOME antes do CNPJ (`normalize/instituicoes.py`).
- Início do atual: último `Data_Inicio_Atuacao` informado; sem data, `inicio_aproximado` = 1º ano em que aparece.
- Início do anterior: PRIMEIRA data informada; fim: última data de fim informada.
- Volta a um escriturador que já atuou (Itaú → BTG → Itaú) abre uma passagem NOVA: a linha começa depois
  do fim registrado da passagem anterior daquela instituição. Antes as duas se fundiam, com início da volta
  e fim da saída antiga (SLC Agrícola e Paranapanema, out-nov/2026). O "anterior" segue sendo a última
  instituição diferente da atual, e `n` conta instituições distintas.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from painel_etl.normalize.instituicoes import NAO_MAPEADO, Registro
from painel_etl.normalize.text import fold
from painel_etl.sources.cvm_fca import FcaRow


@dataclass
class Passagem:
    chave: str  # id da instituição, ou "?:<nome>" se não mapeada
    nome: str
    primeiro_ano: int
    ultimo_ano: int
    inicio_primeiro: str = ""
    inicio_ultimo: str = ""
    fim: str = ""
    nao_mapeado: bool = False


@dataclass
class Historico:
    atual: Passagem
    inicio: str
    inicio_aproximado: bool
    anterior: Passagem | None
    passagens: list[Passagem] = field(default_factory=list)

    @property
    def n(self) -> int:
        """Instituições distintas (uma volta ao mesmo escriturador não conta duas vezes)."""
        return len({p.chave for p in self.passagens})


def derivar(linhas: list[FcaRow], registro: Registro) -> Historico | None:
    if not linhas:
        return None
    por_doc: dict[str, list[FcaRow]] = {}
    for r in linhas:
        por_doc.setdefault(r.referencia, []).append(r)

    por_inst: dict[str, list[Passagem]] = {}  # passagens de cada instituição, na ordem em que aparecem

    def chave_de(r: FcaRow) -> tuple[str, str, bool]:
        res = registro.resolver(r.escriturador, cnpj=r.cnpj_escriturador, empresa_nome=r.empresa, empresa_cnpj=r.cnpj)
        if res.id == NAO_MAPEADO:
            return f"?:{fold(r.escriturador)}", r.escriturador.title(), True
        return res.id, registro.nome_curto(res.id), False

    def passagem_de(r: FcaRow, chave: str, nome: str, nm: bool) -> Passagem:
        lista = por_inst.setdefault(chave, [])
        for q in lista:  # linha de uma passagem já encerrada: mesmo fim, ou início dentro do período dela
            if q.fim and ((r.fim and r.fim == q.fim) or (r.inicio and q.inicio_primeiro <= r.inicio <= q.fim)):
                return q
        ultima = lista[-1] if lista else None
        if ultima and not (ultima.fim and r.inicio and r.inicio > ultima.fim):
            return ultima
        nova = Passagem(chave, nome, r.ano, r.ano, nao_mapeado=nm)  # primeira passagem, ou volta à instituição
        lista.append(nova)
        return nova

    da_linha: dict[int, Passagem] = {}
    for ref in sorted(por_doc):
        for r in sorted(por_doc[ref], key=lambda x: x.inicio):  # a linha antiga (com fim) antes da volta
            p = passagem_de(r, *chave_de(r))
            da_linha[id(r)] = p
            p.ultimo_ano = r.ano
            p.inicio_primeiro = p.inicio_primeiro or r.inicio
            p.inicio_ultimo = r.inicio or p.inicio_ultimo
            p.fim = r.fim or p.fim

    ultimo_doc = por_doc[max(por_doc)]
    candidatos = sorted(((r.fim == "", r.inicio, i) for i, r in enumerate(ultimo_doc)), reverse=True)
    atual = da_linha[id(ultimo_doc[candidatos[0][2]])]
    aproximado = not atual.inicio_ultimo
    inicio = atual.inicio_ultimo or f"{atual.primeiro_ano}-01-01"

    todas = [p for lista in por_inst.values() for p in lista]
    outros = sorted(
        (p for p in todas if p.chave != atual.chave),
        key=lambda p: (p.ultimo_ano, p.fim, p.chave),
        reverse=True,
    )
    ordem = sorted(todas, key=lambda p: (p.primeiro_ano, p.inicio_primeiro))
    return Historico(atual, inicio, aproximado, outros[0] if outros else None, ordem)
