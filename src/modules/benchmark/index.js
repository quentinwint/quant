// src/modules/benchmark/index.js
import { computePortfolioSummary } from "../../core/math.js";
import { renderBenchmarkView } from "./view.js";

let benchChartInstance = null;

function buildBenchmarkMetrics(timeline, priceHistory, benchId) {
  const series = priceHistory?.[benchId] || {};
  const dates = timeline.map((p) => p.date);
  const benchPerf = [];
  let basePx = null;
  let lastPx = null;

  for (const d of dates) {
    if (Number.isFinite(Number(series[d]))) lastPx = Number(series[d]);
    if (lastPx !== null) {
      if (basePx === null) basePx = lastPx;
      benchPerf.push(lastPx / basePx - 1);
    } else {
      benchPerf.push(0);
    }
  }

  const diffs = [];
  for (let i = 1; i < timeline.length; i++) {
    const rp = (timeline[i].perfPct ?? 0) - (timeline[i - 1].perfPct ?? 0);
    const rb = benchPerf[i] - benchPerf[i - 1];
    diffs.push(rp - rb);
  }

  const trackingError =
    diffs.length > 1
      ? Math.sqrt(
          diffs.reduce((s, x) => s + Math.pow(x - diffs.reduce((a, b) => a + b, 0) / diffs.length, 2), 0) /
            (diffs.length - 1)
        ) * Math.sqrt(252)
      : 0;

  const portfolioReturn = timeline.length ? timeline[timeline.length - 1].perfPct ?? 0 : 0;
  const benchReturn = benchPerf.length ? benchPerf[benchPerf.length - 1] : 0;
  const activeReturn = portfolioReturn - benchReturn;
  const infoRatio = trackingError > 1e-4 ? activeReturn / trackingError : 0;

  return { benchPerf, portfolioReturn, benchReturn, activeReturn, trackingError, infoRatio };
}

export function mountBenchmarkModule(container, state, ui, onStateChange) {
  state.benchmarkId = state.benchmarkId || "IWDA";
  const summary = computePortfolioSummary(
    state.positions,
    state.assets,
    state.priceHistory || {},
    state.fxHistory || {}
  );
  const metrics = buildBenchmarkMetrics(summary.timeline, state.priceHistory || {}, state.benchmarkId);

  renderBenchmarkView(container, { benchmarkId: state.benchmarkId, ...metrics }, ui);

  container.querySelector("#benchSelect")?.addEventListener("change", (e) => {
    state.benchmarkId = e.target.value;
    onStateChange();
  });

  const canvas = document.getElementById("benchChart");
  if (!canvas || !window.Chart) return;
  if (benchChartInstance) benchChartInstance.destroy();

  benchChartInstance = new window.Chart(canvas.getContext("2d"), {
    type: "line",
    data: {
      labels: summary.timeline.map((p) => p.date),
      datasets: [
        {
          label: "Portefeuille (TWR %)",
          data: summary.timeline.map((p) => Number(((p.perfPct ?? 0) * 100).toFixed(2))),
          borderColor: "#10b981",
          borderWidth: 2,
          pointRadius: 0,
          tension: 0.12
        },
        {
          label: `${state.benchmarkId} (%)`,
          data: metrics.benchPerf.map((v) => Number((v * 100).toFixed(2))),
          borderColor: "#2563eb",
          borderDash: [4, 4],
          borderWidth: 2,
          pointRadius: 0,
          tension: 0.12
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { position: "bottom", labels: { usePointStyle: true, pointStyle: "line" } } }
    }
  });
}
