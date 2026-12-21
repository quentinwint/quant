// src/modules/benchmark/view.js
export function renderBenchmarkView(container, data, ui) {
  const { benchmarkId, activeReturn, trackingError, infoRatio, portfolioReturn, benchReturn } = data;
  const isOut = activeReturn >= 0;

  container.innerHTML = `
    <div class="card">
      <div class="hero-top" style="margin-bottom:14px;">
        <div>
          <h2 style="margin:0; font-size:18px;">Benchmark & Active Return</h2>
          <p class="hero-label" style="margin-top:2px;">Comparaison TWR journalière vs indice de référence</p>
        </div>
        <select id="benchSelect" style="padding:7px 10px; border-radius:8px; border:1px solid var(--border); background:var(--bg-subtle); color:var(--text-main);">
          ${["IWDA", "MSE", "JEDI", "XDEV"].map((id) => `
            <option value="${id}" ${benchmarkId === id ? "selected" : ""}>${id}</option>
          `).join("")}
        </select>
      </div>

      <div class="kpi-matrix">
        <div class="kpi-cell">
          <div class="kpi-title">Active return</div>
          <div class="kpi-main ${isOut ? "pos" : "neg"}">${isOut ? "+" : ""}${ui.fmtPct(activeReturn)}</div>
          <div class="kpi-sub" style="color:var(--text-muted);">Portefeuille ${ui.fmtPct(portfolioReturn)} vs ${benchmarkId} ${ui.fmtPct(benchReturn)}</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-title">Tracking error (ann.)</div>
          <div class="kpi-main">${ui.fmtPct(trackingError)}</div>
          <div class="kpi-sub" style="color:var(--text-muted);">Écart-type différentiel</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-title">Information ratio</div>
          <div class="kpi-main">${infoRatio.toFixed(2)}</div>
          <div class="kpi-sub" style="color:var(--text-muted);">Active / TE</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-title">Indice</div>
          <div class="kpi-main">${benchmarkId}</div>
          <div class="kpi-sub" style="color:var(--text-muted);">Base 0 %</div>
        </div>
      </div>

      <div class="chart-wrap">
        <canvas id="benchChart"></canvas>
      </div>
    </div>
  `;
}
