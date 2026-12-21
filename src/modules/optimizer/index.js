// src/modules/optimizer/index.js
import { computePortfolioSummary } from "../../core/math.js";
import { renderOptimizerView } from "./view.js";

function estimateAssetStats(assetId, holding, priceHistory) {
  const series = priceHistory?.[assetId] || {};
  const dates = Object.keys(series).sort();
  const rets = [];
  for (let i = 1; i < dates.length; i++) {
    const p0 = Number(series[dates[i - 1]]);
    const p1 = Number(series[dates[i]]);
    if (p0 > 0 && p1 > 0) rets.push((p1 - p0) / p0);
  }

  if (rets.length >= 10) {
    const mean = rets.reduce((s, x) => s + x, 0) / rets.length;
    const variance = rets.reduce((s, x) => s + Math.pow(x - mean, 2), 0) / (rets.length - 1);
    return {
      ret: Math.max(-0.2, Math.min(0.35, mean * 252)),
      vol: Math.max(0.05, Math.sqrt(Math.max(0, variance)) * Math.sqrt(252))
    };
  }

  return {
    ret: Number.isFinite(Number(holding.pnlPct)) ? Math.max(-0.1, Math.min(0.25, holding.pnlPct)) : 0.07,
    vol: 0.18
  };
}

function computeOptimalWeights(holdings, priceHistory, method) {
  if (!holdings.length) return new Map();

  const stats = holdings.map((h) => ({ id: h.id, ...estimateAssetStats(h.id, h, priceHistory) }));
  let raw = new Map();

  if (method === "equal") {
    const w = 100 / stats.length;
    stats.forEach((s) => raw.set(s.id, w));
  } else if (method === "risk_parity") {
    const invVols = stats.map((s) => 1 / Math.max(0.05, s.vol));
    const sum = invVols.reduce((a, b) => a + b, 0) || 1;
    stats.forEach((s, i) => raw.set(s.id, (invVols[i] / sum) * 100));
  } else {
    // Max Ratio Rend./Vol. (avec plancher positif pour éviter les poids nuls/négatifs)
    const scores = stats.map((s) => Math.max(0.05, (s.ret + 0.05) / Math.max(0.05, s.vol)));
    const sum = scores.reduce((a, b) => a + b, 0) || 1;
    stats.forEach((s, i) => raw.set(s.id, (scores[i] / sum) * 100));
  }

  return { raw, stats };
}

export function mountOptimizerModule(container, state, ui, onStateChange) {
  state.allocationTargets = state.allocationTargets || {};
  state.optimizerMethod = state.optimizerMethod || "max_sharpe";

  const summary = computePortfolioSummary(
    state.positions,
    state.assets,
    state.priceHistory || {},
    state.fxHistory || {}
  );

  const total = summary.totalEur || 1;
  const { raw, stats } = computeOptimalWeights(
    summary.holdings,
    state.priceHistory || {},
    state.optimizerMethod
  );
  const statsMap = new Map(stats.map((s) => [s.id, s]));

  const rows = summary.holdings.map((h) => {
    const st = statsMap.get(h.id) || { ret: 0.07, vol: 0.18 };
    const optPct = raw.get(h.id) ?? 0;
    const manualPct = Number.isFinite(Number(state.allocationTargets[h.id]))
      ? Number(state.allocationTargets[h.id])
      : Number(optPct.toFixed(2));
    return {
      id: h.id,
      ret: st.ret,
      vol: st.vol,
      currentPct: (h.valEur / total) * 100,
      optimalPct: optPct,
      manualPct
    };
  });

  const sumTargets = rows.reduce((s, r) => s + (Number(state.allocationTargets[r.id]) || 0), 0);
  renderOptimizerView(container, state.optimizerMethod, rows, sumTargets, ui);

  container.querySelector("#optMethodSelect")?.addEventListener("change", (e) => {
    state.optimizerMethod = e.target.value;
    onStateChange();
  });

  container.querySelector("#btnApplyOptimal")?.addEventListener("click", () => {
    for (const r of rows) {
      state.allocationTargets[r.id] = Number(r.optimalPct.toFixed(2));
    }
    onStateChange();
  });

  container.querySelector("#btnNormalizeTargets")?.addEventListener("click", () => {
    const currentSum = rows.reduce((s, r) => s + (Number(state.allocationTargets[r.id]) || 0), 0);
    if (currentSum <= 0) return;
    for (const r of rows) {
      const v = Number(state.allocationTargets[r.id]) || 0;
      state.allocationTargets[r.id] = Number(((v / currentSum) * 100).toFixed(2));
    }
    onStateChange();
  });

  container.querySelectorAll("[data-manual-target]").forEach((input) => {
    input.addEventListener("change", (e) => {
      const id = e.target.dataset.manualTarget;
      state.allocationTargets[id] = Math.max(0, Math.min(100, Number(e.target.value) || 0));
      onStateChange();
    });
  });
}
