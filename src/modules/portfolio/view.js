// src/modules/portfolio/view.js
export function renderPortfolioView(container, data, ui, assets = [], positions = []) {
  const { totalEur, pnlEur, pnlPct, twr = 0, mwrAnnual = 0, holdings } = data;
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
          <p class="hero-label" style="margin-top:6px;">
            TWR : <strong>${ui.fmtPct(twr)}</strong> · MWR / TRI (ann.) : <strong>${ui.fmtPct(mwrAnnual)}</strong>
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

    ${renderJournalCard(positions, assets, ui)}
  `;
}

export function renderJournalCard(positions, assets, ui) {
  const assetMap = new Map(assets.map((a) => [a.id, a]));
  return `
    <div class="card">
      <div class="hero-top" style="margin-bottom:12px;">
        <div>
          <h2 style="margin:0; font-size:17px;">Journal d'opérations</h2>
          <p class="hero-label" style="margin-top:2px;">${positions.length} opération(s) · Frais éditables inline</p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="range-btn active" id="btnExportOpsCsv">Export CSV</button>
          <button type="button" class="range-btn active" id="btnExportStateJson">Export JSON</button>
          <button type="button" class="range-btn active" id="btnImportCsvTrigger">Import CSV</button>
          <input type="file" id="csvOpsInput" accept=".csv,.txt" style="display:none" />
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Sens</th>
              <th>Actif</th>
              <th class="num">Qté</th>
              <th class="num">Prix</th>
              <th class="num">FX</th>
              <th class="num">Frais</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${positions.map((tx, idx) => {
              const ccy = assetMap.get(tx.asset)?.currency || "EUR";
              return `
                <tr>
                  <td>${tx.date}</td>
                  <td><span class="${tx.type === "ACHAT" ? "pos" : "neg"}" style="font-weight:600;">${tx.type}</span></td>
                  <td><strong>${tx.asset}</strong></td>
                  <td class="num">${tx.qty}</td>
                  <td class="num">${ui.fmtNative(tx.price, ccy)}</td>
                  <td class="num">${(tx.fx ?? 1).toFixed(2)}</td>
                  <td class="num">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value="${(Number(tx.fee) || 0).toFixed(2)}"
                      data-edit-fee="${idx}"
                      style="width:74px; text-align:right; background:var(--bg-subtle); color:var(--text-main); border:1px solid var(--border); border-radius:6px; padding:4px 6px;"
                    />
                  </td>
                  <td class="num">
                    <button type="button" class="range-btn neg" data-del-tx="${idx}" title="Supprimer">✕</button>
                  </td>
                </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
