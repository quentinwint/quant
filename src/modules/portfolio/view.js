// src/modules/portfolio/view.js
export function renderPortfolioView(container, data, ui) {
  const { totalEur, costEur, pnlEur, pnlPct, holdings, series } = data;
  const isPos = pnlEur >= 0;

  container.innerHTML = `
    <div class="card">
      <div class="range-bar">
        ${["All", "YTD", "1A", "1M", "1S"].map((r) => `
          <button class="range-btn ${ui.range === r ? "active" : ""}" data-range="${r}">${r}</button>
        `).join("")}
      </div>

      <div class="hero-top">
        <div>
          <p class="hero-label">Portefeuille · Performance depuis le premier achat</p>
          <h1 class="hero-value">${ui.fmtEur(totalEur)}</h1>
          <p class="hero-delta ${isPos ? "pos" : "neg"}">
            ${isPos ? "↗" : "↘"} ${ui.fmtPct(pnlPct)} (${isPos ? "+" : ""}${ui.fmtEur(pnlEur)})
          </p>
        </div>

        <div class="segmented" role="tablist">
          <button class="${ui.mode === "value" ? "active" : ""}" data-mode="value">Valeur</button>
          <button class="${ui.mode === "pnl" ? "active" : ""}" data-mode="pnl">Profit / perte</button>
        </div>
      </div>

      <div class="chart-wrap">
        <canvas id="pfLineChart"></canvas>
      </div>
    </div>

    <div class="card">
      <div class="hero-top" style="margin-bottom:10px;">
        <div>
          <h2 style="margin:0; font-size:17px;">Investissements</h2>
          <p class="hero-label" style="margin-top:2px;">Positions actives · Valorisation en EUR</p>
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Actif</th>
              <th class="num">Prix</th>
              <th class="num">Valeur d'achat</th>
              <th class="num">Valeur actuelle</th>
              <th class="num">Profit / perte</th>
            </tr>
          </thead>
          <tbody>
            ${holdings.map((h) => `
              <tr>
                <td>
                  <div class="row-title">
                    <span class="badge-ticker">${h.id.slice(0, 4)}</span>
                    <div>
                      <div style="font-weight:600;">${h.name}</div>
                      <div class="row-sub">${h.id} · ${h.qty} part${h.qty > 1 ? "s" : ""}</div>
                    </div>
                  </div>
                </td>
                <td class="num">${ui.fmtNative(h.price, h.currency)}</td>
                <td class="num">${ui.fmtEur(h.costEur)}</td>
                <td class="num" style="font-weight:600;">${ui.fmtEur(h.valEur)}</td>
                <td class="num ${h.pnlEur >= 0 ? "pos" : "neg"}">
                  ${h.pnlEur >= 0 ? "+" : ""}${ui.fmtEur(h.pnlEur)}
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
