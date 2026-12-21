// src/modules/portfolio/view.js
export function renderPortfolioView(container, data, ui, assets = [], positions = [], meta = {}) {
  const {
    totalEur,
    costEur = 0,
    totalFeesEur = 0,
    pnlEur,
    pnlPct,
    twr = 0,
    risk = {},
    holdings
  } = data;

  const isPos = pnlEur >= 0;
  const volAnn = risk.volatilityAnn ?? 0;
  const sharpeLike = risk.sharpeLike ?? 0;
  const riskLabel = sharpeLike >= 1 ? "Strong" : sharpeLike >= 0.5 ? "Moderate" : "Low";
  const priceContribPp = (twr * 100).toFixed(2);
  const costEurNeg = totalFeesEur > 0 ? -totalFeesEur : 0;

  const syncLabel = meta.lastPriceSync
    ? `Sync : ${new Date(meta.lastPriceSync).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
    : "Cours locaux";

  container.innerHTML = `
    <div class="card">
      <div class="range-bar" style="justify-content:space-between; align-items:center;">
        <div style="display:flex; flex-wrap:wrap; gap:6px;">
          ${["All", "YTD", "1A", "MTD", "1M", "1S", "1J"].map((r) => `
            <button class="range-btn ${ui.range === r ? "active" : ""}" data-range="${r}">${r}</button>
          `).join("")}
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span class="hero-label" style="margin:0;">${syncLabel}</span>
          <button type="button" class="range-btn active" id="btnRefreshPrices" ${meta.isSyncing ? "disabled" : ""}>
            ${meta.isSyncing ? "Chargement..." : "↻ Recharger prix"}
          </button>
        </div>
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
          <button class="${ui.mode === "value" ? "active" : ""}" data-mode="value">Value</button>
          <button class="${ui.mode === "pnl" ? "active" : ""}" data-mode="pnl">Profit/loss</button>
          <button class="${ui.mode === "performance" ? "active" : ""}" data-mode="performance">Performance</button>
        </div>
      </div>

      <div class="chart-wrap">
        <canvas id="pfLineChart"></canvas>
      </div>
    </div>

    <div class="kpi-matrix">
      <div class="kpi-cell">
        <div class="kpi-title">Portfolio performance</div>
        <div class="kpi-main ${twr >= 0 ? "pos" : "neg"}">${ui.fmtPct(twr)}</div>
        <div class="kpi-sub ${isPos ? "pos" : "neg"}">${isPos ? "+" : ""}${ui.fmtEur(pnlEur)}</div>
      </div>
      <div class="kpi-cell">
        <div class="kpi-title">Volatility</div>
        <div class="kpi-main">${ui.fmtPct(volAnn)}</div>
        <div class="kpi-sub" style="color:var(--text-muted);">Annualisée</div>
      </div>
      <div class="kpi-cell">
        <div class="kpi-title">Risk-adjusted return</div>
        <div class="kpi-main">${sharpeLike.toFixed(2)}</div>
        <div class="kpi-sub" style="color:var(--text-muted); text-decoration:underline; text-decoration-style:dotted;">${riskLabel}</div>
      </div>
      <div class="kpi-cell">
        <div class="kpi-title">Active return</div>
        <div class="kpi-main" style="color:var(--text-muted);">—</div>
        <div class="kpi-sub" style="color:var(--text-muted);">Voir onglet Benchmark</div>
      </div>
      <div class="kpi-cell">
        <div class="kpi-title">Net invested capital</div>
        <div class="kpi-main">${ui.fmtEur(costEur)}</div>
        <div class="kpi-sub" style="color:var(--text-muted);">Coût net</div>
      </div>
      <div class="kpi-cell">
        <div class="kpi-title">Price contribution</div>
        <div class="kpi-main ${twr >= 0 ? "pos" : "neg"}">${twr >= 0 ? "+" : ""}${priceContribPp} pp</div>
        <div class="kpi-sub ${isPos ? "pos" : "neg"}">${isPos ? "+" : ""}${ui.fmtEur(pnlEur)}</div>
      </div>
      <div class="kpi-cell">
        <div class="kpi-title">Income contribution</div>
        <div class="kpi-main">0 pp</div>
        <div class="kpi-sub" style="color:var(--text-muted);">${ui.fmtEur(0)}</div>
      </div>
      <div class="kpi-cell">
        <div class="kpi-title">Cost contribution</div>
        <div class="kpi-main">0 pp</div>
        <div class="kpi-sub ${costEurNeg < 0 ? "neg" : ""}" style="${costEurNeg === 0 ? "color:var(--text-muted);" : ""}">${ui.fmtEur(costEurNeg)}</div>
      </div>
    </div>

    <div class="card">
      <div class="hero-top" style="margin-bottom:10px;">
        <div>
          <h2 style="margin:0; font-size:17px;">Investissements</h2>
          <p class="hero-label" style="margin-top:2px;">Cliquez sur une ligne pour voir le cours et l'historique</p>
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
              <tr class="clickable-row" data-asset-id="${h.id}">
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
                <td class="num">
                  <div>${ui.fmtEur(h.costEur)}</div>
                  <div class="row-sub" style="font-size:11.5px; color:var(--text-muted);">
                    (${ui.fmtNative(h.pruNative, h.currency)} / part)
                  </div>
                </td>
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
    <div id="assetModalHost"></div>
  `;
}

export function renderAssetModal(holding, priceHistory, manualOverride, ui) {
  if (!holding) return "";
  const series = priceHistory?.[holding.id] || {};
  const entries = Object.entries(series).sort((a, b) => a[0].localeCompare(b[0])).slice(-10);

  return `
    <div class="modal-backdrop" id="assetModalBackdrop">
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div>
            <h3 style="margin:0; font-size:18px;">${holding.name}</h3>
            <p class="hero-label" style="margin:2px 0 0;">${holding.id} · Devise ${holding.currency}</p>
          </div>
          <button type="button" class="range-btn" id="btnCloseAssetModal">✕</button>
        </div>

        <div class="modal-grid">
          <div class="modal-stat">
            <div class="hero-label">Cours actuel</div>
            <div style="font-size:18px; font-weight:700;">${ui.fmtNative(holding.price, holding.currency)}</div>
          </div>
          <div class="modal-stat">
            <div class="hero-label">PRU unitaire</div>
            <div style="font-size:18px; font-weight:700;">${ui.fmtNative(holding.pruNative, holding.currency)}</div>
          </div>
          <div class="modal-stat">
            <div class="hero-label">Taux FX vers EUR</div>
            <div style="font-weight:600;">${Number(holding.fxNow || 1).toFixed(4)}</div>
          </div>
          <div class="modal-stat">
            <div class="hero-label">Profit / perte</div>
            <div class="${holding.pnlEur >= 0 ? "pos" : "neg"}" style="font-weight:700;">
              ${holding.pnlEur >= 0 ? "+" : ""}${ui.fmtEur(holding.pnlEur)} (${ui.fmtPct(holding.pnlPct)})
            </div>
          </div>
        </div>

        <div class="chart-wrap" style="height:190px; margin-bottom:12px;">
          <canvas id="assetDetailChart"></canvas>
        </div>

        <form id="overridePriceForm" style="display:flex; gap:8px; align-items:center; margin-bottom:14px;">
          <input
            type="number"
            step="any"
            min="0"
            name="overridePrice"
            placeholder="Prix manuel (${holding.currency})"
            value="${manualOverride ? manualOverride : ""}"
            style="flex:1; padding:8px 10px; border-radius:8px; border:1px solid var(--border); background:var(--bg-subtle); color:var(--text-main);"
          />
          <button type="submit" class="range-btn active">Enregistrer</button>
          <button type="button" class="range-btn" id="btnClearOverride">Auto</button>
        </form>

        <div>
          <div class="hero-label" style="margin-bottom:6px;">Derniers points d'historique</div>
          ${
            entries.length
              ? `<div style="display:flex; flex-wrap:wrap; gap:6px;">
                  ${entries.map(([d, px]) => `
                    <span class="range-btn" style="background:var(--bg-subtle); cursor:default;">
                      ${d} : <strong>${ui.fmtNative(Number(px), holding.currency)}</strong>
                    </span>
                  `).join("")}
                </div>`
              : `<p class="hero-label" style="margin:0;">Aucun historique enregistré pour ce titre.</p>`
          }
        </div>
      </div>
    </div>
  `;
}

export function renderJournalCard(positions, assets, ui) {
  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const today = new Date().toISOString().slice(0, 10);

  return `
    <div class="card">
      <div class="hero-top" style="margin-bottom:12px;">
        <div>
          <h2 style="margin:0; font-size:17px;">Journal d'opérations</h2>
          <p class="hero-label" style="margin-top:2px;">${positions.length} opération(s) · Frais en EUR éditables inline</p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <button type="button" class="range-btn active" id="btnSavePortfolio">💾 Sauvegarder</button>
          <button type="button" class="range-btn active" id="btnExportOpsCsv">Export CSV</button>
          <button type="button" class="range-btn active" id="btnExportStateJson">Export JSON</button>
          <button type="button" class="range-btn active" id="btnImportCsvTrigger">Import CSV</button>
          <button type="button" class="range-btn neg" id="btnResetJournal">Reset</button>
          <input type="file" id="csvOpsInput" accept=".csv,.txt" style="display:none" />
        </div>
      </div>

      <form id="addTxForm" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(110px, 1fr)); gap:8px; align-items:end; margin-bottom:14px; padding:12px; background:var(--bg-subtle); border-radius:10px;">
        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Date
          <input type="date" name="date" value="${today}" required style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);" />
        </label>
        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Sens
          <select name="type" style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);">
            <option value="ACHAT">ACHAT</option>
            <option value="VENTE">VENTE</option>
          </select>
        </label>
        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Actif
          <select name="asset" style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);">
            ${assets.map((a) => `<option value="${a.id}">${a.id}</option>`).join("")}
          </select>
        </label>
        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Qté
          <input type="number" name="qty" step="any" min="0.0001" placeholder="1" required style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);" />
        </label>
        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Prix unitaire
          <input type="number" name="price" step="any" min="0.0001" placeholder="100.00" required style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);" />
        </label>
        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Frais (€)
          <input type="number" name="fee" step="0.01" min="0" value="0" style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);" />
        </label>
        <button type="submit" class="range-btn active" style="height:34px; font-weight:600;">+ Ajouter</button>
      </form>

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
              <th class="num">Frais (€)</th>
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
