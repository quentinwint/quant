// src/core/math.js
export function computePortfolioSummary(positions, assets) {
  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const sorted = [...positions].sort((a, b) => new Date(a.date) - new Date(b.date));

  const acc = new Map();
  let netInvestedEur = 0;
  const timeline = [];

  for (const tx of sorted) {
    const meta = assetMap.get(tx.asset) || {
      id: tx.asset,
      name: tx.asset,
      currency: "EUR",
      fxToEur: 1,
      currentPrice: tx.price
    };

    const fxTx = Number.isFinite(tx.fx) ? tx.fx : (meta.fxToEur ?? 1);
    const fxNow = Number.isFinite(meta.fxToEur) ? meta.fxToEur : fxTx;
    const priceNow = Number.isFinite(meta.currentPrice) ? meta.currentPrice : tx.price;

    if (!acc.has(tx.asset)) {
      acc.set(tx.asset, {
        id: meta.id,
        name: meta.name,
        currency: meta.currency || "EUR",
        qty: 0,
        costNative: 0,
        costEur: 0,
        fxNow,
        priceNow
      });
    }

    const h = acc.get(tx.asset);
    h.fxNow = fxNow;
    h.priceNow = priceNow;

    const fee = Number(tx.fee) || 0;
    if (tx.type === "ACHAT") {
      const grossNative = tx.qty * tx.price + fee;
      h.qty += tx.qty;
      h.costNative += grossNative;
      h.costEur += grossNative * fxTx;
      netInvestedEur += grossNative * fxTx;
    } else {
      const soldRatio = h.qty > 0 ? Math.min(1, tx.qty / h.qty) : 0;
      const proceedsNative = Math.max(0, tx.qty * tx.price - fee);
      h.costNative = Math.max(0, h.costNative * (1 - soldRatio));
      h.costEur = Math.max(0, h.costEur * (1 - soldRatio));
      h.qty = Math.max(0, h.qty - tx.qty);
      netInvestedEur -= proceedsNative * fxTx;
    }

    // Agrégation stricte par date pour éviter les doublons sur l'axe des abscisses
    const valNow = [...acc.values()].reduce(
      (s, x) => s + x.qty * x.priceNow * x.fxNow,
      0
    );
    const investedNow = Math.max(0, netInvestedEur);
    const lastPt = timeline[timeline.length - 1];

    if (lastPt && lastPt.date === tx.date) {
      lastPt.investedEur = investedNow;
      lastPt.valueEur = valNow;
      lastPt.pnlEur = valNow - investedNow;
    } else {
      timeline.push({
        date: tx.date,
        investedEur: investedNow,
        valueEur: valNow,
        pnlEur: valNow - investedNow
      });
    }
  }

  let totalEur = 0;
  let totalCostEur = 0;

  const holdings = [...acc.values()]
    .filter((h) => h.qty > 1e-6)
    .map((h) => {
      const pruNative = h.qty > 0 ? h.costNative / h.qty : 0;
      const valEur = h.qty * h.priceNow * h.fxNow;
      const pnlEur = valEur - h.costEur;
      totalEur += valEur;
      totalCostEur += h.costEur;
      return {
        ...h,
        pruNative,
        valEur,
        pnlEur,
        pnlPct: h.costEur > 0 ? pnlEur / h.costEur : 0
      };
    })
    .sort((a, b) => b.valEur - a.valEur);

  const pnlEur = totalEur - totalCostEur;
  const pnlPct = totalCostEur > 0 ? pnlEur / totalCostEur : 0;

  return { totalEur, costEur: totalCostEur, pnlEur, pnlPct, holdings, timeline };
}
