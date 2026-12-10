"use client";

// Painel do assistente de perguntas (baixado na primeira abertura). A partir de 1280 px empurra a página; de 641 a
// 1279 px fica sobre ela, sem véu e sem prender o foco; até 640 px vira um sheet de tela cheia, modal.
// Nada sai do navegador: a pergunta é interpretada aqui e a conversa fica em sessionStorage.
import { RotateCcw, Search, SendHorizontal, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  CONVERSA_VAZIA,
  gravarConversa,
  lerConversa,
  perguntar,
  type Conversa,
  type Entrada,
} from "@/lib/assistente/conversa";
import { prepararReconhecedor, type Reconhecedor } from "@/lib/assistente/entidades";
import { dadosDoNavegador } from "@/lib/assistente/navegador";
import { dataLegivel } from "@/lib/assistente/resposta";
import { sugestoesDaRota } from "@/lib/assistente/sugestoes";
import type { Resposta } from "@/lib/assistente/tipos";
import { hojeEmBrasilia } from "@/lib/stale";
import { Blocos, LinkDoSite } from "./Blocos";

const armazenamento = () => {
  try {
    return sessionStorage;
  } catch {
    return null;
  }
};

let reconhecedor: Promise<Reconhecedor> | null = null;
function carregarReconhecedor(): Promise<Reconhecedor> {
  reconhecedor ??= Promise.all([dadosDoNavegador.busca(), dadosDoNavegador.instituicoes()]).then(([b, i]) =>
    prepararReconhecedor(b, i),
  );
  reconhecedor.catch(() => (reconhecedor = null));
  return reconhecedor;
}

function useMidia(consulta: string): boolean {
  const [casa, setCasa] = useState(() => window.matchMedia(consulta).matches);
  useEffect(() => {
    const m = window.matchMedia(consulta);
    const mudou = () => setCasa(m.matches);
    m.addEventListener("change", mudou);
    return () => m.removeEventListener("change", mudou);
  }, [consulta]);
  return casa;
}

const FOCAVEIS = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

function Origem({ r }: { r: Resposta }) {
  if (!r.origem && !r.verNaTela) return null;
  const o = r.origem;
  const fontes = o
    ? o.fontes.length > 1
      ? `${o.fontes.slice(0, -1).join(", ")} e ${o.fontes.at(-1)}`
      : (o.fontes[0] ?? "")
    : "";
  return (
    <footer className="assist-origem">
      {o ? (
        <p>
          Fonte: {fontes}
          {o.data ? ` · ${o.rotulo} ${dataLegivel(o.data)}` : ""}
        </p>
      ) : null}
      {r.verNaTela ? (
        <LinkDoSite href={r.verNaTela.href} className="assist-ver">
          {r.verNaTela.rotulo}
        </LinkDoSite>
      ) : null}
    </footer>
  );
}

export default function PainelAssistente({
  id,
  focar,
  aoFechar,
}: {
  id: string;
  /** Aberto agora pelo visitante (e não restaurado depois de recarregar a página): o foco vai para o campo. */
  focar: boolean;
  aoFechar: () => void;
}) {
  const rota = usePathname();
  const modal = useMidia("(max-width: 640px)");
  const [conversa, setConversa] = useState<Conversa>(() => lerConversa(armazenamento()));
  const [pendente, setPendente] = useState<string | null>(null);
  const [falhaIndice, setFalhaIndice] = useState(false);
  const [texto, setTexto] = useState("");
  const painel = useRef<HTMLElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const fim = useRef<HTMLDivElement>(null);
  const titulo = useId();

  useEffect(() => {
    carregarReconhecedor().catch(() => setFalhaIndice(true));
    if (focar) campo.current?.focus();
    const focarCampo = () => campo.current?.focus();
    window.addEventListener("linkinstonks:focar-assistente", focarCampo);
    document.body.dataset.assistente = "aberto";
    return () => {
      window.removeEventListener("linkinstonks:focar-assistente", focarCampo);
      delete document.body.dataset.assistente;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na montagem
  }, []);

  useEffect(() => {
    if (!modal) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = antes;
    };
  }, [modal]);

  useEffect(() => {
    gravarConversa(armazenamento(), conversa);
  }, [conversa]);
  useEffect(() => {
    // Com chaves: nos navegadores novos, scrollIntoView devolve uma Promise, que o React tomaria por limpeza.
    void fim.current?.scrollIntoView({ block: "end" });
  }, [conversa.mensagens.length, pendente]);

  const enviar = useCallback(
    async (entrada: Entrada) => {
      const rotulo = "texto" in entrada ? entrada.texto.trim() : entrada.rotulo;
      if (!rotulo || pendente) return;
      setPendente(rotulo);
      try {
        const r = await carregarReconhecedor();
        setFalhaIndice(false);
        const nova = await perguntar(conversa, entrada, {
          reconhecedor: r,
          dados: dadosDoNavegador,
          hoje: hojeEmBrasilia(),
          pagina: { pagina: null, mesEm: null, rota },
        });
        setConversa(nova);
      } catch {
        setFalhaIndice(true);
      } finally {
        setPendente(null);
      }
    },
    [conversa, pendente, rota],
  );

  const aoEnviar = (e: FormEvent) => {
    e.preventDefault();
    const t = texto.trim();
    if (!t) return;
    setTexto("");
    void enviar({ texto: t });
  };

  const teclas = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      aoFechar();
    } else if (e.key === "Tab" && modal && painel.current) {
      // No celular o sheet é modal: o foco circula dentro dele.
      const f = [...painel.current.querySelectorAll<HTMLElement>(FOCAVEIS)];
      if (!f.length) return;
      const [primeiro, ultimo] = [f[0], f[f.length - 1]];
      if (e.shiftKey && document.activeElement === primeiro) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primeiro.focus();
      }
    }
  };

  const sugerir = (s: string) => void enviar({ texto: s });
  const vazio = !conversa.mensagens.length && !pendente;

  return (
    <>
      {modal ? <div className="assist-veu" aria-hidden /> : null}
      <section
        ref={painel}
        id={id}
        className="assist"
        role="dialog"
        aria-modal={modal}
        aria-labelledby={titulo}
        onKeyDown={teclas}
      >
        <header className="assist-cab">
          <div>
            <h2 id={titulo}>Assistente</h2>
            <p>Responde com os dados publicados no linkinstonks</p>
          </div>
          <button
            type="button"
            className="assist-icone"
            onClick={() => setConversa(CONVERSA_VAZIA)}
            disabled={vazio}
            aria-label="Nova conversa"
            title="Nova conversa"
          >
            <RotateCcw size={16} strokeWidth={1.5} aria-hidden />
          </button>
          <button
            type="button"
            className="assist-icone"
            onClick={aoFechar}
            aria-label="Fechar o assistente"
            title="Fechar (Esc)"
          >
            <X size={20} strokeWidth={1.5} aria-hidden />
          </button>
        </header>

        <div
          className="assist-corpo"
          role="log"
          aria-live="polite"
          aria-relevant="additions"
          aria-busy={!!pendente}
        >
          {vazio ? (
            <div className="assist-vazio">
              <p className="assist-vazio-titulo">Pergunte sobre os dados</p>
              <ul className="assist-sugestoes" aria-label="Perguntas sugeridas">
                {sugestoesDaRota({ rota, pagina: null }).map((s) => (
                  <li key={s}>
                    <button type="button" className="assist-chip" onClick={() => sugerir(s)}>
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="assist-nota">
                Responde só com os dados públicos da B3 e da CVM que o site publica, sem recomendação de
                investimento. A conversa fica neste navegador e some ao fechar a aba.
              </p>
            </div>
          ) : null}

          {conversa.mensagens.map((m) =>
            m.autor === "pessoa" ? (
              <p key={m.id} className="assist-pergunta">
                {m.texto}
              </p>
            ) : (
              <article key={m.id} className="assist-resposta" data-tipo={m.resposta.tipo}>
                <Blocos
                  blocos={m.resposta.blocos}
                  deBdr={
                    m.resposta.consulta === "depositaria_bdr" ||
                    !!m.resposta.verNaTela?.href.startsWith("/bdrs")
                  }
                  aoEscolher={(o) => void enviar({ pedido: o.pedido, rotulo: o.rotulo })}
                />
                <Origem r={m.resposta} />
                {m.resposta.repetir ? (
                  <button
                    type="button"
                    className="assist-chip"
                    onClick={() => void enviar({ pedido: m.resposta.repetir!, rotulo: "Tentar de novo" })}
                  >
                    Tentar de novo
                  </button>
                ) : null}
                {m.resposta.termoBusca ? (
                  <button
                    type="button"
                    className="assist-chip"
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent("linkinstonks:buscar", { detail: m.resposta.termoBusca }),
                      )
                    }
                  >
                    <Search size={16} strokeWidth={1.5} aria-hidden /> Buscar «{m.resposta.termoBusca}»
                  </button>
                ) : null}
                {m.resposta.sugestoes.length ? (
                  <ul className="assist-sugestoes" aria-label="Perguntas sugeridas">
                    {m.resposta.sugestoes.map((s) => (
                      <li key={s}>
                        <button type="button" className="assist-chip" onClick={() => sugerir(s)}>
                          {s}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            ),
          )}

          {pendente ? (
            <>
              <p className="assist-pergunta">{pendente}</p>
              <div className="assist-resposta assist-carregando" role="status">
                <span className="sr-only">Montando a resposta…</span>
                <span />
                <span />
                <span />
              </div>
            </>
          ) : null}

          {falhaIndice && !pendente ? (
            <p className="assist-aviso" role="alert">
              Não foi possível carregar o índice de nomes. Verifique a conexão e envie a pergunta de novo.
            </p>
          ) : null}
          <div ref={fim} />
        </div>

        <form className="assist-form" onSubmit={aoEnviar}>
          <input
            ref={campo}
            type="text"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            aria-label="Pergunte sobre os dados"
            placeholder="Ex.: quem escritura PETR4?"
            maxLength={200}
            autoComplete="off"
            enterKeyHint="send"
          />
          <button
            type="submit"
            className="assist-enviar"
            disabled={!texto.trim() || !!pendente}
            aria-label="Enviar"
          >
            <SendHorizontal size={16} strokeWidth={1.5} aria-hidden />
          </button>
        </form>
      </section>
    </>
  );
}
