// src/services/marketFeed.js
export async function refreshMarketPrices(state, workerUrl = "") {
  let updated = 0;

  // Garde-fou anti-NaN : garantit un prix et un FX numériques valides
  for (const asset of state.assets || []) {
    const p = Number(asset.currentPrice);
    if (!Number.isFinite(p) || p <= 0) {
      const lastTx = [...(state.positions || [])]
        .reverse()
        .find((tx) => tx.asset === asset.id && Number.isFinite(Number(tx.price)));
      asset.currentPrice = lastTx ? Number(lastTx.price) : 0;
    }
    const fx = Number(asset.fxToEur);
    if (!Number.isFinite(fx) || fx <= 0) {
      asset.fxToEur = asset.currency === "USD" ? 0.93 : 1;
    }
  }

  if (!workerUrl) {
    return { updated: 0, source: "fallback-local", timestamp: new Date().toISOString() };
  }

  try {
    const symbols = (state.assets || []).map((a) => a.id).join(",");
    const baseUrl = workerUrl.replace(/\/$/, "");
    const res = await fetch(`${baseUrl}/quotes?symbols=${encodeURIComponent(symbols)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();

    if (payload?.fx?.USD_EUR && Number.isFinite(Number(payload.fx.USD_EUR))) {
      const usdEur = Number(payload.fx.USD_EUR);
      for (const a of state.assets || []) {
        if (a.currency === "USD") a.fxToEur = usdEur;
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    state.priceHistory = state.priceHistory || {};

    for (const a of state.assets || []) {
      const q = payload?.quotes?.[a.id];
      const price = Number(q?.price);
      if (Number.isFinite(price) && price > 0) {
        a.currentPrice = price;
        state.priceHistory[a.id] = state.priceHistory[a.id] || {};
        state.priceHistory[a.id][today] = price;
        updated++;
      }
    }

    return { updated, source: "worker", timestamp: new Date().toISOString() };
  } catch {
    return { updated: 0, source: "fallback-error", timestamp: new Date().toISOString() };
  }
}
