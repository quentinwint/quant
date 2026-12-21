// src/modules/rebalance/index.js
import { computePortfolioSummary } from "../../core/math.js";
import { renderRebalanceView } from "./view.js";

function estimateExpectedMetrics(holdings, weightsMap, fallbackSummary, rows, feePerOrder, residualCashEur) {
  const assetReturnMap = new Map(
    holdings.map((h) => [
      h.id,
      Number.isFinite(Number(h.pnlPct)) ? Math.max(-0.25, Math.min(0.4, h.pnlPct)) : 0.07
    ])
  );
  const baseVol = Math.max(0.05, fallbackSummary.risk?.volatilityAnn || 0.15);

  let expectedReturn = 0;
  let sumAbsDriftPp = 0;
  let ordersCount = 0;

  for (const r of rows) {
    const w = (weightsMap.get(r.id) ?? 0) / 100;
    const muAsset = assetReturnMap.get(r.id) ?? 0.07;
    expectedReturn += w * muAsset;
    sumAbsDriftPp += Math.abs(r.postWeightPct - r.targetPct);
    if (r.sharesDelta !== 0) ordersCount++;
  }

  const meanAbsDriftPp = rows.length ? sumAbsDriftPp / rows.length : 0;
  const expectedVol = Math.max(0.04, baseVol * (1 + Math.min(0.25, meanAbsDriftPp / 120)));
  const riskAdj = expectedVol > 1e-4 ? expectedReturn / expectedVol : 0;
  const estFeesEur = ordersCount * Math.max(0, feePerOrder);

  return {
    expectedReturn,
    expectedVol,
    riskAdj,
    meanAbsDriftPp,
    estFeesEur,
    residualCashEur
  };
}

function buildProposal({
  id,
  label,
  description,
  holdings,
  targets,
  extraCash,
  allowSells,
  feePerOrder,
  fallbackSummary
}) {
  const currentTotal = holdings.reduce((s, h) => s + h.valEur, 0);
  const targetPool = currentTotal + Math.max(0, extraCash);

  const items = holdings.map((h) => {
    const targetPct = Math.max(0, Number(targets[h.id]) || 0);
    const priceEur = Math.max(0.01, h.price * (h.fxNow || 1));
    const currentQtyInt = Math.max(0, Math.floor(h.qty));
    const currentWeightPct = currentTotal > 0 ? (h.valEur / currentTotal) * 100 : 0;
    const targetEur = (targetPct / 100) * targetPool;
    const rawDeltaShares = Math.trunc((targetEur - h.valEur) / priceEur);

    let sharesDelta = rawDeltaShares;
    if (!allowSells && sharesDelta < 0) sharesDelta = 0;
    if (sharesDelta < 0) sharesDelta = -Math.min(Math.abs(sharesDelta), currentQtyInt);

    return { h, targetPct, priceEur, currentQtyInt, currentWeightPct, sharesDelta };
  });

  let cashBudget = Math.max(0, extraCash);
  for (const it of items) {
    if (it.sharesDelta < 0) cashBudget += Math.abs(it.sharesDelta) * it.priceEur;
  }

  for (const it of items) {
    if (it.sharesDelta > 0) {
      const affordable = Math.floor(cashBudget / it.priceEur);
      it.sharesDelta = Math.min(it.sharesDelta, affordable);
      cashBudget -= it.sharesDelta * it.priceEur;
    }
  }

  const postValues = new Map();
  let postTotal = 0;
  for (const it of items) {
    const postQty = Math.max(0, it.h.qty + it.sharesDelta);
    const val = postQty * it.priceEur;
    postValues.set(it.h.id, val);
    postTotal += val;
  }

  const weightsMap = new Map();
  const rows = items.map((it) => {
    const postVal = postValues.get(it.h.id) || 0;
    const postWeightPct = postTotal > 0 ? (postVal / postTotal) * 100 : 0;
    weightsMap.set(it.h.id, postWeightPct);
    return {
      id: it.h.id,
      currentQty: it.currentQtyInt,
      currentWeightPct: it.currentWeightPct,
      targetPct: it.targetPct,
      sharesDelta: it.sharesDelta,
      amountEur: it.sharesDelta * it.priceEur,
      postWeightPct
    };
  });

  const metrics = estimateExpectedMetrics(
    holdings,
    weightsMap,
    fallbackSummary,
    rows,
    feePerOrder,
    Math.max(0, cashBudget)
  );

  return { id, label, description, rows, metrics };
}

export function mountRebalanceModule(container, state, ui, onStateChange) {
  state.allocationTargets = state.allocationTargets || {};
  state.rebalanceCfg = state.rebalanceCfg || {
    strategy: "hybrid",
    thresholdPp: 5,
    cadenceMonths: 6,
    extraCash: 0,
    feePerOrder: 1,
    selectedProposalId: "hybrid_prop"
  };

  const cfg = state.rebalanceCfg;
  const summary = computePortfolioSummary(
    state.positions,
    state.assets,
    state.priceHistory || {},
    state.fxHistory || {}
  );

  const totalEur = summary.totalEur || 0;
  const targetSum = summary.holdings.reduce(
    (s, h) => s + (Number(state.allocationTargets[h.id]) || 0),
    0
  );

  const threshold = Math.max(0, Number(cfg.thresholdPp) || 0);
  const eligibleHoldings = summary.holdings.filter((h) => {
    const targetPct = Number(state.allocationTargets[h.id]) || 0;
    const curPct = totalEur > 0 ? (h.valEur / totalEur) * 100 : 0;
    const drift = Math.abs(curPct - targetPct);

    if (cfg.strategy === "time") return true;
    if (cfg.strategy === "threshold") return drift >= threshold;
    const months = Number(cfg.cadenceMonths) || 6;
    return drift >= threshold || months >= 6;
  });

  const effectiveHoldings = eligibleHoldings.length ? eligibleHoldings : summary.holdings;

  const proposals = [
    buildProposal({
      id: "sell_buy_int",
      label: "Proposition A — Ventes & achats entiers",
      description: "Réaligne au plus près des cibles avec ventes plafonnées aux parts détenues.",
      holdings: effectiveHoldings,
      targets: state.allocationTargets,
      extraCash: Number(cfg.extraCash) || 0,
      allowSells: true,
      feePerOrder: Number(cfg.feePerOrder) || 0,
      fallbackSummary: summary
    }),
    buildProposal({
      id: "cash_only",
      label: "Proposition B — Apport uniquement (0 vente)",
      description: "Utilise uniquement le cash d'apport pour limiter la fiscalité et les frictions.",
      holdings: effectiveHoldings,
      targets: state.allocationTargets,
      extraCash: Number(cfg.extraCash) || 0,
      allowSells: false,
      feePerOrder: Number(cfg.feePerOrder) || 0,
      fallbackSummary: summary
    }),
    buildProposal({
      id: "hybrid_prop",
      label: "Proposition C — Hybride (apport + seuil)",
      description: "Combine l'apport et un rebalancement ciblé sur les écarts significatifs.",
      holdings: summary.holdings.filter((h) => {
        const targetPct = Number(state.allocationTargets[h.id]) || 0;
        const curPct = totalEur > 0 ? (h.valEur / totalEur) * 100 : 0;
        return Math.abs(curPct - targetPct) >= Math.max(1, threshold * 0.6);
      }),
      targets: state.allocationTargets,
      extraCash: Number(cfg.extraCash) || 0,
      allowSells: true,
      feePerOrder: Number(cfg.feePerOrder) || 0,
      fallbackSummary: summary
    })
  ].map((p) =>
    p.rows.length
      ? p
      : buildProposal({
          id: "fallback",
          label: "Proposition C — Hybride",
          description: "Rebalancement global plafonné.",
          holdings: summary.holdings,
          targets: state.allocationTargets,
          extraCash: Number(cfg.extraCash) || 0,
          allowSells: true,
          feePerOrder: Number(cfg.feePerOrder) || 0,
          fallbackSummary: summary
        })
  );

  renderRebalanceView(
    container,
    {
      strategy: cfg.strategy,
      thresholdPp: threshold,
      cadenceMonths: Number(cfg.cadenceMonths) || 6,
      extraCash: Number(cfg.extraCash) || 0,
      feePerOrder: Number(cfg.feePerOrder) || 0,
      targetSum,
      proposals,
      selectedProposalId: cfg.selectedProposalId,
      triggeredCount: eligibleHoldings.length
    },
    ui
  );

  container.querySelector("#rebalanceConfigForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    state.rebalanceCfg = {
      ...state.rebalanceCfg,
      strategy: String(fd.get("strategy") || "hybrid"),
      thresholdPp: Math.max(0, Number(fd.get("thresholdPp")) || 0),
      cadenceMonths: Math.max(1, Math.min(60, Number(fd.get("cadenceMonths")) || 6)),
      extraCash: Math.max(0, Number(fd.get("extraCash")) || 0),
      feePerOrder: Math.max(0, Number(fd.get("feePerOrder")) || 0)
    };
    onStateChange();
  });

  container.querySelectorAll("[data-select-proposal]").forEach((card) => {
    card.addEventListener("click", () => {
      state.rebalanceCfg.selectedProposalId = card.dataset.selectProposal;
      onStateChange();
    });
  });
}
