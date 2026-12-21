// src/modules/rebalance/index.js
import { computePortfolioSummary } from "../../core/math.js";
import { renderRebalanceView } from "./view.js";

export function mountRebalanceModule(container, state, ui, onStateChange) {
  state.allocationTargets = state.allocationTargets || {};
  state.rebalanceExtraCash = Math.max(0, Number(state.rebalanceExtraCash) || 0);

  const summary = computePortfolioSummary(
    state.positions,
    state.assets,
    state.priceHistory || {},
    state.fxHistory || {}
  );

  const totalAfter = summary.totalEur + state.rebalanceExtraCash;
  const targetSum = summary.holdings.reduce(
    (s, h) => s + (Number(state.allocationTargets[h.id]) || 0),
    0
  );

  const rows = summary.holdings.map((h) => {
    const targetPct = Math.max(0, Number(state.allocationTargets[h.id]) || 0);
    const targetEur = (targetPct / 100) * totalAfter;
    const deltaEur = targetEur - h.valEur;
    const priceEur = h.price * (h.fxNow || 1);
    const deltaShares = priceEur > 1e-6 ? deltaEur / priceEur : 0;
    return {
      id: h.id,
      valEur: h.valEur,
      targetPct,
      targetEur,
      deltaEur,
      deltaShares
    };
  });

  renderRebalanceView(container, rows, state.rebalanceExtraCash, targetSum, totalAfter, ui);

  container.querySelector("#rebalanceCashForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = Number(new FormData(e.currentTarget).get("extraCash"));
    state.rebalanceExtraCash = Math.max(0, Number.isFinite(val) ? val : 0);
    onStateChange();
  });
}
