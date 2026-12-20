import type { AssetType, Frequency } from '../types/portfolio';

export const ASSET_TYPES: AssetType[] = ['cash', 'etf', 'fund', 'stock', 'bond', 'insurance', 'crypto'];

export const ASSET_TYPE_META: Record<
  AssetType,
  { label: string; shortLabel: string; color: string; bgClass: string; textClass: string; defaultReturn: number }
> = {
  cash: {
    label: 'Liquidità',
    shortLabel: 'Cash',
    color: '#0ea5e9',
    bgClass: 'bg-sky-500/10 dark:bg-sky-500/15 border-sky-500/30',
    textClass: 'text-sky-700 dark:text-sky-400',
    defaultReturn: 2.0,
  },
  etf: {
    label: 'ETF',
    shortLabel: 'ETF',
    color: '#10b981',
    bgClass: 'bg-emerald-500/10 dark:bg-emerald-500/15 border-emerald-500/30',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    defaultReturn: 7.0,
  },
  fund: {
    label: 'Fondi',
    shortLabel: 'Fondi',
    color: '#f97316',
    bgClass: 'bg-orange-500/10 dark:bg-orange-500/15 border-orange-500/30',
    textClass: 'text-orange-700 dark:text-orange-400',
    defaultReturn: 5.5,
  },
  stock: {
    label: 'Azioni',
    shortLabel: 'Azioni',
    color: '#8b5cf6',
    bgClass: 'bg-violet-500/10 dark:bg-violet-500/15 border-violet-500/30',
    textClass: 'text-violet-700 dark:text-violet-400',
    defaultReturn: 8.0,
  },
  bond: {
    label: 'Obbligazioni',
    shortLabel: 'Bond',
    color: '#eab308',
    bgClass: 'bg-yellow-500/10 dark:bg-yellow-500/15 border-yellow-500/30',
    textClass: 'text-yellow-700 dark:text-yellow-400',
    defaultReturn: 3.5,
  },
  insurance: {
    label: 'Polizze',
    shortLabel: 'Polizza',
    color: '#ec4899',
    bgClass: 'bg-pink-500/10 dark:bg-pink-500/15 border-pink-500/30',
    textClass: 'text-pink-700 dark:text-pink-400',
    defaultReturn: 3.0,
  },
  crypto: {
    label: 'Crypto',
    shortLabel: 'Crypto',
    color: '#ef4444',
    bgClass: 'bg-red-500/10 dark:bg-red-500/15 border-red-500/30',
    textClass: 'text-red-700 dark:text-red-400',
    defaultReturn: 12.0,
  },
};

export const BROKER_COLORS = [
  '#10b981',
  '#38bdf8',
  '#8b5cf6',
  '#f59e0b',
  '#f43f5e',
  '#14b8a6',
  '#ec4899',
  '#6366f1',
  '#84cc16',
  '#fb923c',
];

export const FREQUENCY_META: Record<Frequency, { label: string; perYear: number }> = {
  weekly: { label: 'Settimanale', perYear: 52 },
  monthly: { label: 'Mensile', perYear: 12 },
  quarterly: { label: 'Trimestrale', perYear: 4 },
  yearly: { label: 'Annuale', perYear: 1 },
};

export const DEFAULT_EXPECTED_RETURNS: Record<AssetType, number> = {
  cash: 2.0,
  bond: 3.5,
  insurance: 3.0,
  fund: 5.5,
  etf: 7.0,
  stock: 8.0,
  crypto: 12.0,
};

export const AI_GENERATOR_PROMPT = `Agisci come un generatore rigoroso di JSON per l'app "Portfolio".
Converti la descrizione del mio portafoglio in un file JSON valido rispettando ESATTAMENTE questo schema minimale (senza commenti, senza campi ricalcolabili o ridondanti):

1. Struttura radice:
- "name": stringa (nome del portafoglio)
- "currency": codice ISO 4217 della valuta base (es. "EUR")
- "assets": array dell'anagrafica statica degli strumenti. Ogni oggetto ha:
  - "id": numero intero progressivo (1, 2, 3...)
  - "name": nome leggibile dell'asset
  - "type": uno tra "cash", "etf", "fund", "stock", "bond", "insurance", "crypto"
  - "broker": nome della banca, broker o wallet
  - Campi opzionali (includi solo se noti):
    - "currency": codice valuta (OMISSO se uguale alla valuta base del portafoglio)
    - "ticker": simbolo (es. "VWCE", "AAPL", "BTC")
    - "isin": codice ISIN
    - "region": es. "Global", "USA", "Europe", "Emerging"
    - "sector": es. "Technology", "Finance"
    - "ter": costo annuo % per ETF (es. 0.22)
    - "apy": rendimento annuo % per liquidità/staking (es. 3.0)
    - "dividendYield": dividendo annuo % (es. 1.5)
    - "couponRate": cedola annua % per obbligazioni (es. 4.1)
    - "maturityDate": scadenza obbligazione "YYYY-MM-DD"
    - "expectedReturn": rendimento annuo atteso % specifico per questo asset
- "snapshots": array di fotografie cronologiche. L'ultimo snapshot è lo stato attuale. Ogni snapshot ha:
  - "date": "YYYY-MM-DD"
  - "assets": array delle posizioni a quella data:
    - Per strumenti a quote (etf, stock, crypto, bond a quote):
      { "id": <id>, "qty": <quantità>, "buyPrice": <prezzo medio acquisto>, "price": <prezzo attuale> }
      (NON inserire "total" o "invested": vengono ricalcolati!)
    - Per liquidità (cash):
      { "id": <id>, "total": <importo> }
    - Per bond/strumenti di cui si conosce solo il controvalore:
      { "id": <id>, "invested": <capitale investito>, "total": <valore attuale> }
- "recurring" (opzionale): investimenti periodici / PAC:
  [{ "assetId": <id>, "amount": <importo nella valuta dell'asset>, "frequency": "weekly" | "monthly" | "quarterly" | "yearly" }]
- "targetAllocation" (opzionale): percentuali target per categoria (somma 100), es:
  { "cash": 15, "etf": 55, "stock": 10, "bond": 15, "crypto": 5 }
- "projections" (opzionale):
  { "horizonYears": 15, "inflationRate": 2.0, "expectedAnnualReturn": { "cash": 2, "bond": 3.5, "etf": 7, "stock": 8, "crypto": 12 } }

Restituisci SOLO il blocco JSON valido, pronto da salvare come portfolio.json.

Ecco la descrizione del mio portafoglio:
[DESCRIVI QUI I TUOI CONTI, BROKER, ASSET, QUANTITÀ/PREZZI E PAC]`;
