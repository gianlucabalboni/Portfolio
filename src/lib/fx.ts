import type { FxState, PortfolioData } from '../types/portfolio';

export function getExtraCurrencies(portfolio: PortfolioData): string[] {
  const base = (portfolio.currency || 'EUR').toUpperCase();
  const extras = new Set<string>();
  for (const asset of portfolio.assets) {
    const cur = (asset.currency || base).toUpperCase();
    if (cur && cur !== base) {
      extras.add(cur);
    }
  }
  return Array.from(extras).sort();
}

export async function fetchExchangeRates(portfolio: PortfolioData): Promise<FxState> {
  const base = (portfolio.currency || 'EUR').toUpperCase();
  const extraCurrencies = getExtraCurrencies(portfolio);

  // Privacy-first: ZERO network requests if all assets use the base currency
  if (extraCurrencies.length === 0) {
    return {
      status: 'single-currency',
      base,
      rates: { [base]: 1 },
      extraCurrencies: [],
    };
  }

  const rates: Record<string, number> = { [base]: 1 };

  // 1. Primary: Frankfurter API (free, no key, ECB data, CORS enabled)
  try {
    const res = await fetch(
      `https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(base)}&symbols=${encodeURIComponent(
        extraCurrencies.join(',')
      )}`
    );
    if (res.ok) {
      const json = (await res.json()) as { date?: string; rates?: Record<string, number> };
      if (json.rates) {
        for (const [k, v] of Object.entries(json.rates)) {
          if (typeof v === 'number' && v > 0) {
            rates[k.toUpperCase()] = v;
          }
        }
      }
      const missing = extraCurrencies.filter((c) => !rates[c]);
      if (missing.length === 0) {
        return {
          status: 'live',
          base,
          rates,
          source: 'Frankfurter (BCE)',
          date: json.date,
          extraCurrencies,
        };
      }
    }
  } catch {
    // Fall through to secondary API
  }

  // 2. Fallback: open.er-api.com (free, no key, supports wider currency set)
  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`);
    if (res.ok) {
      const json = (await res.json()) as {
        result?: string;
        time_last_update_utc?: string;
        rates?: Record<string, number>;
      };
      if (json.rates) {
        for (const c of extraCurrencies) {
          if (!rates[c] && typeof json.rates[c] === 'number' && json.rates[c] > 0) {
            rates[c] = json.rates[c];
          }
        }
      }
      const missing = extraCurrencies.filter((c) => !rates[c]);
      if (missing.length === 0) {
        return {
          status: 'fallback',
          base,
          rates,
          source: 'ExchangeRate-API',
          date: json.time_last_update_utc ? new Date(json.time_last_update_utc).toISOString().slice(0, 10) : undefined,
          extraCurrencies,
        };
      }
    }
  } catch {
    // Offline or blocked
  }

  // Fill missing rates with 1 so UI remains usable and warn user
  const stillMissing = extraCurrencies.filter((c) => !rates[c]);
  for (const c of stillMissing) {
    rates[c] = 1;
  }

  return {
    status: 'error',
    base,
    rates,
    extraCurrencies,
    errorMessage: `Impossibile recuperare il cambio per: ${stillMissing.join(', ')}. Usato tasso 1:1 (puoi modificarlo manualmente).`,
  };
}
