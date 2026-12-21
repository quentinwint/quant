// src/modules/rebalance/view.js
export function renderRebalanceView(container, model, ui) {
  const {
    strategy,
    thresholdPp,
    cadenceMonths,
    extraCash,
    feePerOrder,
    targetSum,
    proposals,
    selectedProposalId,
    triggeredCount
  } = model;

  const activeProposal =
    proposals.find((p) => p.id === selectedProposalId) || proposals[0];
  const sumOk = Math.abs(targetSum - 100) < 0.05;

  container.innerHTML = `
    <div class="card">
      <div class="hero-top" style="margin-bottom:14px;">
        <div>
          <h2 style="margin:0; font-size:18px;">Plan de Rebalancement</h2>
          <p class="hero-label" style="margin-top:2px;">
            Parts entières · Ventes plafonnées au stock · Total cibles :
            <strong class="${sumOk ? "pos" : "neg"}">${targetSum.toFixed(2)} %</strong>
            · Actifs déclenchés : <strong>${triggeredCount}</strong>
          </p>
        </div>
      </div>

      <form id="rebalanceConfigForm" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(135px, 1fr)); gap:10px; align-items:end; margin-bottom:16px; padding:12px; background:var(--bg-subtle); border-radius:10px;">
        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Stratégie
          <select name="strategy" style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);">
            <option value="threshold" ${strategy === "threshold" ? "selected" : ""}>Par seuil</option>
            <option value="time" ${strategy === "time" ? "selected" : ""}>Temporelle</option>
            <option value="hybrid" ${strategy === "hybrid" ? "selected" : ""}>Hybride (temps + seuil)</option>
          </select>
        </label>

        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Seuil (pp)
          <input type="number" name="thresholdPp" min="0" max="100" step="any" value="${thresholdPp}"
            style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);" />
        </label>

        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Fenêtre (mois)
          <input type="number" name="cadenceMonths" min="1" max="60" step="any" value="${cadenceMonths}"
            style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);" />
        </label>

        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Apport cash (€)
          <input type="number" name="extraCash" min="0" step="any" value="${extraCash}"
            style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);" />
        </label>

        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Frais / ordre (€)
          <input type="number" name="feePerOrder" min="0" step="any" value="${feePerOrder}"
            style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);" />
        </label>

        <button type="submit" class="range-btn active" style="height:34px; font-weight:600;">Calculer</button>
      </form>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(250px, 1fr)); gap:12px; margin-bottom:18px;">
        ${proposals.map((p) => {
          const isSelected = p.id === activeProposal.id;
          return `
            <div class="card" style="margin:0; padding:14px; cursor:pointer; border:1.5px solid ${isSelected ? "var(--accent)" : "var(--border)"};" data-select-proposal="${p.id}">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                <strong style="font-size:14px;">${p.label}</strong>
                <span class="badge-ticker">${isSelected ? "Actif" : "Voir"}</span>
              </div>
              <p class="hero-label" style="margin:0 0 10px;">${p.description}</p>
              <div style="display:grid; grid-template-columns:repeat(2, 1fr); gap:6px; font-size:12px;">
                <div>Rend. att. : <strong class="pos">${ui.fmtPct(p.metrics.expectedReturn)}</strong></div>
                <div>Vol. est. : <strong>${ui.fmtPct(p.metrics.expectedVol)}</strong></div>
                <div>Ratio R/V : <strong>${p.metrics.riskAdj.toFixed(2)}</strong></div>
                <div>Écart moy. : <strong>${p.metrics.meanAbsDriftPp.toFixed(2)} pp</strong></div>
                <div>Frais est. : <strong>${ui.fmtEur(p.metrics.estFeesEur)}</strong></div>
                <div>Cash rest. : <strong>${ui.fmtEur(p.metrics.residualCashEur)}</strong></div>
              </div>
            </div>
          `;
        }).join("")}
      </div>

      <h3 style="margin:0 0 8px; font-size:15px;">Détail — ${activeProposal.label}</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Actif</th>
              <th class="num">Détenu</th>
              <th class="num">Poids réel</th>
              <th class="num">Cible</th>
              <th class="num">Ordre (parts)</th>
              <th class="num">Montant (€)</th>
              <th class="num">Poids post-reb.</th>
            </tr>
          </thead>
          <tbody>
            ${activeProposal.rows.map((r) => {
              const cls = r.sharesDelta > 0 ? "pos" : r.sharesDelta < 0 ? "neg" : "";
              const action =
                r.sharesDelta > 0
                  ? `ACHETER +${r.sharesDelta}`
                  : r.sharesDelta < 0
                    ? `VENDRE ${r.sharesDelta}`
                    : "CONSERVER 0";
              return `
                <tr>
                  <td><strong>${r.id}</strong></td>
                  <td class="num">${r.currentQty}</td>
                  <td class="num">${r.currentWeightPct.toFixed(2)} %</td>
                  <td class="num">${r.targetPct.toFixed(2)} %</td>
                  <td class="num ${cls}" style="font-weight:600;">${action}</td>
                  <td class="num ${cls}">${r.amountEur >= 0 ? "+" : ""}${ui.fmtEur(r.amountEur)}</td>
                  <td class="num">${r.postWeightPct.toFixed(2)} %</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
