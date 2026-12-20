// src/app/main.js
import { renderPortfolioView } from "../modules/portfolio/view.js";

const ui = {
  theme: localStorage.getItem("ql_theme") || "dark",
  range: "All",
  mode: "value",
  fmtEur: (v) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(v),
  fmtNative: (v, ccy) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: ccy || "EUR" }).format(v),
  fmtPct: (v) => `${(v * 100).toFixed(2)} %`
};

const demoData = {
  totalEur: 2436.25,
  costEur: 2210.00,
  pnlEur: 226.25,
  pnlPct: 0.1024,
  holdings: [
    { id: "IWDA", name: "iShares Core MSCI World UCITS ETF", qty: 3, price: 127.79, currency: "EUR", costEur: 383.37, valEur: 383.37, pnlEur: 0 },
    { id: "SPCX", name: "Space Exploration Technologies Corp", qty: 2, price: 107.00, currency: "USD", costEur: 186.18, valEur: 199.02, pnlEur: 12.84 },
    { id: "ANT", name: "Anthropic, PBC", qty: 4, price: 95.525, currency: "USD", costEur: 355.35, valEur: 378.10, pnlEur: 22.75 }
  ],
  series: []
};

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

  renderPortfolioView(document.getElementById("viewHost"), demoData, ui);

  document.getElementById("themeBtn").addEventListener("click", () => {
    ui.theme = ui.theme === "dark" ? "light" : "dark";
    localStorage.setItem("ql_theme", ui.theme);
    mount();
  });
}

mount();
