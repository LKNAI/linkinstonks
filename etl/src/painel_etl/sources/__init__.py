"""Um módulo por fonte, cada um com `fetch` e `parse` (seção 8 do prompt). Fases 2 e 3."""

# Fontes cuja coleta foi desativada: saem do meta.json e dos relatórios, e o site não as menciona (ADR 0012).
RETIRADAS = ("bradesco",)
# Rótulo de fonte de depositária que deixou de ser exibido; os registros antigos passam a mostrar o novo (ADR 0012).
FONTES_DEPOSITARIA_RENOMEADAS = {"Bradesco Custódia": "Curadoria manual"}
