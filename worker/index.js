// worker/index.js
const CACHE_TTL_SECONDS = 60;

const SYMBOL_MAP = {
  IWDA: "IWDA.AS",
  MSE: "MSE.PA",
  JEDI: "JEDI.DE",
  "5MVL": "5MVL.DE",
  IEVL: "IEVL.DE",
  XDEV: "XDEV.DE"
};

function corsHeaders(origin = "*") {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json; charset=utf-8"
  };
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "*";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);
    if (url.pathname !== "/quotes") {
      return new Response(JSON.stringify({ error: "Not found" }), {
        status: 404,
        headers: corsHeaders(origin)
      });
    }

    const cacheKey = new Request(url.toString(), { method: "GET" });
    const cache = caches.default;
    const cached = await cache.match(cacheKey);
    if (cached) {
      const headers = new Headers(cached.headers);
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("X-Cache", "HIT");
      return new Response(cached.body, { status: cached.status, headers });
    }

    const rawSymbols = (url.searchParams.get("symbols") || "")
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    const reverseMap = new Map();
    const yahooSymbols = new Set(["EURUSD=X"]);

    for (const sym of rawSymbols) {
      const mapped = SYMBOL_MAP[sym] || sym;
      reverseMap.set(mapped, sym);
      yahooSymbols.add(mapped);
    }

    const quotes = {};
    let usdEur = null;

    try {
      const yfUrl = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(
        [...yahooSymbols].join(",")
      )}`;
      const yfRes = await fetch(yfUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 QuantLabWorker/1.0",
          Accept: "application/json"
        }
      });

      if (yfRes.ok) {
        const data = await yfRes.json();
        const results = data?.quoteResponse?.result || [];

        for (const item of results) {
          const yfSym = item.symbol;
          const price = Number(item.regularMarketPrice);
          if (!Number.isFinite(price) || price <= 0) continue;

          if (yfSym === "EURUSD=X") {
            usdEur = 1 / price;
            continue;
          }

          const appSym = reverseMap.get(yfSym) || yfSym;
          quotes[appSym] = {
            price,
            currency: item.currency || null,
            providerSymbol: yfSym
          };
        }
      }
    } catch {
      // Repli silencieux : le front conserve ses derniers prix connus
    }

    const payload = {
      timestamp: new Date().toISOString(),
      fx: { USD_EUR: usdEur },
      quotes
    };

    const response = new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        ...corsHeaders(origin),
        "Cache-Control": `public, max-age=${CACHE_TTL_SECONDS}`,
        "X-Cache": "MISS"
      }
    });

    ctx.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  }
};
