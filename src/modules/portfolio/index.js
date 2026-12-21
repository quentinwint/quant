// src/modules/portfolio/index.js
import { computePortfolioSummary } from "../../core/math.js";
import { exportPositionsToCsv, exportStateToJson, parseOperationsCsv } from "../../core/storage.js";
import { renderAssetModal, renderPortfolioView } from "./view.js";

let chartInstance = null;
let assetModalChart = null;

export function mountPortfolioModule(
  container,
  state,
  ui,
  onStateChange,
  onReset,
  onRefreshPrices,
  meta = {}
) {
  const priceHistory = state.priceHistory || {};
  const fxHistory = state.fxHistory || {};
  const summary = computePortfolioSummary(state.positions, state.assets, priceHistory, fxHistory);
  renderPortfolioView(container, summary, ui, state.assets, state.positions, meta);

  drawChart(summary.timeline, ui);

  container.querySelectorAll("[data-range]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.range = btn.dataset.range;
      mountPortfolioModule(container, state, ui, onStateChange, onReset, onRefreshPrices, meta);
    });
  });

  container.querySelectorAll("[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.mode = btn.dataset.mode;
      mountPortfolioModule(container, state, ui, onStateChange, onReset, onRefreshPrices, meta);
    });
  });

  container.querySelector("#btnRefreshPrices")?.addEventListener("click", () => {
    if (typeof onRefreshPrices === "function") onRefreshPrices();
  });

  const openAssetModal = (assetId) => {
    const holding = summary.holdings.find((h) => h.id === assetId);
    if (!holding) return;
    const host = container.querySelector("#assetModalHost");
    if (!host) return;

    state.manualOverrides = state.manualOverrides || {};
    host.innerHTML = renderAssetModal(
      holding,
      state.priceHistory,
      state.manualOverrides[assetId],
      ui
    );

    const series = state.priceHistory?.[assetId] || {};
    const entries = Object.entries(series).sort((a, b) => a[0].localeCompare(b[0])).slice(-90);
    const canvas = host.querySelector("#assetDetailChart");
    if (assetModalChart) {
      assetModalChart.destroy();
      assetModalChart = null;
    }
    if (canvas && window.Chart && entries.length) {
      assetModalChart = new window.Chart(canvas.getContext("2d"), {
        type: "line",
        data: {
          labels: entries.map(([d]) => d),
          datasets: [
            {
              label: `Cours (${holding.currency})`,
              data: entries.map(([, px]) => Number(px)),
              borderColor: "#2563eb",
              borderWidth: 2,
              pointRadius: 0,
              tension: 0.12
            },
            {
              label: "PRU",
              data: entries.map(() => holding.pruNative),
              borderColor: "#64748b",
              borderDash: [4, 4],
              borderWidth: 1.5,
              pointRadius: 0
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: { position: "bottom", labels: { usePointStyle: true, pointStyle: "line" } }
          },
          scales: {
            x: { grid: { display: false }, ticks: { maxTicksLimit: 5 } },
            y: { position: "right" }
          }
        }
      });
    }

    const close = () => {
      if (assetModalChart) {
        assetModalChart.destroy();
        assetModalChart = null;
      }
      host.innerHTML = "";
    };

    host.querySelector("#btnCloseAssetModal")?.addEventListener("click", close);
    host.querySelector("#assetModalBackdrop")?.addEventListener("click", (ev) => {
      if (ev.target.id === "assetModalBackdrop") close();
    });

    host.querySelector("#overridePriceForm")?.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const val = Number(new FormData(ev.currentTarget).get("overridePrice"));
      if (Number.isFinite(val) && val > 0) {
        state.manualOverrides[assetId] = val;
        const asset = state.assets.find((a) => a.id === assetId);
        if (asset) asset.currentPrice = val;
        onStateChange();
      }
    });

    host.querySelector("#btnClearOverride")?.addEventListener("click", () => {
      delete state.manualOverrides[assetId];
      onStateChange();
    });
  };

  container.querySelectorAll("[data-asset-id]").forEach((row) => {
    row.addEventListener("click", () => openAssetModal(row.dataset.assetId));
  });

  container.querySelector("#addTxForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const asset = String(fd.get("asset"));
    const metaAsset = state.assets.find((a) => a.id === asset);
    state.positions.push({
      date: String(fd.get("date")),
      asset,
      type: fd.get("type") === "VENTE" ? "VENTE" : "ACHAT",
      qty: Math.max(0.0001, Number(fd.get("qty")) || 0),
      price: Math.max(0.0001, Number(fd.get("price")) || 0),
      fx: metaAsset?.fxToEur ?? 1,
      fee: Math.max(0, Number(fd.get("fee")) || 0)
    });
    onStateChange();
  });

  container.querySelector("#btnSavePortfolio")?.addEventListener("click", (e) => {
    const btn = e.currentTarget;
    onStateChange();
    const originalText = btn.textContent;
    btn.textContent = "✓ Sauvegardé";
    setTimeout(() => {
      btn.textContent = originalText;
    }, 1500);
  });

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

  container.querySelectorAll("[data-edit-fee]").forEach((input) => {
    input.addEventListener("change", (e) => {
      const idx = Number(e.target.dataset.editFee);
      if (!state.positions[idx]) return;
      state.positions[idx].fee = Math.max(0, Number(e.target.value) || 0);
      onStateChange();
    });
  });

  container.querySelectorAll("[data-del-tx]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const idx = Number(e.target.dataset.delTx);
      if (idx < 0 || idx >= state.positions.length) return;
      state.positions.splice(idx, 1);
      onStateChange();
    });
  });

  container.querySelector("#btnResetJournal")?.addEventListener("click", () => {
    if (typeof onReset === "function") onReset();
  });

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

function toIsoDate(d) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
    .toISOString()
    .slice(0, 10);
}

function filterDailyByRange(timeline, range) {
  if (!timeline.length || range === "All") return timeline;
  const endIso = timeline[timeline.length - 1].date;
  const endDate = new Date(`${endIso}T00:00:00Z`);
  const cutoff = new Date(endDate);

  if (range === "YTD") cutoff.setUTCMonth(0, 1);
  else if (range === "1A") cutoff.setUTCFullYear(endDate.getUTCFullYear() - 1);
  else if (range === "MTD") cutoff.setUTCDate(1);
  else if (range === "1M") cutoff.setUTCDate(endDate.getUTCDate() - 30);
  else if (range === "1S") cutoff.setUTCDate(endDate.getUTCDate() - 7);
  else if (range === "1J") cutoff.setUTCDate(endDate.getUTCDate() - 1);

  const cutoffIso = toIsoDate(cutoff);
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

  const points = filterDailyByRange(timeline, ui.range);
  const styles = getComputedStyle(document.documentElement);
  const accent = styles.getPropertyValue("--accent").trim() || "#2563eb";
  const muted = styles.getPropertyValue("--text-muted").trim() || "#64748b";
  const border = styles.getPropertyValue("--border").trim() || "#e5e7eb";
  const isPerfMode = ui.mode === "performance";
  const isPnlMode = ui.mode === "pnl";

  const yScale = {
    position: "right",
    grid: { color: border },
    ticks: {
      color: muted,
      callback: (v) =>
        isPerfMode
          ? `${v >= 0 ? "+" : ""}${Number(v).toFixed(0)}%`
          : Math.abs(v) >= 1000
            ? `${(v / 1000).toFixed(0)}k`
            : `${v}`
    }
  };

  if (!isPerfMode && !isPnlMode) {
    yScale.beginAtZero = true;
    yScale.min = 0;
  }

  const datasets = isPerfMode
    ? [
        {
          label: "Portfolio performance",
          data: points.map((p) => Number(((p.perfPct ?? 0) * 100).toFixed(2))),
          borderColor: (ctx) => {
            const v = ctx.parsed?.y ?? 0;
            return v < 0 ? "#ef4444" : "#10b981";
          },
          segment: {
            borderColor: (ctx) => {
              const p0 = ctx.p0?.parsed?.y ?? 0;
              const p1 = ctx.p1?.parsed?.y ?? 0;
              return p0 < 0 || p1 < 0 ? "#ef4444" : "#10b981";
            }
          },
          backgroundColor: "rgba(16, 185, 129, 0.08)",
          fill: "origin",
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 4,
          tension: 0.12
        }
      ]
    : [
        {
          label: isPnlMode ? "Profit / loss (EUR)" : "Portfolio value",
          data: points.map((p) => (isPnlMode ? p.pnlEur : p.valueEur)),
          borderColor: accent,
          backgroundColor: "rgba(37, 99, 235, 0.08)",
          fill: true,
          borderWidth: 2.2,
          pointRadius: 0,
          pointHoverRadius: 4,
          tension: 0.12
        },
        {
          label: "Net invested capital",
          data: points.map((p) => p.investedEur),
          borderColor: "#60a5fa",
          backgroundColor: "transparent",
          fill: false,
          borderDash: [4, 4],
          borderWidth: 1.5,
          pointRadius: 0,
          tension: 0.12
        }
      ];

  chartInstance = new window.Chart(canvas.getContext("2d"), {
    type: "line",
    data: {
      labels: points.map((p) => p.date),
      datasets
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
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const val = Number(ctx.parsed.y ?? 0);
              if (isPerfMode) {
                return `${ctx.dataset.label} : ${val >= 0 ? "+" : ""}${val.toFixed(2)}%`;
              }
              return `${ctx.dataset.label} : ${new Intl.NumberFormat("fr-FR", {
                style: "currency",
                currency: "EUR"
              }).format(val)}`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: muted, autoSkip: true, maxTicksLimit: 6 }
        },
        y: yScale
      }
    }
  });
}
