// src/core/storage.js
const KEY = "quantlab_v1_state";

export function loadPortfolioState(defaults) {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(defaults);
    const parsed = JSON.parse(raw);
    return {
      assets: Array.isArray(parsed.assets) && parsed.assets.length ? parsed.assets : defaults.assets,
      positions: Array.isArray(parsed.positions) ? parsed.positions : defaults.positions,
      priceHistory: parsed.priceHistory && typeof parsed.priceHistory === "object" ? parsed.priceHistory : {}
    };
  } catch {
    return structuredClone(defaults);
  }
}

export function savePortfolioState(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Ignorer les erreurs de quota localStorage
  }
}

export function parseOperationsCsv(text, assets) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const sep = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ";" : ",";
  const ops = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
    if (cols.length < 5) continue;
    const rawCode = (cols[1] || "").toUpperCase();
    const matched = assets.find(
      (a) => a.id.toUpperCase() === rawCode || (a.isin && a.isin.toUpperCase() === rawCode)
    );
    const type = (cols[2] || "ACHAT").toUpperCase().includes("V") ? "VENTE" : "ACHAT";
    const qty = Math.abs(parseFloat((cols[3] || "0").replace(",", "."))) || 0;
    const price = Math.abs(parseFloat((cols[4] || "0").replace(",", "."))) || 0;
    const fx = cols[5] ? parseFloat(cols[5].replace(",", ".")) || 1 : (matched?.fxToEur ?? 1);
    const fee = cols[6] ? parseFloat(cols[6].replace(",", ".")) || 0 : 0;
    if (qty > 0 && price > 0) {
      ops.push({ date: cols[0], asset: matched ? matched.id : rawCode, type, qty, price, fx, fee });
    }
  }
  return ops;
}

export function exportPositionsToCsv(positions) {
  const header = "date,actif,sens,quantite,prix,fx,frais";
  const rows = positions.map((p) =>
    [p.date, p.asset, p.type, p.qty, p.price, p.fx ?? 1, p.fee ?? 0].join(",")
  );
  downloadBlob("quantlab-operations.csv", [header, ...rows].join("\n"), "text/csv;charset=utf-8;");
}

export function exportStateToJson(state) {
  downloadBlob("quantlab-state.json", JSON.stringify(state, null, 2), "application/json");
}

function downloadBlob(filename, content, mime) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function resetPortfolioState(defaults) {
  const fresh = structuredClone(defaults);
  savePortfolioState(fresh);
  return fresh;
}
