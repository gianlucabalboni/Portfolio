import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { Plus, Trash2, Repeat, TrendingUp, Sliders, Sparkles } from 'lucide-react';
import {
  ASSET_TYPES,
  ASSET_TYPE_META,
  DEFAULT_EXPECTED_RETURNS,
} from '../lib/constants';
import {
  computeProjections,
  convertToBase,
  formatCurrency,
  formatPct,
  frequencyToMonthly,
} from '../lib/calculations';
import { useI18n } from '../lib/i18n';
import { useTheme } from '../lib/theme';
import type {
  AssetType,
  ComputedPosition,
  Frequency,
  PortfolioData,
  ProjectionsConfig,
  RecurringPlan,
} from '../types/portfolio';

interface ProjectionsTabProps {
  portfolio: PortfolioData;
  positions: ComputedPosition[];
  rates: Record<string, number>;
  onUpdateRecurring: (recurring: RecurringPlan[]) => void;
  onUpdateProjections: (projections: ProjectionsConfig) => void;
}

export const ProjectionsTab: React.FC<ProjectionsTabProps> = ({
  portfolio,
  positions,
  rates,
  onUpdateRecurring,
  onUpdateProjections,
}) => {
  const { t, locale } = useI18n();
  const { chart } = useTheme();
  const baseCur = (portfolio.currency || 'EUR').toUpperCase();
  const fmt = (v: number, cur = baseCur, compact = false) =>
    formatCurrency(v, cur, compact, locale);

  const horizonYears = portfolio.projections?.horizonYears ?? 15;
  const inflationRate = portfolio.projections?.inflationRate ?? 2.0;
  const expectedReturns: Record<AssetType, number> = {
    ...DEFAULT_EXPECTED_RETURNS,
    ...(portfolio.projections?.expectedAnnualReturn ?? {}),
  };

  const [includePac, setIncludePac] = useState(true);
  const [extraMonthly, setExtraMonthly] = useState(0);

  const [newAssetId, setNewAssetId] = useState<string>(
    portfolio.assets[0] ? String(portfolio.assets[0].id) : ''
  );
  const [newAmount, setNewAmount] = useState('250');
  const [newFreq, setNewFreq] = useState<Frequency>('monthly');

  const recurring = portfolio.recurring ?? [];

  const assetMap = useMemo(() => {
    const m = new Map<string, PortfolioData['assets'][number]>();
    for (const a of portfolio.assets) m.set(String(a.id), a);
    return m;
  }, [portfolio.assets]);

  const totalPacMonthlyBase = useMemo(() => {
    return recurring.reduce((sum, plan) => {
      const asset = assetMap.get(String(plan.assetId));
      if (!asset) return sum;
      const cur = (asset.currency || baseCur).toUpperCase();
      return (
        sum +
        convertToBase(frequencyToMonthly(plan.amount, plan.frequency), cur, baseCur, rates)
      );
    }, 0);
  }, [recurring, assetMap, baseCur, rates]);

  const projectionPoints = useMemo(
    () =>
      computeProjections({
        portfolio,
        positions,
        rates,
        horizonYears,
        inflationRate,
        expectedReturns,
        extraMonthlyContribution: extraMonthly,
        includeRecurringPac: includePac,
      }),
    [
      portfolio,
      positions,
      rates,
      horizonYears,
      inflationRate,
      expectedReturns,
      extraMonthly,
      includePac,
    ]
  );

  const finalPoint = projectionPoints[projectionPoints.length - 1];
  const compoundGain = finalPoint ? finalPoint.base - finalPoint.contributed : 0;
  const multiplier =
    finalPoint && finalPoint.contributed > 0 ? finalPoint.base / finalPoint.contributed : 1;

  const handleAddPac = (e: React.FormEvent) => {
    e.preventDefault();
    const asset = assetMap.get(newAssetId);
    const amount = parseFloat(newAmount.replace(',', '.'));
    if (!asset || !Number.isFinite(amount) || amount <= 0) return;

    onUpdateRecurring([...recurring, { assetId: asset.id, amount, frequency: newFreq }]);
  };

  const handleRemovePac = (idx: number) => {
    onUpdateRecurring(recurring.filter((_, i) => i !== idx));
  };

  const updateProj = (patch: Partial<ProjectionsConfig>) => {
    onUpdateProjections({
      horizonYears,
      inflationRate,
      expectedAnnualReturn: expectedReturns,
      ...patch,
    });
  };

  const updateReturn = (type: AssetType, val: number) => {
    updateProj({
      expectedAnnualReturn: {
        ...expectedReturns,
        [type]: Number.isFinite(val) ? val : 0,
      },
    });
  };

  const renderProjectionTooltip = ({
    active,
    payload,
  }: {
    active?: boolean;
    payload?: ReadonlyArray<{ payload?: (typeof projectionPoints)[number] }>;
  }) => {
    const d = payload?.[0]?.payload;
    if (!active || !d) return null;
    const gainBase = d.base - d.contributed;
    const gainPct = d.contributed > 0 ? (gainBase / d.contributed) * 100 : 0;
    const mult = d.contributed > 0 ? d.base / d.contributed : 1;

    return (
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-3.5 text-xs min-w-[250px] space-y-2">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-1.5">
          <span className="font-bold text-slate-900 dark:text-white font-mono">
            {d.calendarYear}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {t.tooltipYearOffset} +{d.year}
          </span>
        </div>
        <div className="space-y-1 tabular-nums">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <span className="w-2 h-2 rounded-full bg-sky-500" />
              {t.legendOptimistic}
            </span>
            <span className="font-medium text-sky-600 dark:text-sky-400">
              {fmt(d.optimistic)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              {t.scenarioBaseNominal}
            </span>
            <span className="font-bold text-emerald-600 dark:text-emerald-400">
              {fmt(d.base)} <span className="text-[11px] opacity-80">({mult.toFixed(2)}×)</span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              {t.legendBaseReal}
            </span>
            <span className="font-medium text-amber-600 dark:text-amber-400">
              {fmt(d.baseReal)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              {t.legendPessimistic}
            </span>
            <span className="font-medium text-rose-600 dark:text-rose-400">
              {fmt(d.pessimistic)}
            </span>
          </div>
        </div>
        <div className="border-t border-slate-200 dark:border-slate-800 pt-1.5 space-y-1 tabular-nums">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <span className="w-2 h-2 rounded-full bg-slate-400" />
              {t.scenarioContributed}
            </span>
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {fmt(d.contributed)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">{t.tooltipCompoundBase}</span>
            <span className="font-semibold text-amber-600 dark:text-amber-400">
              +{fmt(gainBase)} ({formatPct(gainPct, true)})
            </span>
          </div>
        </div>
      </div>
    );
  };

  const cardClass =
    'rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-5 shadow-xs dark:shadow-none';
  const inputClass =
    'px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500';

  return (
    <div className="space-y-6">
      {/* PAC / Recurring Investments Section */}
      <div className={`${cardClass} space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Repeat className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              {t.pacTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.pacDesc}</p>
          </div>
          <div className="text-right tabular-nums">
            <div className="text-lg font-bold text-slate-900 dark:text-white">
              {fmt(totalPacMonthlyBase)}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                {' '}
                {t.perMonthSpaced}
              </span>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {fmt(totalPacMonthlyBase * 12)} {t.perYearSpaced}
            </div>
          </div>
        </div>

        {/* List of PACs */}
        {recurring.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {recurring.map((plan, idx) => {
              const asset = assetMap.get(String(plan.assetId));
              if (!asset) return null;
              const cur = (asset.currency || baseCur).toUpperCase();
              const monthlyBase = convertToBase(
                frequencyToMonthly(plan.amount, plan.frequency),
                cur,
                baseCur,
                rates
              );
              const meta = ASSET_TYPE_META[asset.type];
              return (
                <div
                  key={`${plan.assetId}-${idx}`}
                  className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${meta.bgClass} ${meta.textClass}`}
                      >
                        {t.assetTypesShort[asset.type]}
                      </span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {asset.name}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                      <span className="text-slate-800 dark:text-slate-200 font-medium">
                        {fmt(plan.amount, cur)}
                      </span>{' '}
                      · {t.frequencies[plan.frequency]}
                      {plan.frequency !== 'monthly' && (
                        <span className="text-slate-400 dark:text-slate-500">
                          {' '}
                          ({fmt(monthlyBase)}
                          {t.perMonth})
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => handleRemovePac(idx)}
                    title={t.removePacTitle}
                    className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-xs text-slate-500 dark:text-slate-400 py-3 px-4 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-dashed border-slate-300 dark:border-slate-800">
            {t.pacEmpty}
          </div>
        )}

        {/* Add PAC inline form */}
        {portfolio.assets.length > 0 && (
          <form
            onSubmit={handleAddPac}
            className="flex flex-wrap items-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800/70"
          >
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                {t.colAsset}
              </label>
              <select
                value={newAssetId}
                onChange={(e) => setNewAssetId(e.target.value)}
                className={`w-full ${inputClass}`}
              >
                {portfolio.assets.map((a) => (
                  <option key={String(a.id)} value={String(a.id)}>
                    [{t.assetTypesShort[a.type]}] {a.name} ({a.broker})
                  </option>
                ))}
              </select>
            </div>
            <div className="w-32">
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                {t.fieldAmount}
              </label>
              <input
                type="number"
                step="any"
                min="1"
                required
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
                className={`w-full tabular-nums ${inputClass}`}
              />
            </div>
            <div className="w-36">
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                {t.fieldFrequency}
              </label>
              <select
                value={newFreq}
                onChange={(e) => setNewFreq(e.target.value as Frequency)}
                className={`w-full ${inputClass}`}
              >
                {(['weekly', 'monthly', 'quarterly', 'yearly'] as Frequency[]).map((f) => (
                  <option key={f} value={f}>
                    {t.frequencies[f]}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white dark:text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t.btnAddPac}
            </button>
          </form>
        )}
      </div>

      {/* Simulation Controls */}
      <div className={`${cardClass} space-y-5`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            {t.simParamsTitle}
          </h2>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includePac}
              onChange={(e) => setIncludePac(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-700 accent-emerald-500"
            />
            {t.includePacLabel} ({fmt(totalPacMonthlyBase)}
            {t.perMonth})
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-slate-500 dark:text-slate-400">{t.horizonLabel}</span>
              <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                {horizonYears} {t.yearsUnit}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={40}
              value={horizonYears}
              onChange={(e) => updateProj({ horizonYears: Number(e.target.value) })}
              className="w-full accent-emerald-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-slate-500 dark:text-slate-400">{t.inflationLabel}</span>
              <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                {inflationRate.toFixed(1)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={6}
              step={0.1}
              value={inflationRate}
              onChange={(e) => updateProj({ inflationRate: Number(e.target.value) })}
              className="w-full accent-amber-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-slate-500 dark:text-slate-400">{t.extraContribLabel}</span>
              <span className="font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                +{fmt(extraMonthly)}
                {t.perMonth}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={3000}
              step={50}
              value={extraMonthly}
              onChange={(e) => setExtraMonthly(Number(e.target.value))}
              className="w-full accent-sky-500"
            />
          </div>
        </div>

        {/* Expected returns per asset class */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800/70">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-2.5">
            {t.expectedReturnsDesc}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {ASSET_TYPES.map((typeKey) => (
              <div
                key={typeKey}
                className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: ASSET_TYPE_META[typeKey].color }}
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300 truncate">
                    {t.assetTypesShort[typeKey]}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    step="0.5"
                    value={expectedReturns[typeKey]}
                    onChange={(e) => updateReturn(typeKey, parseFloat(e.target.value))}
                    className="w-14 px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-right text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-emerald-500"
                  />
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* End-of-horizon KPI cards */}
      {finalPoint && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900/80 border border-emerald-500/40 dark:border-emerald-500/30 p-5 shadow-xs dark:shadow-none">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {t.projEstimatedValue} ({finalPoint.calendarYear})
            </div>
            <div className="mt-1.5 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {fmt(finalPoint.base)}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {t.projRange}: {fmt(finalPoint.pessimistic, baseCur, true)} –{' '}
              {fmt(finalPoint.optimistic, baseCur, true)}
            </div>
          </div>

          <div className={cardClass}>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t.projRealValue}</div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {fmt(finalPoint.baseReal)}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t.projNetInflation.replace('{rate}', inflationRate.toFixed(1))}
            </div>
          </div>

          <div className={cardClass}>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {t.projTotalContributed}
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-700 dark:text-slate-200 tabular-nums">
              {fmt(finalPoint.contributed)}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {t.projMonthlyContrib}:{' '}
              {fmt((includePac ? totalPacMonthlyBase : 0) + extraMonthly)}
            </div>
          </div>

          <div className={cardClass}>
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              {t.projCompoundGain}
            </div>
            <div className="mt-1.5 text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              +{fmt(compoundGain)}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {t.projMultiplier}:{' '}
              <strong className="text-slate-900 dark:text-white">{multiplier.toFixed(2)}×</strong>
            </div>
          </div>
        </div>
      )}

      {/* Multi-scenario chart */}
      <div className={cardClass}>
        <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
          <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          {t.projChartTitle.replace('{years}', String(horizonYears))}
        </h2>
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={projectionPoints} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="projOpt" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="projBase" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} vertical={false} />
              <XAxis
                dataKey="calendarYear"
                stroke={chart.axisStroke}
                fontSize={12}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                stroke={chart.axisStroke}
                fontSize={12}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => fmt(v, baseCur, true)}
              />
              <Tooltip content={renderProjectionTooltip} />
              <Legend
                wrapperStyle={{ fontSize: '12px', paddingTop: '12px', color: chart.axisStroke }}
                formatter={(value) => {
                  const labels: Record<string, string> = {
                    optimistic: t.legendOptimistic,
                    base: t.legendBase,
                    baseReal: t.legendBaseReal,
                    pessimistic: t.legendPessimistic,
                    contributed: t.legendContributed,
                  };
                  return labels[value] ?? value;
                }}
              />
              <Area
                type="monotone"
                dataKey="optimistic"
                stroke="#0ea5e9"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill="url(#projOpt)"
              />
              <Area
                type="monotone"
                dataKey="base"
                stroke="#10b981"
                strokeWidth={2.5}
                fill="url(#projBase)"
              />
              <Area
                type="monotone"
                dataKey="baseReal"
                stroke="#f59e0b"
                strokeWidth={1.8}
                fill="none"
              />
              <Area
                type="monotone"
                dataKey="pessimistic"
                stroke="#f43f5e"
                strokeWidth={1.5}
                strokeDasharray="3 3"
                fill="none"
              />
              <Area
                type="monotone"
                dataKey="contributed"
                stroke="#94a3b8"
                strokeWidth={1.5}
                fill="none"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Projected final asset mix */}
      {finalPoint && finalPoint.base > 0 && (
        <div className={cardClass}>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
            {t.projectedMixTitle.replace('{year}', String(finalPoint.calendarYear))}
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {ASSET_TYPES.map((typeKey) => {
              const val = finalPoint.byType[typeKey];
              const pct = finalPoint.base > 0 ? (val / finalPoint.base) * 100 : 0;
              return (
                <div
                  key={typeKey}
                  className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3 space-y-1"
                >
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: ASSET_TYPE_META[typeKey].color }}
                    />
                    {t.assetTypes[typeKey]}
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {fmt(val, baseCur, true)}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {pct.toFixed(1)}%
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
