import {
  ASSET_TYPES,
  ASSET_TYPE_META,
  BROKER_COLORS,
  DEFAULT_EXPECTED_RETURNS,
  FREQUENCY_META,
} from './constants';
import type {
  AssetDef,
  AssetType,
  ComputedPosition,
  Frequency,
  GroupSummary,
  HistoryPoint,
  PortfolioData,
  ProjectionPoint,
  RebalanceRow,
  Snapshot,
  SnapshotEntry,
} from '../types/portfolio';

export function sortSnapshots(snapshots: Snapshot[]): Snapshot[] {
  return [...snapshots].sort((a, b) => a.date.localeCompare(b.date));
}

export function computeEntryNative(entry: SnapshotEntry): {
  total: number;
  invested: number;
  income: number;
} {
  const income = typeof entry.income === 'number' && entry.income > 0 ? entry.income : 0;
  if (typeof entry.qty === 'number' && typeof entry.price === 'number') {
    const total = entry.qty * entry.price;
    const buy = typeof entry.buyPrice === 'number' ? entry.buyPrice : entry.price;
    const invested = entry.qty * buy;
    return { total, invested, income };
  }
  const total = typeof entry.total === 'number' ? entry.total : 0;
  const invested = typeof entry.invested === 'number' ? entry.invested : total;
  return { total, invested, income };
}

export function convertToBase(
  amount: number,
  currency: string,
  baseCurrency: string,
  rates: Record<string, number>
): number {
  const cur = (currency || baseCurrency).toUpperCase();
  const base = baseCurrency.toUpperCase();
  if (cur === base) return amount;
  const rate = rates[cur];
  if (!rate || rate <= 0) return amount;
  return amount / rate;
}

export function frequencyToMonthly(amount: number, frequency: Frequency): number {
  const perYear = FREQUENCY_META[frequency]?.perYear ?? 12;
  return (amount * perYear) / 12;
}

export function computeCurrentPositions(
  portfolio: PortfolioData,
  rates: Record<string, number>
): {
  positions: ComputedPosition[];
  latestDate: string | null;
  totalBase: number;
  investedBase: number;
  totalIncomeBase: number;
  pnlBase: number;
  pnlPct: number;
  annualIncomeBase: number;
  annualCostBase: number;
  weightedTerPct: number;
  totalMonthlyPacBase: number;
} {
  const sorted = sortSnapshots(portfolio.snapshots);
  const latest = sorted[sorted.length - 1];
  const base = (portfolio.currency || 'EUR').toUpperCase();
  const assetMap = new Map<string, AssetDef>();
  for (const a of portfolio.assets) {
    assetMap.set(String(a.id), a);
  }

  // Monthly PAC per assetId (in base currency)
  const pacByAsset = new Map<string, number>();
  for (const plan of portfolio.recurring ?? []) {
    const asset = assetMap.get(String(plan.assetId));
    if (!asset) continue;
    const cur = (asset.currency || base).toUpperCase();
    const monthlyNative = frequencyToMonthly(plan.amount, plan.frequency);
    const monthlyBase = convertToBase(monthlyNative, cur, base, rates);
    pacByAsset.set(String(plan.assetId), (pacByAsset.get(String(plan.assetId)) ?? 0) + monthlyBase);
  }

  if (!latest) {
    const totalMonthlyPacBase = Array.from(pacByAsset.values()).reduce((s, v) => s + v, 0);
    return {
      positions: [],
      latestDate: null,
      totalBase: 0,
      investedBase: 0,
      totalIncomeBase: 0,
      pnlBase: 0,
      pnlPct: 0,
      annualIncomeBase: 0,
      annualCostBase: 0,
      weightedTerPct: 0,
      totalMonthlyPacBase,
    };
  }

  const rawPositions: Omit<ComputedPosition, 'weightPct'>[] = [];

  for (const entry of latest.assets) {
    const asset = assetMap.get(String(entry.id));
    if (!asset) continue;
    const cur = (asset.currency || base).toUpperCase();
    const fxRateToBase = cur === base ? 1 : rates[cur] || 1;
    const { total: totalNative, invested: investedNative, income: incomeNative } = computeEntryNative(entry);
    const totalBase = convertToBase(totalNative, cur, base, rates);
    const investedBase = convertToBase(investedNative, cur, base, rates);
    const incomeBase = convertToBase(incomeNative, cur, base, rates);
    const capitalPnlBase = totalBase - investedBase;
    const pnlBase = capitalPnlBase + incomeBase;
    const pnlPct = investedBase > 0 ? (pnlBase / investedBase) * 100 : 0;

    // Estimated annual passive income (interest, dividends, coupons)
    const yieldPct =
      (asset.apy ?? 0) + (asset.dividendYield ?? 0) + (asset.couponRate ?? 0);
    const annualIncomeBase = (totalBase * yieldPct) / 100;
    const annualCostBase = asset.ter ? (totalBase * asset.ter) / 100 : 0;
    const monthlyPacBase = pacByAsset.get(String(asset.id)) ?? 0;

    rawPositions.push({
      asset,
      entry,
      currency: cur,
      fxRateToBase,
      totalNative,
      investedNative,
      totalBase,
      investedBase,
      capitalPnlBase,
      incomeBase,
      pnlBase,
      pnlPct,
      annualIncomeBase,
      annualCostBase,
      monthlyPacBase,
    });
  }

  const totalBase = rawPositions.reduce((s, p) => s + p.totalBase, 0);
  const investedBase = rawPositions.reduce((s, p) => s + p.investedBase, 0);
  const totalIncomeBase = rawPositions.reduce((s, p) => s + p.incomeBase, 0);
  const pnlBase = rawPositions.reduce((s, p) => s + p.pnlBase, 0);
  const pnlPct = investedBase > 0 ? (pnlBase / investedBase) * 100 : 0;
  const annualIncomeBase = rawPositions.reduce((s, p) => s + p.annualIncomeBase, 0);
  const annualCostBase = rawPositions.reduce((s, p) => s + p.annualCostBase, 0);
  const weightedTerPct = totalBase > 0 ? (annualCostBase / totalBase) * 100 : 0;
  const totalMonthlyPacBase = Array.from(pacByAsset.values()).reduce((s, v) => s + v, 0);

  const positions: ComputedPosition[] = rawPositions
    .map((p) => ({
      ...p,
      weightPct: totalBase > 0 ? (p.totalBase / totalBase) * 100 : 0,
    }))
    .sort((a, b) => b.totalBase - a.totalBase);

  return {
    positions,
    latestDate: latest.date,
    totalBase,
    investedBase,
    totalIncomeBase,
    pnlBase,
    pnlPct,
    annualIncomeBase,
    annualCostBase,
    weightedTerPct,
    totalMonthlyPacBase,
  };
}

export function groupByType(positions: ComputedPosition[], totalBase: number): GroupSummary[] {
  const map = new Map<AssetType, GroupSummary>();
  for (const type of ASSET_TYPES) {
    map.set(type, {
      key: type,
      label: ASSET_TYPE_META[type].label,
      color: ASSET_TYPE_META[type].color,
      totalBase: 0,
      investedBase: 0,
      incomeBase: 0,
      pnlBase: 0,
      pnlPct: 0,
      weightPct: 0,
      count: 0,
    });
  }
  for (const p of positions) {
    const g = map.get(p.asset.type)!;
    g.totalBase += p.totalBase;
    g.investedBase += p.investedBase;
    g.incomeBase += p.incomeBase;
    g.pnlBase += p.pnlBase;
    g.count += 1;
  }
  return Array.from(map.values())
    .map((g) => ({
      ...g,
      pnlPct: g.investedBase > 0 ? (g.pnlBase / g.investedBase) * 100 : 0,
      weightPct: totalBase > 0 ? (g.totalBase / totalBase) * 100 : 0,
    }))
    .filter((g) => g.count > 0 || g.totalBase > 0)
    .sort((a, b) => b.totalBase - a.totalBase);
}

export function groupByBroker(positions: ComputedPosition[], totalBase: number): GroupSummary[] {
  const map = new Map<string, Omit<GroupSummary, 'color'>>();
  for (const p of positions) {
    const broker = p.asset.broker.trim() || 'Altro';
    const existing = map.get(broker) ?? {
      key: broker,
      label: broker,
      totalBase: 0,
      investedBase: 0,
      incomeBase: 0,
      pnlBase: 0,
      pnlPct: 0,
      weightPct: 0,
      count: 0,
    };
    existing.totalBase += p.totalBase;
    existing.investedBase += p.investedBase;
    existing.incomeBase += p.incomeBase;
    existing.pnlBase += p.pnlBase;
    existing.count += 1;
    map.set(broker, existing);
  }
  return Array.from(map.values())
    .sort((a, b) => b.totalBase - a.totalBase)
    .map((g, idx) => ({
      ...g,
      color: BROKER_COLORS[idx % BROKER_COLORS.length],
      pnlPct: g.investedBase > 0 ? (g.pnlBase / g.investedBase) * 100 : 0,
      weightPct: totalBase > 0 ? (g.totalBase / totalBase) * 100 : 0,
    }));
}

export function groupByRegion(positions: ComputedPosition[], totalBase: number): GroupSummary[] {
  const map = new Map<string, Omit<GroupSummary, 'color'>>();
  for (const p of positions) {
    const region = p.asset.region?.trim() || 'Non specificata';
    const existing = map.get(region) ?? {
      key: region,
      label: region,
      totalBase: 0,
      investedBase: 0,
      incomeBase: 0,
      pnlBase: 0,
      pnlPct: 0,
      weightPct: 0,
      count: 0,
    };
    existing.totalBase += p.totalBase;
    existing.investedBase += p.investedBase;
    existing.incomeBase += p.incomeBase;
    existing.pnlBase += p.pnlBase;
    existing.count += 1;
    map.set(region, existing);
  }
  return Array.from(map.values())
    .sort((a, b) => b.totalBase - a.totalBase)
    .map((g, idx) => ({
      ...g,
      color: BROKER_COLORS[(idx + 2) % BROKER_COLORS.length],
      pnlPct: g.investedBase > 0 ? (g.pnlBase / g.investedBase) * 100 : 0,
      weightPct: totalBase > 0 ? (g.totalBase / totalBase) * 100 : 0,
    }));
}

export function computeHistory(
  portfolio: PortfolioData,
  rates: Record<string, number>
): HistoryPoint[] {
  const sorted = sortSnapshots(portfolio.snapshots);
  const base = (portfolio.currency || 'EUR').toUpperCase();
  const assetMap = new Map<string, AssetDef>();
  for (const a of portfolio.assets) {
    assetMap.set(String(a.id), a);
  }

  return sorted.map((snap) => {
    const byType: Record<AssetType, number> = {
      cash: 0,
      etf: 0,
      fund: 0,
      stock: 0,
      bond: 0,
      insurance: 0,
      crypto: 0,
    };
    let totalBase = 0;
    let investedBase = 0;
    let incomeBase = 0;

    for (const entry of snap.assets) {
      const asset = assetMap.get(String(entry.id));
      if (!asset) continue;
      const cur = (asset.currency || base).toUpperCase();
      const { total, invested, income } = computeEntryNative(entry);
      const tBase = convertToBase(total, cur, base, rates);
      const iBase = convertToBase(invested, cur, base, rates);
      const incBase = convertToBase(income, cur, base, rates);
      totalBase += tBase;
      investedBase += iBase;
      incomeBase += incBase;
      byType[asset.type] += tBase;
    }

    const pnlBase = totalBase - investedBase + incomeBase;
    const pnlPct = investedBase > 0 ? (pnlBase / investedBase) * 100 : 0;

    return {
      date: snap.date,
      totalBase,
      investedBase,
      incomeBase,
      pnlBase,
      pnlPct,
      byType,
    };
  });
}

export function computeRebalancing(
  positions: ComputedPosition[],
  totalBase: number,
  targetAllocation?: Partial<Record<AssetType, number>>
): RebalanceRow[] {
  const totalsByType: Record<AssetType, number> = {
    cash: 0,
    etf: 0,
    fund: 0,
    stock: 0,
    bond: 0,
    insurance: 0,
    crypto: 0,
  };
  for (const p of positions) {
    totalsByType[p.asset.type] += p.totalBase;
  }

  return ASSET_TYPES.map((type) => {
    const currentBase = totalsByType[type];
    const currentPct = totalBase > 0 ? (currentBase / totalBase) * 100 : 0;
    const targetPct = targetAllocation?.[type] ?? 0;
    const diffPct = currentPct - targetPct;
    const targetBase = (totalBase * targetPct) / 100;
    const suggestedDeltaBase = targetBase - currentBase;

    return {
      type,
      label: ASSET_TYPE_META[type].label,
      color: ASSET_TYPE_META[type].color,
      currentBase,
      currentPct,
      targetPct,
      diffPct,
      suggestedDeltaBase,
    };
  });
}

export function computeProjections(params: {
  portfolio: PortfolioData;
  positions: ComputedPosition[];
  rates: Record<string, number>;
  horizonYears: number;
  inflationRate: number;
  expectedReturns: Record<AssetType, number>;
  extraMonthlyContribution: number;
  includeRecurringPac: boolean;
}): ProjectionPoint[] {
  const {
    portfolio,
    positions,
    rates,
    horizonYears,
    inflationRate,
    expectedReturns,
    extraMonthlyContribution,
    includeRecurringPac,
  } = params;

  const base = (portfolio.currency || 'EUR').toUpperCase();
  const assetMap = new Map<string, AssetDef>();
  for (const a of portfolio.assets) {
    assetMap.set(String(a.id), a);
  }

  // Track each bucket by assetType (using weighted custom expectedReturn if present)
  const initialByType: Record<AssetType, number> = {
    cash: 0,
    etf: 0,
    fund: 0,
    stock: 0,
    bond: 0,
    insurance: 0,
    crypto: 0,
  };
  const customReturnSum: Record<AssetType, number> = {
    cash: 0,
    etf: 0,
    fund: 0,
    stock: 0,
    bond: 0,
    insurance: 0,
    crypto: 0,
  };

  for (const p of positions) {
    const t = p.asset.type;
    initialByType[t] += p.totalBase;
    const r = p.asset.expectedReturn ?? expectedReturns[t] ?? DEFAULT_EXPECTED_RETURNS[t];
    customReturnSum[t] += p.totalBase * r;
  }

  const effectiveReturnByType: Record<AssetType, number> = { ...expectedReturns };
  for (const t of ASSET_TYPES) {
    if (initialByType[t] > 0) {
      effectiveReturnByType[t] = customReturnSum[t] / initialByType[t];
    }
  }

  // Monthly PAC by assetType
  const monthlyPacByType: Record<AssetType, number> = {
    cash: 0,
    etf: 0,
    fund: 0,
    stock: 0,
    bond: 0,
    insurance: 0,
    crypto: 0,
  };

  if (includeRecurringPac) {
    for (const plan of portfolio.recurring ?? []) {
      const asset = assetMap.get(String(plan.assetId));
      if (!asset) continue;
      const cur = (asset.currency || base).toUpperCase();
      const mBase = convertToBase(frequencyToMonthly(plan.amount, plan.frequency), cur, base, rates);
      monthlyPacByType[asset.type] += mBase;
    }
  }

  // Distribute extraMonthlyContribution according to targetAllocation (or current weights, or ETF fallback)
  if (extraMonthlyContribution > 0) {
    const targetSum = ASSET_TYPES.reduce((s, t) => s + (portfolio.targetAllocation?.[t] ?? 0), 0);
    const totalInit = ASSET_TYPES.reduce((s, t) => s + initialByType[t], 0);
    if (targetSum > 0) {
      for (const t of ASSET_TYPES) {
        const w = (portfolio.targetAllocation?.[t] ?? 0) / targetSum;
        monthlyPacByType[t] += extraMonthlyContribution * w;
      }
    } else if (totalInit > 0) {
      for (const t of ASSET_TYPES) {
        const w = initialByType[t] / totalInit;
        monthlyPacByType[t] += extraMonthlyContribution * w;
      }
    } else {
      monthlyPacByType.etf += extraMonthlyContribution;
    }
  }

  const totalInitial = ASSET_TYPES.reduce((s, t) => s + initialByType[t], 0);
  const totalMonthlyContrib = ASSET_TYPES.reduce((s, t) => s + monthlyPacByType[t], 0);
  const startYear = new Date().getFullYear();

  const stateBase: Record<AssetType, number> = { ...initialByType };
  const statePess: Record<AssetType, number> = { ...initialByType };
  const stateOpt: Record<AssetType, number> = { ...initialByType };

  const points: ProjectionPoint[] = [
    {
      year: 0,
      calendarYear: startYear,
      contributed: totalInitial,
      pessimistic: totalInitial,
      base: totalInitial,
      baseReal: totalInitial,
      optimistic: totalInitial,
      byType: { ...stateBase },
    },
  ];

  const years = Math.max(1, Math.min(50, Math.round(horizonYears)));
  let contributed = totalInitial;

  for (let y = 1; y <= years; y++) {
    for (let m = 0; m < 12; m++) {
      contributed += totalMonthlyContrib;
      for (const t of ASSET_TYPES) {
        const rBase = effectiveReturnByType[t] / 100;
        const spread =
          t === 'cash'
            ? 0.005
            : t === 'bond' || t === 'insurance'
            ? 0.01
            : t === 'crypto'
            ? 0.05
            : 0.025;
        const rPess = Math.max(t === 'cash' ? 0 : -0.02, rBase - spread);
        const rOpt = rBase + spread;

        const mBase = Math.pow(1 + rBase, 1 / 12) - 1;
        const mPess = Math.pow(1 + rPess, 1 / 12) - 1;
        const mOpt = Math.pow(1 + rOpt, 1 / 12) - 1;

        stateBase[t] = stateBase[t] * (1 + mBase) + monthlyPacByType[t];
        statePess[t] = statePess[t] * (1 + mPess) + monthlyPacByType[t];
        stateOpt[t] = stateOpt[t] * (1 + mOpt) + monthlyPacByType[t];
      }
    }

    const sumBase = ASSET_TYPES.reduce((s, t) => s + stateBase[t], 0);
    const sumPess = ASSET_TYPES.reduce((s, t) => s + statePess[t], 0);
    const sumOpt = ASSET_TYPES.reduce((s, t) => s + stateOpt[t], 0);
    const inflationFactor = Math.pow(1 + inflationRate / 100, y);

    points.push({
      year: y,
      calendarYear: startYear + y,
      contributed,
      pessimistic: sumPess,
      base: sumBase,
      baseReal: sumBase / inflationFactor,
      optimistic: sumOpt,
      byType: { ...stateBase },
    });
  }

  return points;
}

export function cleanPortfolioForExport(data: PortfolioData): PortfolioData {
  const baseCur = (data.currency || 'EUR').toUpperCase();

  const assets: AssetDef[] = data.assets.map((a) => {
    const clean: AssetDef = {
      id: a.id,
      name: a.name.trim(),
      type: a.type,
      broker: a.broker.trim(),
    };
    if (a.currency && a.currency.toUpperCase() !== baseCur) clean.currency = a.currency.toUpperCase();
    if (a.ticker?.trim()) clean.ticker = a.ticker.trim();
    if (a.isin?.trim()) clean.isin = a.isin.trim();
    if (a.region?.trim()) clean.region = a.region.trim();
    if (a.sector?.trim()) clean.sector = a.sector.trim();
    if (typeof a.ter === 'number' && !Number.isNaN(a.ter)) clean.ter = a.ter;
    if (typeof a.apy === 'number' && !Number.isNaN(a.apy)) clean.apy = a.apy;
    if (typeof a.dividendYield === 'number' && !Number.isNaN(a.dividendYield))
      clean.dividendYield = a.dividendYield;
    if (typeof a.couponRate === 'number' && !Number.isNaN(a.couponRate))
      clean.couponRate = a.couponRate;
    if (a.maturityDate?.trim()) clean.maturityDate = a.maturityDate.trim();
    if (typeof a.expectedReturn === 'number' && !Number.isNaN(a.expectedReturn))
      clean.expectedReturn = a.expectedReturn;
    return clean;
  });

  const snapshots: Snapshot[] = sortSnapshots(data.snapshots).map((snap) => ({
    date: snap.date,
    assets: snap.assets.map((e) => {
      // Minimal representation: never repeat redundant total/invested if qty+price exist
      if (typeof e.qty === 'number' && typeof e.price === 'number') {
        const entry: SnapshotEntry = {
          id: e.id,
          qty: e.qty,
          buyPrice: typeof e.buyPrice === 'number' ? e.buyPrice : e.price,
          price: e.price,
          ...(typeof e.income === 'number' && e.income > 0 ? { income: e.income } : {}),
        };
        return entry;
      }
      const entry: SnapshotEntry = { id: e.id };
      if (typeof e.invested === 'number' && e.invested !== e.total) {
        entry.invested = e.invested;
      }
      entry.total = typeof e.total === 'number' ? e.total : 0;
      if (typeof e.income === 'number' && e.income > 0) {
        entry.income = e.income;
      }
      return entry;
    }),
  }));

  const out: PortfolioData = {
    name: data.name.trim() || 'Il mio Portafoglio',
    currency: baseCur,
    assets,
    snapshots,
  };

  if (data.recurring && data.recurring.length > 0) {
    out.recurring = data.recurring.filter((r) => r.amount > 0);
  }

  if (data.targetAllocation) {
    const cleanTarget: Partial<Record<AssetType, number>> = {};
    let hasAny = false;
    for (const t of ASSET_TYPES) {
      const v = data.targetAllocation[t];
      if (typeof v === 'number' && v > 0) {
        cleanTarget[t] = v;
        hasAny = true;
      }
    }
    if (hasAny) out.targetAllocation = cleanTarget;
  }

  if (data.projections) {
    out.projections = {
      ...(typeof data.projections.horizonYears === 'number'
        ? { horizonYears: data.projections.horizonYears }
        : {}),
      ...(typeof data.projections.inflationRate === 'number'
        ? { inflationRate: data.projections.inflationRate }
        : {}),
      ...(data.projections.expectedAnnualReturn
        ? { expectedAnnualReturn: data.projections.expectedAnnualReturn }
        : {}),
    };
  }

  return out;
}

export function validatePortfolioJson(raw: unknown): { ok: true; data: PortfolioData } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Il file JSON deve contenere un oggetto radice valido.' };
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.assets)) {
    return { ok: false, error: 'Manca l\'array obbligatorio "assets".' };
  }
  if (!Array.isArray(obj.snapshots)) {
    return { ok: false, error: 'Manca l\'array obbligatorio "snapshots".' };
  }

  const validTypes = new Set<string>(ASSET_TYPES);
  for (let i = 0; i < obj.assets.length; i++) {
    const a = obj.assets[i] as Record<string, unknown>;
    if (!a || (typeof a.id !== 'number' && typeof a.id !== 'string')) {
      return { ok: false, error: `Asset #${i + 1}: campo "id" mancante o non valido.` };
    }
    if (typeof a.name !== 'string' || !a.name.trim()) {
      return { ok: false, error: `Asset id=${a.id}: campo "name" mancante.` };
    }
    if (typeof a.type !== 'string' || !validTypes.has(a.type)) {
      return {
        ok: false,
        error: `Asset "${a.name}": "type" deve essere uno tra cash, etf, fund, stock, bond, insurance, crypto.`,
      };
    }
    if (typeof a.broker !== 'string' || !a.broker.trim()) {
      return { ok: false, error: `Asset "${a.name}": campo "broker" mancante.` };
    }
  }

  for (let i = 0; i < obj.snapshots.length; i++) {
    const s = obj.snapshots[i] as Record<string, unknown>;
    if (!s || typeof s.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) {
      return { ok: false, error: `Snapshot #${i + 1}: "date" deve essere in formato YYYY-MM-DD.` };
    }
    if (!Array.isArray(s.assets)) {
      return { ok: false, error: `Snapshot ${s.date}: manca l'array "assets".` };
    }
  }

  const data: PortfolioData = {
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name : 'Il mio Portafoglio',
    currency: typeof obj.currency === 'string' && obj.currency.trim() ? obj.currency.toUpperCase() : 'EUR',
    assets: obj.assets as AssetDef[],
    snapshots: sortSnapshots(obj.snapshots as Snapshot[]),
    recurring: Array.isArray(obj.recurring) ? (obj.recurring as PortfolioData['recurring']) : undefined,
    targetAllocation:
      obj.targetAllocation && typeof obj.targetAllocation === 'object'
        ? (obj.targetAllocation as PortfolioData['targetAllocation'])
        : undefined,
    projections:
      obj.projections && typeof obj.projections === 'object'
        ? (obj.projections as PortfolioData['projections'])
        : undefined,
  };

  return { ok: true, data };
}

export function formatCurrency(
  value: number,
  currency = 'EUR',
  compact = false,
  locale = 'it-IT'
): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: compact ? 1 : Math.abs(value) >= 1000 ? 0 : 2,
      notation: compact ? 'compact' : 'standard',
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

export function formatPct(value: number, withSign = false): string {
  const sign = withSign && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

export function buildPlainTextSummary(
  portfolioName: string,
  positions: ComputedPosition[],
  baseCurrency: string,
  locale = 'it-IT'
): string {
  const byBroker = new Map<string, { total: number; items: ComputedPosition[] }>();
  for (const p of positions) {
    const broker = p.asset.broker.trim() || 'Altro';
    const existing = byBroker.get(broker) ?? { total: 0, items: [] };
    existing.total += p.totalBase;
    existing.items.push(p);
    byBroker.set(broker, existing);
  }

  const sortedBrokers = Array.from(byBroker.entries()).sort((a, b) => b[1].total - a[1].total);
  const lines: string[] = [portfolioName];

  sortedBrokers.forEach(([broker, group], idx) => {
    if (idx > 0) lines.push('');
    lines.push(`${broker}:`);
    for (const p of group.items) {
      lines.push(`${p.asset.name} - ${formatCurrency(p.totalBase, baseCurrency, false, locale)}`);
    }
  });

  return lines.join('\n');
}
