// src/modules/portfolio/index.js
import { computePortfolioSummary } from "../../core/math.js";
import { exportPositionsToCsv, exportStateToJson, parseOperationsCsv } from "../../core/storage.js";
import { renderAssetModal, renderPortfolioView } from "./view.js";

let chartInstance = null;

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
  const summary = computePortfolioSummary(state.positions, state.assets, priceHistory);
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

  // Bouton manuel de rechargement des prix
  container.querySelector("#btnRefreshPrices")?.addEventListener("click", () => {
    if (typeof onRefreshPrices === "function") onRefreshPrices();
  });

  // Modale de détail au clic sur un investissement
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

    const close = () => {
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

    // Ajout d'une nouvelle transaction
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

  // Bouton Sauvegarder avec confirmation visuelle
  container.querySelector("#btnSavePortfolio")?.addEventListener("click", (e) => {
    const btn = e.currentTarget;
    onStateChange();
    const originalText = btn.textContent;
    btn.textContent = "✓ Sauvegardé";
    setTimeout(() => {
      btn.textContent = originalText;
    }, 1500);
  });

}

function toIsoDate(d) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
    .toISOString()
    .slice(0, 10);
}

function sampleTimeline(timeline, range) {
  if (!timeline.length) return [];

  const lookup = (isoDate) => {
    let found = null;
    for (const pt of timeline) {
      if (pt.date <= isoDate) found = pt;
      else break;
    }
    return found || { date: isoDate, investedEur: 0, valueEur: 0, pnlEur: 0 };
  };

  const endIso = timeline[timeline.length - 1].date;
  const endDate = new Date(`${endIso}T00:00:00Z`);

  if (range === "1S") {
    const pts = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(endDate);
      d.setUTCDate(endDate.getUTCDate() - i);
      const iso = toIsoDate(d);
      const src = lookup(iso);
      pts.push({ ...src, date: iso });
    }
    return pts;
  }

  if (range === "1A") {
    const pts = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth() - i, 1));
      const iso =
        i === 0
          ? endIso
          : toIsoDate(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
      const src = lookup(iso);
      pts.push({ ...src, date: iso.slice(0, 7) });
    }
    return pts;
  }

  if (range === "1M") {
    const cutoff = new Date(endDate);
    cutoff.setUTCDate(endDate.getUTCDate() - 29);
    const cutoffIso = toIsoDate(cutoff);
    return timeline.filter((pt) => pt.date >= cutoffIso);
  }

  if (range === "YTD") {
    const ytdStart = `${endDate.getUTCFullYear()}-01-01`;
    const filtered = timeline.filter((pt) => pt.date >= ytdStart);
    if (filtered.length <= 45) return filtered;
    const byMonth = new Map();
    for (const pt of filtered) byMonth.set(pt.date.slice(0, 7), pt);
    return [...byMonth.values()];
  }

  if (timeline.length <= 60) return timeline;
  const byMonth = new Map();
  for (const pt of timeline) byMonth.set(pt.date.slice(0, 7), pt);
  return [...byMonth.values()];
}

function drawChart(timeline, ui) {
  const canvas = document.getElementById("pfLineChart");
  if (!canvas || !window.Chart) return;
  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }

  const points = sampleTimeline(timeline, ui.range);
  const styles = getComputedStyle(document.documentElement);
  const accent = styles.getPropertyValue("--accent").trim() || "#2563eb";
  const muted = styles.getPropertyValue("--text-muted").trim() || "#64748b";
  const border = styles.getPropertyValue("--border").trim() || "#e5e7eb";
  const isValueMode = ui.mode === "value";

  const yScale = {
    grid: { color: border },
    ticks: { color: muted }
  };

  if (isValueMode) {
    yScale.beginAtZero = true;
    yScale.min = 0;
  }

  chartInstance = new window.Chart(canvas.getContext("2d"), {
    type: "line",
    data: {
      labels: points.map((p) => p.date),
      datasets: [
        {
          label: isValueMode ? "Valeur (EUR)" : "Profit / perte (EUR)",
          data: points.map((p) => (isValueMode ? p.valueEur : p.pnlEur)),
          borderColor: accent,
          backgroundColor: "rgba(37, 99, 235, 0.08)",
          fill: true,
          borderWidth: 2.5,
          pointRadius: points.length <= 35 ? 3 : 0,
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
          ticks: { color: muted, autoSkip: true, maxTicksLimit: 12 }
        },
        y: yScale
      }
    }
  });
}
