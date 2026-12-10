import { expect, type Page } from "@playwright/test";

export const campoDaBusca = (page: Page) => page.getByRole("combobox", { name: /Buscar companhia/ });

// Ctrl+K só funciona depois que o React assume a página. Logo após um carregamento completo (a busca abre as
// páginas de detalhe com location.assign), a primeira tecla pode chegar antes: repete até o diálogo abrir.
export async function abrirBuscaComCtrlK(page: Page) {
  await expect(async () => {
    if (!(await campoDaBusca(page).isVisible())) await page.keyboard.press("Control+k");
    await expect(campoDaBusca(page)).toBeFocused({ timeout: 1_000 });
  }).toPass();
}
