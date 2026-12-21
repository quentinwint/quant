// src/services/marketFeed.js
export async function refreshMarketPrices(state, workerUrl = "", extraSymbols = []) {
  let updated = 0;
  state.manualOverrides = state.manualOverrides || {};
  state.priceHistory = state.priceHistory || {};
  state.fxHistory = state.fxHistory || {};

  for (const asset of state.assets || []) {
    const override = Number(state.manualOverrides[asset.id]);
    if (Number.isFinite(override) && override > 0) {
      asset.currentPrice = override;
    } else {
      const p = Number(asset.currentPrice);
      if (!Number.isFinite(p) || p <= 0) {
        const lastTx = [...(state.positions || [])]
          .reverse()
          .find((tx) => tx.asset === asset.id && Number.isFinite(Number(tx.price)));
        asset.currentPrice = lastTx ? Number(lastTx.price) : 0;
      }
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
    const baseSymbols = (state.assets || []).map((a) => a.id);
    const symbols = [...new Set([...baseSymbols, ...extraSymbols])].join(",");
    const baseUrl = workerUrl.replace(/\/$/, "");
    const res = await fetch(`${baseUrl}/quotes?symbols=${encodeURIComponent(symbols)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();

    const usdEur = Number(payload?.fx?.USD_EUR);
    if (Number.isFinite(usdEur) && usdEur > 0) {
      for (const a of state.assets || []) {
        if (a.currency === "USD") a.fxToEur = usdEur;
      }
    }
    if (payload?.fx?.history && typeof payload.fx.history === "object") {
      Object.assign(state.fxHistory, payload.fx.history);
    }

    const today = new Date().toISOString().slice(0, 10);

    for (const sym of [...new Set([...baseSymbols, ...extraSymbols])]) {
      const q = payload?.quotes?.[sym];
      const price = Number(q?.price);
      if (!Number.isFinite(price) || price <= 0) continue;

      state.priceHistory[sym] = state.priceHistory[sym] || {};
      if (q.history && typeof q.history === "object") {
        Object.assign(state.priceHistory[sym], q.history);
      }
      state.priceHistory[sym][today] = price;

      const asset = (state.assets || []).find((a) => a.id === sym);
      const override = Number(state.manualOverrides[sym]);
      if (asset && !(Number.isFinite(override) && override > 0)) {
        asset.currentPrice = price;
        updated++;
      }
    }

    state.lastPriceSync = payload?.timestamp || new Date().toISOString();
    return { updated, source: "worker", timestamp: state.lastPriceSync };
  } catch {
    return { updated: 0, source: "fallback-error", timestamp: new Date().toISOString() };
  }
}
