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
import {
  entidadeDaRota,
  mesDaTela,
  prepararReconhecedor,
  type Reconhecedor,
} from "@/lib/assistente/entidades";
import { dadosDoNavegador } from "@/lib/assistente/navegador";
import { sugestoesDaRota } from "@/lib/assistente/sugestoes";
import { hojeEmBrasilia } from "@/lib/stale";
import { CorpoResposta } from "./Blocos";
import { Origem } from "./Origem";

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

const FOCAVEIS =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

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
  const [rec, setRec] = useState<Reconhecedor | null>(null);
  const painel = useRef<HTMLElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const fim = useRef<HTMLDivElement>(null);
  const titulo = useId();

  useEffect(() => {
    carregarReconhecedor().then(setRec, () => setFalhaIndice(true));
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
    // O campo cresce com o texto até 3 linhas (o limite fica no CSS) e depois rola.
    const c = campo.current;
    if (!c) return;
    c.style.height = "auto";
    c.style.height = `${c.scrollHeight}px`;
  }, [texto]);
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
        setRec(r);
        setFalhaIndice(false);
        const nova = await perguntar(conversa, entrada, {
          reconhecedor: r,
          dados: dadosDoNavegador,
          hoje: hojeEmBrasilia(),
          // A companhia ou o BDR da página aberta e o mês do "Ver como em" entram como contexto da pergunta.
          pagina: { pagina: entidadeDaRota(rota, r), mesEm: mesDaTela(window.location.search), rota },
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

  const aoEnviar = (e?: FormEvent) => {
    e?.preventDefault();
    const t = texto.trim();
    if (!t || pendente) return;
    setTexto("");
    void enviar({ texto: t });
  };

  // Enter envia; Shift+Enter quebra a linha. Durante a composição de acentos (IME), Enter não envia.
  const teclasDoCampo = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      aoEnviar();
    }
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
        data-entrada={focar ? "" : undefined}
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
                {sugestoesDaRota({ rota, pagina: rec ? entidadeDaRota(rota, rec) : null }).map((s) => (
                  <li key={s}>
                    <button type="button" className="assist-chip" onClick={() => sugerir(s)}>
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="assist-nota">
                Responde só com dados públicos da B3 e da CVM publicados no linkinstonks. Não é recomendação
                de investimento. A conversa fica neste navegador e some ao fechar a aba.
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
                <CorpoResposta
                  frase={m.resposta.frase}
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
          <textarea
            ref={campo}
            rows={1}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={teclasDoCampo}
            aria-label="Pergunte sobre os dados"
            aria-describedby={`${titulo}-dica`}
            placeholder="Ex.: quem escritura PETR4?"
            maxLength={200}
            autoComplete="off"
            enterKeyHint="send"
          />
          <span id={`${titulo}-dica`} className="sr-only">
            Enter envia; Shift+Enter quebra a linha.
          </span>
          <button type="submit" className="assist-enviar" disabled={!texto.trim() || !!pendente}>
            <SendHorizontal size={16} strokeWidth={1.5} aria-hidden />
            Enviar
          </button>
        </form>
      </section>
    </>
  );
}
