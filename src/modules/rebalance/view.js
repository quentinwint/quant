// src/modules/rebalance/view.js
export function renderRebalanceView(container, rows, extraCash, targetSum, totalAfter, ui) {
  const sumOk = Math.abs(targetSum - 100) < 0.01;

  container.innerHTML = `
    <div class="card">
      <div class="hero-top" style="margin-bottom:14px;">
        <div>
          <h2 style="margin:0; font-size:18px;">Plan de Rebalancement</h2>
          <p class="hero-label" style="margin-top:2px;">
            Calcul basé sur les cibles de l'onglet Répartition · Total cibles :
            <strong class="${sumOk ? "pos" : "neg"}">${targetSum.toFixed(1)} %</strong>
          </p>
        </div>
        <form id="rebalanceCashForm" style="display:flex; gap:8px; align-items:center;">
          <input type="number" name="extraCash" min="0" step="50" value="${extraCash}"
            placeholder="Apport (€)"
            style="width:130px; padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-subtle); color:var(--text-main); text-align:right;" />
          <button type="submit" class="range-btn active">Simuler apport</button>
        </form>
      </div>

      <p class="hero-label" style="margin-bottom:12px;">
        Valeur totale projetée après apport : <strong>${ui.fmtEur(totalAfter)}</strong>
      </p>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Actif</th>
              <th class="num">Valeur actuelle</th>
              <th class="num">Cible (%)</th>
              <th class="num">Valeur cible</th>
              <th class="num">Action (€)</th>
              <th class="num">Parts est.</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r) => {
              const cls = r.deltaEur > 1 ? "pos" : r.deltaEur < -1 ? "neg" : "";
              const actionLabel = r.deltaEur > 1 ? "ACHETER" : r.deltaEur < -1 ? "VENDRE" : "OK";
              return `
                <tr>
                  <td><strong>${r.id}</strong></td>
                  <td class="num">${ui.fmtEur(r.valEur)}</td>
                  <td class="num">${r.targetPct.toFixed(1)} %</td>
                  <td class="num">${ui.fmtEur(r.targetEur)}</td>
                  <td class="num ${cls}" style="font-weight:600;">
                    ${actionLabel} ${r.deltaEur >= 0 ? "+" : ""}${ui.fmtEur(r.deltaEur)}
                  </td>
                  <td class="num">${r.deltaShares >= 0 ? "+" : ""}${r.deltaShares.toFixed(2)}</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
