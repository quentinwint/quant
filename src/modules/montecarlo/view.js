// src/modules/montecarlo/view.js
export function renderMonteCarloView(container, params, stats, ui) {
  container.innerHTML = `
    <div class="card">
      <div class="hero-top" style="margin-bottom:14px;">
        <div>
          <h2 style="margin:0; font-size:18px;">Simulation Monte Carlo</h2>
          <p class="hero-label" style="margin-top:2px;">Mouvement brownien géométrique · Valeurs continues · Jusqu'à 50 000 trajectoires</p>
        </div>
        <button type="button" class="range-btn active" id="btnRunMc">↻ Relancer simulation</button>
      </div>

      <form id="mcForm" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(140px, 1fr)); gap:10px; align-items:end; margin-bottom:16px; padding:12px; background:var(--bg-subtle); border-radius:10px;">
        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Horizon (années)
          <input type="number" name="years" min="1" max="50" step="any" value="${params.years}"
            style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);" />
        </label>
        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Trajectoires (max 50 000)
          <input type="number" name="paths" min="50" max="50000" step="100" value="${params.paths}"
            style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);" />
        </label>
        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Rendement ann. μ (%)
          <input type="number" name="muPct" step="any" value="${params.muPct}"
            style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);" />
        </label>
        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Volatilité ann. σ (%)
          <input type="number" name="sigmaPct" min="0.01" step="any" value="${params.sigmaPct}"
            style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);" />
        </label>
        <label style="display:flex; flex-direction:column; gap:4px; font-size:12px; color:var(--text-muted);">
          Apport mensuel (€)
          <input type="number" name="monthlyContrib" min="0" step="any" value="${params.monthlyContrib}"
            style="padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--bg-surface); color:var(--text-main);" />
        </label>
        <button type="submit" class="range-btn active" style="height:34px; font-weight:600;">Appliquer</button>
      </form>

      <div class="kpi-matrix">
        <div class="kpi-cell">
          <div class="kpi-title">Capital médian (P50)</div>
          <div class="kpi-main pos">${ui.fmtEur(stats.p50Final)}</div>
          <div class="kpi-sub" style="color:var(--text-muted);">À ${params.years} an(s)</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-title">Scénario prudent (P10)</div>
          <div class="kpi-main">${ui.fmtEur(stats.p10Final)}</div>
          <div class="kpi-sub" style="color:var(--text-muted);">10e percentile</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-title">Scénario favorable (P90)</div>
          <div class="kpi-main pos">${ui.fmtEur(stats.p90Final)}</div>
          <div class="kpi-sub" style="color:var(--text-muted);">90e percentile</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-title">Probabilité de gain</div>
          <div class="kpi-main ${stats.probGain >= 0.5 ? "pos" : "neg"}">${ui.fmtPct(stats.probGain)}</div>
          <div class="kpi-sub" style="color:var(--text-muted);">Vs total investi (${ui.fmtEur(stats.totalInvested)})</div>
        </div>
      </div>

      <div class="chart-wrap">
        <canvas id="mcChart"></canvas>
      </div>
    </div>
  `;
}
