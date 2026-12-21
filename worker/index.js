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

async function fetchChartQuote(yfSymbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    yfSymbol
  )}?interval=1d&range=5d`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 QuantLabWorker/1.0",
      Accept: "application/json"
    }
  });

  if (!res.ok) return null;
  const data = await res.json();
  const result = data?.chart?.result?.[0];
  const meta = result?.meta;
  const closes = result?.indicators?.quote?.[0]?.close || [];
  const lastClose = [...closes].reverse().find((v) => Number.isFinite(Number(v)));
  const price = Number(meta?.regularMarketPrice ?? lastClose);

  if (!Number.isFinite(price) || price <= 0) return null;
  return {
    price,
    currency: meta?.currency || null,
    providerSymbol: yfSymbol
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
    if (cached && url.searchParams.get("nocache") !== "1") {
      const headers = new Headers(cached.headers);
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("X-Cache", "HIT");
      return new Response(cached.body, { status: cached.status, headers });
    }

    const rawSymbols = (url.searchParams.get("symbols") || "")
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    const quotes = {};
    let usdEur = null;

    const fxQuote = await fetchChartQuote("EURUSD=X");
    if (fxQuote?.price > 0) {
      usdEur = 1 / fxQuote.price;
    }

    await Promise.all(
      rawSymbols.map(async (sym) => {
        const yfSym = SYMBOL_MAP[sym] || sym;
        const q = await fetchChartQuote(yfSym);
        if (q) {
          quotes[sym] = q;
        }
      })
    );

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
