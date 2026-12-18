import type { AssetType } from '../types/portfolio';

export interface PriceQuoteResult {
  price: number;
  currency: string;
  symbolUsed: string;
  source: string;
}

const SUFFIX_TO_EXCHANGE: Record<string, string[]> = {
  DE: ['XETR', 'FWB', 'GETTEX'],
  MI: ['MIL', 'EURONEXT'],
  AS: ['EURONEXT'],
  PA: ['EURONEXT'],
  L: ['LSE'],
  SW: ['SIX'],
  TO: ['TSX'],
};

async function fetchJsonWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs = 8000
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchCryptoPrice(
  ticker: string,
  targetCurrency: string
): Promise<PriceQuoteResult | null> {
  const sym = ticker.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cur = targetCurrency.trim().toUpperCase();
  if (!sym) return null;

  // 1. Coinbase public spot endpoint (direct CORS, supports EUR, USD, GBP, CHF, etc.)
  try {
    const data = (await fetchJsonWithTimeout(
      `https://api.coinbase.com/v2/prices/${encodeURIComponent(sym)}-${encodeURIComponent(cur)}/spot`
    )) as { data?: { amount?: string; currency?: string } };
    const amount = parseFloat(data?.data?.amount ?? '');
    if (Number.isFinite(amount) && amount > 0) {
      return {
        price: amount,
        currency: (data?.data?.currency || cur).toUpperCase(),
        symbolUsed: `${sym}-${cur}`,
        source: 'Coinbase',
      };
    }
  } catch {
    // Try Binance next
  }

  // 2. Binance public ticker endpoint (direct CORS)
  const binancePairs =
    cur === 'USD' ? [`${sym}USDT`, `${sym}USDC`] : [`${sym}${cur}`, `${sym}USDT`];
  for (const pair of binancePairs) {
    try {
      const data = (await fetchJsonWithTimeout(
        `https://api.binance.com/api/v3/ticker/price?symbol=${encodeURIComponent(pair)}`
      )) as { price?: string };
      const price = parseFloat(data?.price ?? '');
      if (Number.isFinite(price) && price > 0) {
        return {
          price,
          currency: pair.endsWith('USDT') || pair.endsWith('USDC') ? 'USD' : cur,
          symbolUsed: pair,
          source: 'Binance',
        };
      }
    } catch {
      // Try next pair
    }
  }

  return null;
}

interface TvScanRow {
  s: string;
  d: [string, number | null, string | null, string | null, string | null];
}

function normalizeTvRow(row: TvScanRow): PriceQuoteResult | null {
  const rawPrice = row.d?.[1];
  const rawCur = (row.d?.[2] || 'USD').toUpperCase();
  if (typeof rawPrice !== 'number' || !Number.isFinite(rawPrice) || rawPrice <= 0) {
    return null;
  }
  // Handle GBX (British pence) -> GBP
  if (rawCur === 'GBX') {
    return {
      price: rawPrice / 100,
      currency: 'GBP',
      symbolUsed: row.s,
      source: 'TradingView',
    };
  }
  return {
    price: rawPrice,
    currency: rawCur,
    symbolUsed: row.s,
    source: 'TradingView',
  };
}

/**
 * Fetches stock/ETF quote directly from TradingView's public global scanner.
 * Uses `Content-Type: text/plain` (CORS-safelisted simple request, zero preflight)
 * and native CORS headers, working reliably on localhost and GitHub Pages.
 */
async function fetchTradingViewPrice(
  ticker: string,
  targetCurrency: string
): Promise<PriceQuoteResult | null> {
  const raw = ticker.trim().toUpperCase();
  if (!raw) return null;

  const tvUrl = 'https://scanner.tradingview.com/global/scan';
  const columns = ['name', 'close', 'currency', 'exchange', 'description'];

  // Case 1: User already specified TradingView EXCHANGE:SYMBOL (e.g. XETR:VWCE)
  if (raw.includes(':')) {
    try {
      const data = (await fetchJsonWithTimeout(tvUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ symbols: { tickers: [raw] }, columns }),
      })) as { data?: TvScanRow[] };
      const row = data?.data?.[0];
      if (row) return normalizeTvRow(row);
    } catch {
      return null;
    }
  }

  // Case 2: User specified Yahoo-style suffix (e.g. VWCE.DE, SWDA.MI)
  let baseSymbol = raw;
  let preferredExchanges: string[] = [];
  if (raw.includes('.')) {
    const [sym, suffix] = raw.split('.');
    if (sym && suffix && SUFFIX_TO_EXCHANGE[suffix]) {
      baseSymbol = sym;
      preferredExchanges = SUFFIX_TO_EXCHANGE[suffix];
    }
  }

  // Try explicit EXCHANGE:SYMBOL candidates first if suffix was provided
  if (preferredExchanges.length > 0) {
    try {
      const tickers = preferredExchanges.map((ex) => `${ex}:${baseSymbol}`);
      const data = (await fetchJsonWithTimeout(tvUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ symbols: { tickers }, columns }),
      })) as { data?: TvScanRow[] };
      const firstValid = (data?.data ?? []).map(normalizeTvRow).find(Boolean);
      if (firstValid) return firstValid;
    } catch {
      // Fall through to global filter search
    }
  }

  // Case 3: Search by exact ticker name sorted by trading volume
  try {
    const data = (await fetchJsonWithTimeout(tvUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        filter: [{ left: 'name', operation: 'equal', right: baseSymbol }],
        columns,
        sort: { sortBy: 'volume', sortOrder: 'desc' },
        range: [0, 10],
      }),
    })) as { data?: TvScanRow[] };

    const validQuotes = (data?.data ?? [])
      .map(normalizeTvRow)
      .filter((q): q is PriceQuoteResult => q !== null);

    if (validQuotes.length === 0) return null;

    // Prefer a listing in the asset's own currency (e.g. XETR:VWCE in EUR, NASDAQ:AAPL in USD)
    const exactCur = validQuotes.find((q) => q.currency === targetCurrency);
    return exactCur ?? validQuotes[0];
  } catch {
    return null;
  }
}

/**
 * Fetches live price for an asset ticker, converting to `targetCurrency` if
 * the exchange returns a different currency.
 */
export async function fetchTickerPrice(params: {
  ticker: string;
  type: AssetType;
  targetCurrency: string;
  baseCurrency: string;
  fxRates: Record<string, number>;
}): Promise<PriceQuoteResult | null> {
  const { ticker, type, targetCurrency, baseCurrency, fxRates } = params;
  const cleanTicker = ticker.trim().toUpperCase();
  if (!cleanTicker || type === 'cash') return null;

  const targetCur = targetCurrency.trim().toUpperCase();
  const baseCur = baseCurrency.trim().toUpperCase();

  let quote: PriceQuoteResult | null = null;

  if (type === 'crypto') {
    quote = await fetchCryptoPrice(cleanTicker, targetCur);
  } else {
    quote = await fetchTradingViewPrice(cleanTicker, targetCur);
  }

  if (!quote) return null;

  // Convert quote currency -> targetCurrency if they differ
  if (quote.currency !== targetCur) {
    const converted = await convertBetweenCurrencies(
      quote.price,
      quote.currency,
      targetCur,
      baseCur,
      fxRates
    );
    if (converted !== null) {
      return {
        ...quote,
        price: converted,
        currency: targetCur,
      };
    }
  }

  return quote;
}

async function convertBetweenCurrencies(
  amount: number,
  fromCur: string,
  toCur: string,
  baseCur: string,
  fxRates: Record<string, number>
): Promise<number | null> {
  if (fromCur === toCur) return amount;

  const fromRate = fromCur === baseCur ? 1 : fxRates[fromCur];
  const toRate = toCur === baseCur ? 1 : fxRates[toCur];
  if (fromRate && toRate && fromRate > 0 && toRate > 0) {
    return (amount / fromRate) * toRate;
  }

  try {
    const data = (await fetchJsonWithTimeout(
      `https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(fromCur)}&symbols=${encodeURIComponent(
        toCur
      )}`,
      undefined,
      6000
    )) as { rates?: Record<string, number> };
    const r = data?.rates?.[toCur];
    if (typeof r === 'number' && r > 0) {
      return amount * r;
    }
  } catch {
    // Ignore
  }
  return null;
}
