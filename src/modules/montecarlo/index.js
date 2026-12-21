// src/modules/montecarlo/index.js
import { computePortfolioSummary } from "../../core/math.js";
import { renderMonteCarloView } from "./view.js";

let mcChartInstance = null;

function randNormal() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function runGBM(initialValue, params) {
  const stepsPerYear = 12; // pas mensuel fluide et rapide
  const totalSteps = Math.max(1, Math.round(params.years * stepsPerYear));
  const dt = 1 / stepsPerYear;
  const mu = params.muPct / 100;
  const sigma = params.sigmaPct / 100;
  const drift = (mu - 0.5 * sigma * sigma) * dt;
  const vol = sigma * Math.sqrt(dt);

  const buckets = Array.from({ length: totalSteps + 1 }, () => []);
  const contrib = Math.max(0, Number(params.monthlyContrib) || 0);

  for (let p = 0; p < params.paths; p++) {
    let val = Math.max(1, initialValue);
    buckets[0].push(val);
    for (let t = 1; t <= totalSteps; t++) {
      const shock = randNormal();
      val = Math.max(0, val * Math.exp(drift + vol * shock) + contrib);
      buckets[t].push(val);
    }
  }

  const labels = [];
  const p10 = [];
  const p50 = [];
  const p90 = [];
  for (let t = 0; t <= totalSteps; t++) {
    const sorted = buckets[t].sort((a, b) => a - b);
    labels.push(t === 0 ? "Aujourd'hui" : t % 12 === 0 ? `An ${t / 12}` : `M${t}`);
    p10.push(percentile(sorted, 0.1));
    p50.push(percentile(sorted, 0.5));
    p90.push(percentile(sorted, 0.9));
  }

  const finalVals = buckets[totalSteps];
  const totalInvested = initialValue + contrib * totalSteps;
  const gains = finalVals.filter((v) => v >= totalInvested).length;

  return {
    labels,
    p10,
    p50,
    p90,
    stats: {
      p10Final: p10[p10.length - 1] || 0,
      p50Final: p50[p50.length - 1] || 0,
      p90Final: p90[p90.length - 1] || 0,
      totalInvested,
      probGain: finalVals.length ? gains / finalVals.length : 0
    }
  };
}

export function mountMonteCarloModule(container, state, ui, onStateChange) {
  const summary = computePortfolioSummary(
    state.positions,
    state.assets,
    state.priceHistory || {},
    state.fxHistory || {}
  );

  const defaultSigma = Math.max(5, Number(((summary.risk?.volatilityAnn || 0.15) * 100).toFixed(1)));
  const defaultMu = Number((((summary.twr || 0.08) * 100)).toFixed(1));

  state.mcParams = state.mcParams || {
    years: 10,
    paths: 500,
    muPct: Number.isFinite(defaultMu) ? Math.max(-20, Math.min(30, defaultMu)) : 8,
    sigmaPct: Number.isFinite(defaultSigma) ? defaultSigma : 15,
    monthlyContrib: 0
  };

  const sim = runGBM(summary.totalEur || 1000, state.mcParams);
  renderMonteCarloView(container, state.mcParams, sim.stats, ui);

  container.querySelector("#mcForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    state.mcParams = {
      years: Math.max(1, Math.min(40, Number(fd.get("years")) || 10)),
      paths: Math.max(50, Math.min(2000, Number(fd.get("paths")) || 500)),
      muPct: Number(fd.get("muPct")) || 0,
      sigmaPct: Math.max(0.5, Number(fd.get("sigmaPct")) || 15),
      monthlyContrib: Math.max(0, Number(fd.get("monthlyContrib")) || 0)
    };
    onStateChange();
  });

  container.querySelector("#btnRunMc")?.addEventListener("click", () => {
    mountMonteCarloModule(container, state, ui, onStateChange);
  });

  const canvas = document.getElementById("mcChart");
  if (!canvas || !window.Chart) return;
  if (mcChartInstance) mcChartInstance.destroy();

  mcChartInstance = new window.Chart(canvas.getContext("2d"), {
    type: "line",
    data: {
      labels: sim.labels,
      datasets: [
        {
          label: "P90 (favorable)",
          data: sim.p90,
          borderColor: "#10b981",
          borderDash: [4, 4],
          borderWidth: 1.5,
          pointRadius: 0,
          tension: 0.2
        },
        {
          label: "P50 (médiane)",
          data: sim.p50,
          borderColor: "#2563eb",
          backgroundColor: "rgba(37, 99, 235, 0.08)",
          fill: true,
          borderWidth: 2.5,
          pointRadius: 0,
          tension: 0.2
        },
        {
          label: "P10 (prudent)",
          data: sim.p10,
          borderColor: "#ef4444",
          borderDash: [4, 4],
          borderWidth: 1.5,
          pointRadius: 0,
          tension: 0.2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { position: "bottom", labels: { usePointStyle: true, pointStyle: "line" } },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label} : ${ui.fmtEur(ctx.parsed.y)}`
          }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { maxTicksLimit: 10 } },
        y: { position: "right", beginAtZero: true }
      }
    }
  });
}
