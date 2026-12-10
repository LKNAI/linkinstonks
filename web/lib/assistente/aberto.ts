// Estado "painel aberto" do assistente, em sessionStorage: o painel segue aberto ao trocar de página, inclusive
// nas que recarregam por inteiro. Módulo mínimo, porque entra no JS inicial junto com o botão.
export const CHAVE_ABERTO = "painelb3:assistente:aberto:v1";

export function lerAberto(): boolean {
  try {
    return sessionStorage.getItem(CHAVE_ABERTO) === "1";
  } catch {
    return false;
  }
}

export function gravarAberto(aberto: boolean): void {
  try {
    if (aberto) sessionStorage.setItem(CHAVE_ABERTO, "1");
    else sessionStorage.removeItem(CHAVE_ABERTO);
  } catch {
    // sem armazenamento: o painel só não reabre sozinho
  }
}
