// src/core/math.js
function safeNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toIsoDate(d) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
    .toISOString()
    .slice(0, 10);
}

function addDaysIso(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return toIsoDate(d);
}

function getPriceAtDate(assetId, dateStr, priceHistory, fallbackPrice) {
  const series = priceHistory?.[assetId];
  if (series && typeof series === "object") {
    if (Number.isFinite(Number(series[dateStr]))) return Number(series[dateStr]);
    const dates = Object.keys(series).sort();
    let lastValid = null;
    for (const d of dates) {
      if (d <= dateStr && Number.isFinite(Number(series[d]))) lastValid = Number(series[d]);
      if (d > dateStr) break;
    }
    if (lastValid !== null) return lastValid;
  }
  return Number.isFinite(Number(fallbackPrice)) && Number(fallbackPrice) > 0
    ? Number(fallbackPrice)
    : 0;
}

function getFxAtDate(currency, dateStr, fxHistory, fallbackFx) {
  if (!currency || currency === "EUR") return 1;
  if (currency === "USD" && fxHistory && typeof fxHistory === "object") {
    if (Number.isFinite(Number(fxHistory[dateStr]))) return Number(fxHistory[dateStr]);
    const dates = Object.keys(fxHistory).sort();
    let lastValid = null;
    for (const d of dates) {
      if (d <= dateStr && Number.isFinite(Number(fxHistory[d]))) lastValid = Number(fxHistory[d]);
      if (d > dateStr) break;
    }
    if (lastValid !== null) return lastValid;
  }
  return Number.isFinite(Number(fallbackFx)) && Number(fallbackFx) > 0 ? Number(fallbackFx) : 1;
}

export function computeRiskMetrics(timeline) {
  if (!timeline || timeline.length < 2) {
    return { volatilityAnn: 0, maxDrawdown: 0, sharpeLike: 0 };
  }

  const returns = [];
  let peak = -Infinity;
  let maxDrawdown = 0;

  for (let i = 0; i < timeline.length; i++) {
    const pt = timeline[i];
    if (pt.valueEur > peak) peak = pt.valueEur;
    if (peak > 0) {
      const dd = (pt.valueEur - peak) / peak;
      if (dd < maxDrawdown) maxDrawdown = dd;
    }

    if (i > 0) {
      const prev = timeline[i - 1];
      const flow = safeNum(pt.cashFlowEur, 0);
      const base = prev.valueEur + flow;
      if (base > 1e-6 && prev.valueEur > 1e-6) {
        const r = (pt.valueEur - base) / base;
        if (Number.isFinite(r) && r > -0.95 && r < 5) returns.push(r);
      }
    }
  }

  if (returns.length < 2) {
    return { volatilityAnn: 0, maxDrawdown: Math.abs(maxDrawdown), sharpeLike: 0 };
  }

  const mean = returns.reduce((s, r) => s + r, 0) / returns.length;
  const variance =
    returns.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / (returns.length - 1);
  const volatilityAnn = Math.sqrt(Math.max(0, variance)) * Math.sqrt(252);
  const annReturn = mean * 252;
  const sharpeLike = volatilityAnn > 1e-4 ? annReturn / volatilityAnn : 0;

  return {
    volatilityAnn,
    maxDrawdown: Math.abs(maxDrawdown),
    sharpeLike: Number.isFinite(sharpeLike) ? Math.max(-10, Math.min(10, sharpeLike)) : 0
  };
}

export function computeTWRSeries(timeline) {
  if (!timeline || !timeline.length) return [];
  let chain = 1.0;
  const out = [];

  for (let i = 0; i < timeline.length; i++) {
    const curr = timeline[i];
    if (i > 0) {
      const prev = timeline[i - 1];
      const base = prev.valueEur + safeNum(curr.cashFlowEur, 0);
      if (base > 1e-6 && prev.valueEur > 1e-6) {
        const r = (curr.valueEur - base) / base;
        if (Number.isFinite(r) && r > -0.99 && r < 5) {
          chain *= 1 + r;
        }
      }
    }
    out.push({
      date: curr.date,
      perfPct: chain - 1
    });
  }
  return out;
}

export function computeTWR(timeline) {
  const series = computeTWRSeries(timeline);
  return series.length ? series[series.length - 1].perfPct : 0;
}

export function computeMWR(positions, assets, currentValueEur, asOfDateStr) {
  if (!positions.length || currentValueEur <= 0) return 0;
  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const sorted = [...positions].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const t0 = new Date(`${sorted[0].date}T00:00:00Z`).getTime();
  const tEnd = new Date(`${asOfDateStr}T00:00:00Z`).getTime();
  const MS_PER_YEAR = 365.25 * 86400000;

  const flows = sorted.map((tx) => {
    const meta = assetMap.get(tx.asset);
    const fxTx = safeNum(tx.fx, safeNum(meta?.fxToEur, 1)) || 1;
    const feeEur = Math.max(0, safeNum(tx.fee, 0));
    const qty = Math.max(0, safeNum(tx.qty, 0));
    const price = Math.max(0, safeNum(tx.price, 0));
    const amtEur =
      tx.type === "ACHAT"
        ? -(qty * price * fxTx + feeEur)
        : Math.max(0, qty * price * fxTx - feeEur);
    return {
      yr: Math.max(0, (new Date(`${tx.date}T00:00:00Z`).getTime() - t0) / MS_PER_YEAR),
      cf: amtEur
    };
  });

  const totalYears = Math.max(0.01, (tEnd - t0) / MS_PER_YEAR);
  flows.push({ yr: totalYears, cf: Math.max(0, safeNum(currentValueEur, 0)) });

  let r = 0.08;
  for (let iter = 0; iter < 60; iter++) {
    let npv = 0;
    let dnpv = 0;
    for (const f of flows) {
      const disc = Math.pow(1 + r, f.yr);
      npv += f.cf / disc;
      if (f.yr > 0) dnpv -= (f.yr * f.cf) / (disc * (1 + r));
    }
    if (Math.abs(dnpv) < 1e-12) break;
    const step = npv / dnpv;
    r = Math.max(-0.95, Math.min(5.0, r - step));
    if (Math.abs(step) < 1e-7) break;
  }
  return Number.isFinite(r) ? r : 0;
}

export function computePortfolioSummary(positions, assets, priceHistory = {}, fxHistory = {}) {
  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const sorted = [...positions].sort((a, b) => String(a.date).localeCompare(String(b.date)));

  const txByDate = new Map();
  for (const tx of sorted) {
    if (!tx.date) continue;
    if (!txByDate.has(tx.date)) txByDate.set(tx.date, []);
    txByDate.get(tx.date).push(tx);
  }

  const today = toIsoDate(new Date());
  const startDate = sorted[0]?.date || today;

  const acc = new Map();
  for (const a of assets) {
    const px = safeNum(a.currentPrice, 0);
    acc.set(a.id, {
      id: a.id,
      name: a.name || a.id,
      currency: a.currency || "EUR",
      qty: 0,
      costNative: 0,
      costEur: 0,
      fxNow: safeNum(a.fxToEur, 1) || 1,
      priceNow: px,
      lastTxPrice: px
    });
  }

  let netInvestedEur = 0;
  let totalFeesEur = 0;
  const timeline = [];

  let curDate = startDate;
  let guard = 0;
  while (curDate <= today && guard < 4000) {
    guard++;
    const dayTxs = txByDate.get(curDate) || [];
    let dayCashFlowEur = 0;

    for (const tx of dayTxs) {
      const meta = assetMap.get(tx.asset);
      const fxTx = safeNum(tx.fx, safeNum(meta?.fxToEur, 1)) || 1;
      const fxNow = safeNum(meta?.fxToEur, fxTx) || fxTx;
      const qty = Math.max(0, safeNum(tx.qty, 0));
      const price = Math.max(0, safeNum(tx.price, 0));
      const feeEur = Math.max(0, safeNum(tx.fee, 0));
      totalFeesEur += feeEur;

      if (!acc.has(tx.asset)) {
        acc.set(tx.asset, {
          id: tx.asset,
          name: meta?.name || tx.asset,
          currency: meta?.currency || "EUR",
          qty: 0,
          costNative: 0,
          costEur: 0,
          fxNow,
          priceNow: safeNum(meta?.currentPrice, price),
          lastTxPrice: price
        });
      }

      const h = acc.get(tx.asset);
      h.fxNow = fxNow;
      if (safeNum(meta?.currentPrice, 0) > 0) h.priceNow = Number(meta.currentPrice);
      h.lastTxPrice = price;

      if (tx.type === "ACHAT") {
        const grossEur = qty * price * fxTx + feeEur;
        h.qty += qty;
        h.costNative += qty * price;
        h.costEur += grossEur;
        netInvestedEur += grossEur;
        dayCashFlowEur += grossEur;
      } else {
        const soldRatio = h.qty > 0 ? Math.min(1, qty / h.qty) : 0;
        const proceedsEur = Math.max(0, qty * price * fxTx - feeEur);
        h.qty = Math.max(0, h.qty - qty);
        if (h.qty <= 1e-9 || soldRatio >= 1) {
          h.qty = 0;
          h.costNative = 0;
          h.costEur = 0;
        } else {
          h.costNative = Math.max(0, h.costNative * (1 - soldRatio));
          h.costEur = Math.max(0, h.costEur * (1 - soldRatio));
        }
        netInvestedEur -= proceedsEur;
        dayCashFlowEur -= proceedsEur;
      }
    }

    const valueEur = [...acc.values()].reduce((sum, h) => {
      if (h.qty <= 1e-9) return sum;
      const fallback = curDate === today && h.priceNow > 0 ? h.priceNow : h.lastTxPrice;
      const px = getPriceAtDate(h.id, curDate, priceHistory, fallback);
      const fxDay = curDate === today ? h.fxNow : getFxAtDate(h.currency, curDate, fxHistory, h.fxNow);
      return sum + h.qty * px * fxDay;
    }, 0);

    const investedEur = Math.max(0, netInvestedEur);
    timeline.push({
      date: curDate,
      investedEur,
      valueEur,
      pnlEur: valueEur - investedEur,
      cashFlowEur: dayCashFlowEur
    });

    if (curDate === today) break;
    curDate = addDaysIso(curDate, 1);
  }

  let totalEur = 0;
  let totalCostEur = 0;

  const holdings = [...acc.values()]
    .filter((h) => h.qty > 1e-6)
    .map((h) => {
      const price = h.priceNow > 0 ? h.priceNow : h.lastTxPrice;
      const pruNative = h.qty > 0 ? h.costNative / h.qty : 0;
      const valEur = h.qty * price * h.fxNow;
      const pnlEur = valEur - h.costEur;
      totalEur += valEur;
      totalCostEur += h.costEur;
      return {
        ...h,
        price,
        pruNative,
        valEur,
        pnlEur,
        pnlPct: h.costEur > 0 ? pnlEur / h.costEur : 0
      };
    })
    .sort((a, b) => b.valEur - a.valEur);

  const perfSeries = computeTWRSeries(timeline);
  for (let i = 0; i < timeline.length; i++) {
    timeline[i].perfPct = perfSeries[i]?.perfPct ?? 0;
  }

  const pnlEur = totalEur - totalCostEur;
  const pnlPct = totalCostEur > 0 ? pnlEur / totalCostEur : 0;
  const twr = perfSeries.length ? perfSeries[perfSeries.length - 1].perfPct : 0;
  const mwrAnnual = computeMWR(sorted, assets, totalEur, today);
  const risk = computeRiskMetrics(timeline);

  return {
    totalEur,
    costEur: totalCostEur,
    totalFeesEur,
    pnlEur,
    pnlPct,
    twr,
    mwrAnnual,
    risk,
    holdings,
    timeline
  };
}
