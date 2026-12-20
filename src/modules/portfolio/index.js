// src/modules/portfolio/index.js
import { computePortfolioSummary } from "../../core/math.js";
import { exportPositionsToCsv, exportStateToJson, parseOperationsCsv } from "../../core/storage.js";
import { renderPortfolioView } from "./view.js";

let chartInstance = null;

export function mountPortfolioModule(container, state, ui, onStateChange, onReset) {
  const priceHistory = state.priceHistory || {};
  const summary = computePortfolioSummary(state.positions, state.assets, priceHistory);
  renderPortfolioView(container, summary, ui, state.assets, state.positions);

  drawChart(summary.timeline, ui);

  container.querySelectorAll("[data-range]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.range = btn.dataset.range;
      mountPortfolioModule(container, state, ui, onStateChange, onReset);
    });
  });

  container.querySelectorAll("[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.mode = btn.dataset.mode;
      mountPortfolioModule(container, state, ui, onStateChange, onReset);
    });
  });

  const form = container.querySelector("#addTxForm");
  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const asset = String(fd.get("asset"));
      const meta = state.assets.find((a) => a.id === asset);
      state.positions.push({
        date: String(fd.get("date")),
        asset,
        type: fd.get("type") === "VENTE" ? "VENTE" : "ACHAT",
        qty: Math.max(0.0001, Number(fd.get("qty")) || 0),
        price: Math.max(0.0001, Number(fd.get("price")) || 0),
        fx: meta?.fxToEur ?? 1,
        fee: Math.max(0, Number(fd.get("fee")) || 0)
      });
      onStateChange();
    });
  }

  const csvInput = container.querySelector("#csvOpsInput");
  if (csvInput) {
    csvInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const imported = parseOperationsCsv(String(reader.result || ""), state.assets);
        if (imported.length) {
          state.positions.push(...imported);
          onStateChange();
        }
      };
      reader.readAsText(file);
    });
  }

  // Édition directe des frais (toujours en EUR)
  container.querySelectorAll("[data-edit-fee]").forEach((input) => {
    input.addEventListener("change", (e) => {
      const idx = Number(e.target.dataset.editFee);
      if (!state.positions[idx]) return;
      state.positions[idx].fee = Math.max(0, Number(e.target.value) || 0);
      onStateChange();
    });
  });

  // Suppression d'une opération
  container.querySelectorAll("[data-del-tx]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const idx = Number(e.target.dataset.delTx);
      if (idx < 0 || idx >= state.positions.length) return;
      state.positions.splice(idx, 1);
      onStateChange();
    });
  });

  // Reset du journal vers l'état initial
  container.querySelector("#btnResetJournal")?.addEventListener("click", () => {
    if (typeof onReset === "function") onReset();
  });

  // Exports & déclencheur import CSV
  container.querySelector("#btnExportOpsCsv")?.addEventListener("click", () => {
    exportPositionsToCsv(state.positions);
  });
  container.querySelector("#btnExportStateJson")?.addEventListener("click", () => {
    exportStateToJson(state);
  });
  container.querySelector("#btnImportCsvTrigger")?.addEventListener("click", () => {
    container.querySelector("#csvOpsInput")?.click();
  });
}

function filterByRange(timeline, range) {
  if (!timeline.length || range === "All") return timeline;
  const last = new Date(`${timeline[timeline.length - 1].date}T00:00:00Z`);
  const cutoff = new Date(last);
  if (range === "YTD") cutoff.setUTCMonth(0, 1);
  else if (range === "1A") cutoff.setUTCFullYear(last.getUTCFullYear() - 1);
  else if (range === "1M") cutoff.setUTCMonth(last.getUTCMonth() - 1);
  else if (range === "1S") cutoff.setUTCDate(last.getUTCDate() - 7);

  const cutoffIso = cutoff.toISOString().slice(0, 10);
  const filtered = timeline.filter((pt) => pt.date >= cutoffIso);
  return filtered.length ? filtered : timeline;
}

function drawChart(timeline, ui) {
  const canvas = document.getElementById("pfLineChart");
  if (!canvas || !window.Chart) return;
  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }

  const points = filterByRange(timeline, ui.range);
  const styles = getComputedStyle(document.documentElement);
  const accent = styles.getPropertyValue("--accent").trim() || "#2563eb";
  const muted = styles.getPropertyValue("--text-muted").trim() || "#64748b";
  const border = styles.getPropertyValue("--border").trim() || "#e5e7eb";

  chartInstance = new window.Chart(canvas.getContext("2d"), {
    type: "line",
    data: {
      labels: points.map((p) => p.date),
      datasets: [
        {
          label: ui.mode === "pnl" ? "Profit / perte (EUR)" : "Valeur (EUR)",
          data: points.map((p) => (ui.mode === "pnl" ? p.pnlEur : p.valueEur)),
          borderColor: accent,
          backgroundColor: "rgba(37, 99, 235, 0.08)",
          fill: true,
          borderWidth: 2.5,
          pointRadius: points.length > 60 ? 0 : 2,
          tension: 0.15
        },
        {
          label: "Capital investi (EUR)",
          data: points.map((p) => p.investedEur),
          borderColor: muted,
          backgroundColor: "transparent",
          fill: false,
          borderDash: [5, 5],
          borderWidth: 1.5,
          pointRadius: 0,
          tension: 0.15
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            usePointStyle: true,
            pointStyle: "line",
            boxWidth: 24
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: muted,
            autoSkip: true,
            maxTicksLimit: 10
          }
        },
        y: {
          grid: { color: border },
          ticks: { color: muted }
        }
      }
    }
  });
}
