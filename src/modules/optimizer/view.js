// src/modules/optimizer/view.js
export function renderOptimizerView(container, method, rows, sumTargets, ui) {
  const sumOk = Math.abs(sumTargets - 100) < 0.05;

  container.innerHTML = `
    <div class="card">
      <div class="hero-top" style="margin-bottom:14px;">
        <div>
          <h2 style="margin:0; font-size:18px;">Optimisation des cibles</h2>
          <p class="hero-label" style="margin-top:2px;">
            Calcul automatique ou ajustement manuel · Somme :
            <strong class="${sumOk ? "pos" : "neg"}">${sumTargets.toFixed(2)} %</strong>
          </p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <select id="optMethodSelect" style="padding:7px 10px; border-radius:8px; border:1px solid var(--border); background:var(--bg-subtle); color:var(--text-main);">
            <option value="max_sharpe" ${method === "max_sharpe" ? "selected" : ""}>Max Ratio Rend./Vol.</option>
            <option value="risk_parity" ${method === "risk_parity" ? "selected" : ""}>Parité de risque (Inverse Vol)</option>
            <option value="equal" ${method === "equal" ? "selected" : ""}>Équipondéré</option>
          </select>
          <button type="button" class="range-btn active" id="btnApplyOptimal">Appliquer les cibles optimales</button>
          <button type="button" class="range-btn" id="btnNormalizeTargets">Normaliser à 100 %</button>
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Actif</th>
              <th class="num">Vol. est.</th>
              <th class="num">Rend. est.</th>
              <th class="num">Poids actuel</th>
              <th class="num">Optimal (%)</th>
              <th class="num">Cible manuelle (%)</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r) => `
              <tr>
                <td><strong>${r.id}</strong></td>
                <td class="num">${ui.fmtPct(r.vol)}</td>
                <td class="num">${ui.fmtPct(r.ret)}</td>
                <td class="num">${r.currentPct.toFixed(2)} %</td>
                <td class="num pos" style="font-weight:600;">${r.optimalPct.toFixed(2)} %</td>
                <td class="num">
                  <input type="number" min="0" max="100" step="any" value="${r.manualPct}" data-manual-target="${r.id}"
                    style="width:82px; text-align:right; background:var(--bg-subtle); color:var(--text-main); border:1px solid var(--border); border-radius:6px; padding:4px 6px;" />
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
