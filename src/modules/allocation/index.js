// src/modules/allocation/index.js
import { computePortfolioSummary } from "../../core/math.js";
import { renderAllocationView } from "./view.js";

const PRIVATE_IDS = new Set(["SPCX", "ANT"]);
let donutChart = null;
let bucketChart = null;

export function mountAllocationModule(container, state, ui, onStateChange) {
  state.allocationTargets = state.allocationTargets || {};
  const summary = computePortfolioSummary(
    state.positions,
    state.assets,
    state.priceHistory || {},
    state.fxHistory || {}
  );
  const total = summary.totalEur || 1;

  const rows = summary.holdings.map((h) => ({
    id: h.id,
    currency: h.currency,
    bucket: PRIVATE_IDS.has(h.id) ? "Privé" : "ETF",
    valEur: h.valEur,
    weightPct: (h.valEur / total) * 100
  }));

  renderAllocationView(container, rows, state.allocationTargets, ui);

  container.querySelectorAll("[data-target-id]").forEach((input) => {
    input.addEventListener("change", (e) => {
      state.allocationTargets[e.target.dataset.targetId] = Math.max(0, Number(e.target.value) || 0);
      onStateChange();
    });
  });

  const palette = ["#2563eb", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4", "#64748b", "#ef4444"];
  const dCanvas = document.getElementById("allocDonutChart");
  if (dCanvas && window.Chart) {
    if (donutChart) donutChart.destroy();
    donutChart = new window.Chart(dCanvas.getContext("2d"), {
      type: "doughnut",
      data: {
        labels: rows.map((r) => r.id),
        datasets: [{ data: rows.map((r) => Number(r.weightPct.toFixed(2))), backgroundColor: palette }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } }
    });
  }

  const byBucket = new Map();
  const byCcy = new Map();
  for (const r of rows) {
    byBucket.set(r.bucket, (byBucket.get(r.bucket) || 0) + r.weightPct);
    byCcy.set(r.currency, (byCcy.get(r.currency) || 0) + r.weightPct);
  }

  const bCanvas = document.getElementById("allocBucketChart");
  if (bCanvas && window.Chart) {
    if (bucketChart) bucketChart.destroy();
    bucketChart = new window.Chart(bCanvas.getContext("2d"), {
      type: "bar",
      data: {
        labels: [...byBucket.keys(), ...[...byCcy.keys()].map((c) => `FX ${c}`)],
        datasets: [{
          label: "Poids (%)",
          data: [...byBucket.values(), ...byCcy.values()].map((v) => Number(v.toFixed(1))),
          backgroundColor: "#2563eb"
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { min: 0, max: 100 } } }
    });
  }
}
