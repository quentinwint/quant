// src/app/main.js
import { loadPortfolioState, resetPortfolioState, savePortfolioState } from "../core/storage.js";
import { mountAllocationModule } from "../modules/allocation/index.js";
import { mountBenchmarkModule } from "../modules/benchmark/index.js";
import { mountPortfolioModule } from "../modules/portfolio/index.js";
import { refreshMarketPrices } from "../services/marketFeed.js";
import { mountMonteCarloModule } from "../modules/montecarlo/index.js";
import { mountRebalanceModule } from "../modules/rebalance/index.js";
import { mountOptimizerModule } from "../modules/optimizer/index.js";



const WORKER_URL = "https://quantlab-market-proxy.quentinwint.workers.dev";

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
  manualOverrides: {
    SPCX: 107.0,
    ANT: 95.525
  },
  benchmarkId: "IWDA",
  allocationTargets: {},
  priceHistory: {},
  fxHistory: {}
};

let state = loadPortfolioState(DEFAULT_STATE);
let isSyncing = false;

const ui = {
  tab: "portfolio",
  theme: localStorage.getItem("ql_theme") || "dark",
  range: "All",
  mode: "value",
  fmtEur: (v) =>
    new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(
      Number.isFinite(v) ? v : 0
    ),
  fmtNative: (v, ccy) =>
    new Intl.NumberFormat("fr-FR", { style: "currency", currency: ccy || "EUR" }).format(
      Number.isFinite(v) ? v : 0
    ),
  fmtPct: (v) => `${((Number.isFinite(v) ? v : 0) * 100).toFixed(2)} %`
};

function handleReset() {
  state = resetPortfolioState(DEFAULT_STATE);
  mount();
}

async function syncPrices() {
  if (isSyncing) return;
  isSyncing = true;
  mount();
  const res = await refreshMarketPrices(state, WORKER_URL, ["IWDA", "MSE", "JEDI", "XDEV"]);
  isSyncing = false;
  savePortfolioState(state);
  mount();
  return res;
}

function mount() {
  document.documentElement.setAttribute("data-theme", ui.theme);
  const root = document.getElementById("app");
  root.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand">QuantLab</div>
        <nav>
          <button class="nav-item ${ui.tab === "portfolio" ? "active" : ""}" data-tab="portfolio">Mon Portefeuille</button>
          <button class="nav-item ${ui.tab === "benchmark" ? "active" : ""}" data-tab="benchmark">Benchmark</button>
          <button class="nav-item ${ui.tab === "allocation" ? "active" : ""}" data-tab="allocation">Répartition</button>
          <button class="nav-item ${ui.tab === "montecarlo" ? "active" : ""}" data-tab="montecarlo">Monte Carlo</button>
          <button class="nav-item ${ui.tab === "rebalance" ? "active" : ""}" data-tab="rebalance">Rebalancements</button>
          <button class="nav-item ${ui.tab === "optimizer" ? "active" : ""}" data-tab="optimizer">Optimisation</button>


        </nav>
        <button id="themeBtn" class="pill-theme">${ui.theme === "dark" ? "☀ Thème clair" : "🌙 Thème sombre"}</button>
      </aside>
      <main id="viewHost" class="main-content"></main>
    </div>
  `;

  root.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.tab = btn.dataset.tab;
      mount();
    });
  });

  const host = document.getElementById("viewHost");
  const onChange = () => {
    savePortfolioState(state);
    mount();
  };

  if (ui.tab === "benchmark") {
    mountBenchmarkModule(host, state, ui, onChange);
  } else if (ui.tab === "allocation") {
    mountAllocationModule(host, state, ui, onChange);

  } else if (ui.tab === "montecarlo") {
    mountMonteCarloModule(host, state, ui, onChange);
  } else if (ui.tab === "rebalance") {
    mountRebalanceModule(host, state, ui, onChange);
    
  } else if (ui.tab === "optimizer") {
    mountOptimizerModule(host, state, ui, onChange);


  } else {
    mountPortfolioModule(host, state, ui, onChange, handleReset, syncPrices, {
      isSyncing,
      lastPriceSync: state.lastPriceSync
    });
  }

  document.getElementById("themeBtn").addEventListener("click", () => {
    ui.theme = ui.theme === "dark" ? "light" : "dark";
    localStorage.setItem("ql_theme", ui.theme);
    mount();
  });
}

mount();
syncPrices();
setInterval(syncPrices, 300_000);
