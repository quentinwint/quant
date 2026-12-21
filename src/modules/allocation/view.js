// src/modules/allocation/view.js
export function renderAllocationView(container, rows, targets, ui) {
  container.innerHTML = `
    <div class="card">
      <h2 style="margin:0 0 4px; font-size:18px;">Répartition & Allocation</h2>
      <p class="hero-label" style="margin:0 0 16px;">Poids réels vs cibles (éditables)</p>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:18px; margin-bottom:18px;">
        <div class="chart-wrap" style="height:260px;"><canvas id="allocDonutChart"></canvas></div>
        <div class="chart-wrap" style="height:260px;"><canvas id="allocBucketChart"></canvas></div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Actif</th>
              <th>Poche</th>
              <th>Devise</th>
              <th class="num">Valeur</th>
              <th class="num">Poids réel</th>
              <th class="num">Cible (%)</th>
              <th class="num">Écart</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r) => {
              const target = targets[r.id] ?? 0;
              const diff = r.weightPct - target;
              return `
                <tr>
                  <td><strong>${r.id}</strong></td>
                  <td>${r.bucket}</td>
                  <td>${r.currency}</td>
                  <td class="num">${ui.fmtEur(r.valEur)}</td>
                  <td class="num">${r.weightPct.toFixed(1)} %</td>
                  <td class="num">
                    <input type="number" min="0" max="100" step="1" value="${target}" data-target-id="${r.id}"
                      style="width:66px; text-align:right; background:var(--bg-subtle); color:var(--text-main); border:1px solid var(--border); border-radius:6px; padding:4px 6px;" />
                  </td>
                  <td class="num ${diff >= 0 ? "pos" : "neg"}">${diff >= 0 ? "+" : ""}${diff.toFixed(1)} pp</td>
                </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
