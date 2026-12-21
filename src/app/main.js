// src/app/main.js
import { loadPortfolioState, resetPortfolioState, savePortfolioState } from "../core/storage.js";
import { mountPortfolioModule } from "../modules/portfolio/index.js";
import { refreshMarketPrices } from "../services/marketFeed.js";

const WORKER_URL = "https://quantlab-market-proxy.<ton-sous-domaine>.workers.dev";

const DEFAULT_STATE = {
  assets: [
    { id: "JEDI", name: "VanEck Space Innovators UCITS ETF", currency: "EUR", fxToEur: 1.0, currentPrice: 75.46 },
    { id: "SPCX", name: "Space Exploration Technologies Corp", currency: "USD", fxToEur: 0.87, currentPrice: 107.00 },
    { id: "MSE", name: "Amundi EURO STOXX 50 II UCITS ETF Acc", currency: "EUR", fxToEur: 1.0, currentPrice: 74.11 },
    { id: "IWDA", name: "iShares Core MSCI World UCITS ETF USD (Acc)", currency: "EUR", fxToEur: 1.0, currentPrice: 127.79 },
    { id: "ANT", name: "Anthropic, PBC", currency: "USD", fxToEur: 0.93, currentPrice: 95.525 },
    { id: "5MVL", name: "iShares Edge MSCI EM Value Factor UCITS ETF", currency: "EUR", fxToEur: 1.0, currentPrice: 87.17 },
    { id: "IEVL", name: "iShares Edge MSCI Europe Value Factor UCITS ETF", currency: "EUR", fxToEur: 1.0, currentPrice: 13.99 },
    { id: "XDEV", name: "Xtrackers MSCI World Value UCITS ETF 1C", currency: "EUR", fxToEur: 1.0, currentPrice: 72.86 }
  ],
  positions: [
    { date: "2026-08-06", asset: "SPCX", type: "ACHAT", qty: 2, price: 107.00, fx: 0.87, fee: 0 },
    { date: "2026-08-06", asset: "MSE", type: "ACHAT", qty: 4, price: 74.11, fx: 1.00, fee: 0 },
    { date: "2026-08-07", asset: "JEDI", type: "ACHAT", qty: 3, price: 75.46, fx: 1.00, fee: 0 },
    { date: "2026-08-31", asset: "IWDA", type: "ACHAT", qty: 3, price: 127.79, fx: 1.00, fee: 0 },
    { date: "2026-08-31", asset: "5MVL", type: "ACHAT", qty: 2, price: 87.17, fx: 1.00, fee: 0 },
    { date: "2026-08-31", asset: "IEVL", type: "ACHAT", qty: 18, price: 13.99, fx: 1.00, fee: 0 },
    { date: "2026-08-31", asset: "XDEV", type: "ACHAT", qty: 3, price: 72.86, fx: 1.00, fee: 0 },
    { date: "2026-12-18", asset: "ANT", type: "ACHAT", qty: 4, price: 95.525, fx: 0.93, fee: 0 }
  ],
  priceHistory: {},
  manualOverrides: {
  SPCX: 107.0,
  ANT: 95.525
}

};

let state = loadPortfolioState(DEFAULT_STATE);

const ui = {
  theme: localStorage.getItem("ql_theme") || "dark",
  range: "All",
  mode: "value",
  fmtEur: (v) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(Number.isFinite(v) ? v : 0),
  fmtNative: (v, ccy) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: ccy || "EUR" }).format(Number.isFinite(v) ? v : 0),
  fmtPct: (v) => `${((Number.isFinite(v) ? v : 0) * 100).toFixed(2)} %`
};

function handleReset() {
  state = resetPortfolioState(DEFAULT_STATE);
  mount();
}

function mount() {
  document.documentElement.setAttribute("data-theme", ui.theme);
  const root = document.getElementById("app");
  root.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand">QuantLab</div>
        <nav>
          <button class="nav-item active">Mon Portefeuille</button>
        </nav>
        <button id="themeBtn" class="pill-theme">${ui.theme === "dark" ? "☀ Thème clair" : "🌙 Thème sombre"}</button>
      </aside>
      <main id="viewHost" class="main-content"></main>
    </div>
  `;

  mountPortfolioModule(
    document.getElementById("viewHost"),
    state,
    ui,
    () => {
      savePortfolioState(state);
      mount();
    },
    handleReset
  );

  document.getElementById("themeBtn").addEventListener("click", () => {
    ui.theme = ui.theme === "dark" ? "light" : "dark";
    localStorage.setItem("ql_theme", ui.theme);
    mount();
  });
}

async function syncPrices() {
  const res = await refreshMarketPrices(state, WORKER_URL);
  if (res.updated > 0) {
    savePortfolioState(state);
    mount();
  }
}

mount();
syncPrices();
setInterval(syncPrices, 300_000);
