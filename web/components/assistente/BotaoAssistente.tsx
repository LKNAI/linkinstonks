"use client";

// Botão "Perguntar" do cabeçalho e atalho Alt+P. O painel e o motor do assistente só são baixados na primeira
// abertura; o estado "aberto" fica em sessionStorage, para o painel seguir aberto ao trocar de página.
import { MessageCircleQuestion } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { gravarAberto, lerAberto } from "@/lib/assistente/aberto";

const Painel = lazy(() => import("./PainelAssistente"));

export const ID_PAINEL = "assistente-painel";

const emCampo = (el: EventTarget | null) => {
  const h = el as HTMLElement | null;
  return (
    !!h &&
    (h.tagName === "INPUT" || h.tagName === "TEXTAREA" || h.tagName === "SELECT" || h.isContentEditable)
  );
};

/** "fechado" · "aberto" pelo visitante (o foco vai para o campo) · "restaurado" ao recarregar (o foco fica onde está). */
type Estado = "fechado" | "aberto" | "restaurado";

export function BotaoAssistente() {
  const [estado, setEstado] = useState<Estado>("fechado");
  const botao = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Depois da hidratação: o HTML estático sai sempre com o painel fechado.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage só existe no navegador
    if (lerAberto()) setEstado("restaurado");
  }, []);

  const abrir = useCallback(() => {
    gravarAberto(true);
    setEstado("aberto");
    window.dispatchEvent(new Event("linkinstonks:focar-assistente"));
  }, []);
  const fechar = useCallback(() => {
    gravarAberto(false);
    setEstado("fechado");
    botao.current?.focus();
  }, []);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      // event.code: no Mac, Option+P digita "π".
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === "KeyP" && !emCampo(e.target)) {
        e.preventDefault();
        abrir();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [abrir]);

  const aberto = estado !== "fechado";
  return (
    <>
      <button
        ref={botao}
        type="button"
        className="busca-botao"
        onClick={aberto ? fechar : abrir}
        aria-expanded={aberto}
        aria-controls={aberto ? ID_PAINEL : undefined}
        aria-keyshortcuts="Alt+P"
      >
        <MessageCircleQuestion size={16} strokeWidth={1.5} aria-hidden />
        <span>Perguntar</span>
        <kbd aria-hidden>Alt P</kbd>
      </button>
      {aberto ? (
        <Suspense fallback={null}>
          <Painel id={ID_PAINEL} focar={estado === "aberto"} aoFechar={fechar} />
        </Suspense>
      ) : null}
    </>
  );
}
