export type AssetType = 'cash' | 'etf' | 'fund' | 'stock' | 'bond' | 'insurance' | 'crypto';

export type Frequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface AssetDef {
  id: number | string;
  name: string;
  type: AssetType;
  broker: string;
  currency?: string;
  ticker?: string;
  isin?: string;
  region?: string;
  sector?: string;
  ter?: number;
  apy?: number;
  dividendYield?: number;
  couponRate?: number;
  maturityDate?: string;
  expectedReturn?: number;
}

export interface SnapshotEntry {
  id: number | string;
  qty?: number;
  buyPrice?: number;
  price?: number;
  invested?: number;
  total?: number;
  /** Cumulative coupons/dividends/distributions received up to this snapshot (in asset currency) */
  income?: number;
}

export interface Snapshot {
  date: string; // YYYY-MM-DD
  assets: SnapshotEntry[];
}

export interface RecurringPlan {
  assetId: number | string;
  amount: number;
  frequency: Frequency;
}

export interface ProjectionsConfig {
  horizonYears?: number;
  inflationRate?: number;
  expectedAnnualReturn?: Partial<Record<AssetType, number>>;
}

export interface PortfolioData {
  name: string;
  currency: string;
  assets: AssetDef[];
  snapshots: Snapshot[];
  recurring?: RecurringPlan[];
  targetAllocation?: Partial<Record<AssetType, number>>;
  projections?: ProjectionsConfig;
}

export interface FxState {
  status: 'single-currency' | 'loading' | 'live' | 'fallback' | 'error';
  base: string;
  /** Number of foreign units per 1 unit of base currency (e.g. base=EUR, rates.USD = 1.08) */
  rates: Record<string, number>;
  source?: string;
  date?: string;
  extraCurrencies: string[];
  errorMessage?: string;
}

export interface ComputedPosition {
  asset: AssetDef;
  entry: SnapshotEntry;
  currency: string;
  fxRateToBase: number;
  totalNative: number;
  investedNative: number;
  totalBase: number;
  investedBase: number;
  capitalPnlBase: number;
  incomeBase: number;
  pnlBase: number;
  pnlPct: number;
  weightPct: number;
  annualIncomeBase: number;
  annualCostBase: number;
  monthlyPacBase: number;
}

export interface GroupSummary {
  key: string;
  label: string;
  color: string;
  totalBase: number;
  investedBase: number;
  incomeBase: number;
  pnlBase: number;
  pnlPct: number;
  weightPct: number;
  count: number;
}

export interface HistoryPoint {
  date: string;
  totalBase: number;
  investedBase: number;
  incomeBase: number;
  pnlBase: number;
  pnlPct: number;
  byType: Record<AssetType, number>;
}

export interface RebalanceRow {
  type: AssetType;
  label: string;
  color: string;
  currentBase: number;
  currentPct: number;
  targetPct: number;
  diffPct: number;
  suggestedDeltaBase: number;
}

export interface ProjectionPoint {
  year: number;
  calendarYear: number;
  contributed: number;
  pessimistic: number;
  base: number;
  baseReal: number;
  optimistic: number;
  byType: Record<AssetType, number>;
}
