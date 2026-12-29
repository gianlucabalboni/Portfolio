import React, { useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Repeat,
  Coins,
  Scale,
  Globe,
  Building2,
} from 'lucide-react';
import { ASSET_TYPES, ASSET_TYPE_META } from '../lib/constants';
import { formatCurrency, formatPct } from '../lib/calculations';
import { useI18n } from '../lib/i18n';
import { useTheme } from '../lib/theme';
import type {
  AssetType,
  GroupSummary,
  HistoryPoint,
  RebalanceRow,
} from '../types/portfolio';

interface OverviewTabProps {
  currency: string;
  totalBase: number;
  investedBase: number;
  totalIncomeBase: number;
  pnlBase: number;
  pnlPct: number;
  annualIncomeBase: number;
  annualCostBase: number;
  weightedTerPct: number;
  totalMonthlyPacBase: number;
  byType: GroupSummary[];
  byBroker: GroupSummary[];
  byRegion: GroupSummary[];
  history: HistoryPoint[];
  rebalancing: RebalanceRow[];
  hasTargetAllocation: boolean;
  onGoToTab: (tab: 'overview' | 'assets' | 'projections' | 'snapshots') => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  currency,
  totalBase,
  investedBase,
  totalIncomeBase,
  pnlBase,
  pnlPct,
  annualIncomeBase,
  annualCostBase,
  weightedTerPct,
  totalMonthlyPacBase,
  byType,
  byBroker,
  byRegion,
  history,
  rebalancing,
  hasTargetAllocation,
  onGoToTab,
}) => {
  const { t, locale } = useI18n();
  const { chart } = useTheme();
  const [historyMode, setHistoryMode] = useState<'total' | 'stacked'>('total');

  const isPositive = pnlBase >= 0;
  const fmt = (v: number, compact = false) => formatCurrency(v, currency, compact, locale);

  const historyWithDelta = history.map((point, idx) => {
    const prev = idx > 0 ? history[idx - 1] : null;
    const deltaBase = prev ? point.totalBase - prev.totalBase : null;
    const deltaPct = prev && prev.totalBase > 0 ? (deltaBase! / prev.totalBase) * 100 : null;
    return { ...point, deltaBase, deltaPct, ...point.byType };
  });

  const renderHistoryTotalTooltip = ({
    active,
    payload,
  }: {
    active?: boolean;
    payload?: ReadonlyArray<{ payload?: (typeof historyWithDelta)[number] }>;
  }) => {
    const d = payload?.[0]?.payload;
    if (!active || !d) return null;
    const pnlPos = d.pnlBase >= 0;
    return (
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-3.5 text-xs min-w-[220px] space-y-2">
        <div className="font-mono font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-1.5">
          {d.date}
        </div>
        <div className="space-y-1 tabular-nums">
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              {t.chartTotalValue}
            </span>
            <span className="font-bold text-slate-900 dark:text-white">{fmt(d.totalBase)}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-400" />
              {t.chartInvestedCapital}
            </span>
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {fmt(d.investedBase)}
            </span>
          </div>
        </div>
        <div className="border-t border-slate-200 dark:border-slate-800 pt-1.5 space-y-1 tabular-nums">
          {d.incomeBase > 0 && (
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400">{t.lblIncomeShort}</span>
              <span className="font-medium text-amber-600 dark:text-amber-400">
                +{fmt(d.incomeBase)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">{t.colPnl}</span>
            <span
              className={`font-semibold ${
                pnlPos
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {pnlPos ? '+' : ''}
              {fmt(d.pnlBase)} ({formatPct(d.pnlPct, true)})
            </span>
          </div>
          {d.deltaBase !== null && d.deltaPct !== null && (
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400">{t.tooltipVsPrev}</span>
              <span
                className={`font-medium ${
                  d.deltaBase >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {d.deltaBase >= 0 ? '+' : ''}
                {fmt(d.deltaBase)} ({formatPct(d.deltaPct, true)})
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderHistoryStackedTooltip = ({
    active,
    payload,
  }: {
    active?: boolean;
    payload?: ReadonlyArray<{ payload?: (typeof historyWithDelta)[number] }>;
  }) => {
    const d = payload?.[0]?.payload;
    if (!active || !d) return null;
    const rows = ASSET_TYPES.map((typeKey) => ({
      typeKey,
      val: d.byType[typeKey] ?? 0,
      pct: d.totalBase > 0 ? ((d.byType[typeKey] ?? 0) / d.totalBase) * 100 : 0,
    }))
      .filter((r) => r.val > 0)
      .sort((a, b) => b.val - a.val);

    return (
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-3.5 text-xs min-w-[230px] space-y-2">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-1.5">
          <span className="font-mono font-semibold text-slate-900 dark:text-white">{d.date}</span>
          <span className="font-bold text-slate-900 dark:text-white tabular-nums">
            {fmt(d.totalBase)}
          </span>
        </div>
        <div className="space-y-1.5 tabular-nums">
          {rows.map((r) => (
            <div key={r.typeKey} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: ASSET_TYPE_META[r.typeKey].color }}
                />
                {t.assetTypes[r.typeKey]}
              </span>
              <span className="text-slate-900 dark:text-white font-medium">
                {fmt(r.val)}{' '}
                <span className="text-slate-400 dark:text-slate-500">({r.pct.toFixed(1)}%)</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderGroupPieTooltip = ({
    active,
    payload,
  }: {
    active?: boolean;
    payload?: ReadonlyArray<{ payload?: GroupSummary }>;
  }) => {
    const g = payload?.[0]?.payload;
    if (!active || !g) return null;
    const pos = g.pnlBase >= 0;
    return (
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-3.5 text-xs min-w-[210px] space-y-2">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-1.5">
          <span className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: g.color }}
            />
            {g.label}
          </span>
          <span className="text-[11px] text-slate-400">
            {g.count} {t.filteredAssets}
          </span>
        </div>
        <div className="space-y-1 tabular-nums">
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">{t.chartValue}</span>
            <span className="font-bold text-slate-900 dark:text-white">{fmt(g.totalBase)}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">{t.tooltipWeight}</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {g.weightPct.toFixed(1)}%
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">{t.kpiInvested}</span>
            <span className="text-slate-700 dark:text-slate-300">{fmt(g.investedBase)}</span>
          </div>
          {g.incomeBase > 0 && (
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400">{t.lblIncomeShort}</span>
              <span className="font-medium text-amber-600 dark:text-amber-400">
                +{fmt(g.incomeBase)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">{t.colPnl}</span>
            <span
              className={`font-semibold ${
                pos ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {pos ? '+' : ''}
              {fmt(g.pnlBase)} ({formatPct(g.pnlPct, true)})
            </span>
          </div>
        </div>
      </div>
    );
  };

  const localizedByType = byType.map((g) => ({
    ...g,
    label: t.assetTypes[g.key as AssetType] ?? g.label,
  }));

  const cardClass =
    'rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-5 shadow-xs dark:shadow-none';

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Value */}
        <div className={cardClass}>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>{t.kpiTotal}</span>
            <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
            {fmt(totalBase)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {t.kpiInvested}:{' '}
            <span className="text-slate-700 dark:text-slate-200">{fmt(investedBase)}</span>
          </div>
        </div>

        {/* P&L */}
        <div className={cardClass}>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>{t.kpiPnl}</span>
            {isPositive ? (
              <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <TrendingDown className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            )}
          </div>
          <div
            className={`mt-2 text-2xl sm:text-3xl font-bold tabular-nums ${
              isPositive
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {isPositive ? '+' : ''}
            {fmt(pnlBase)}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-xs">
            <span
              className={`px-2 py-0.5 rounded-full font-semibold tabular-nums ${
                isPositive
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
              }`}
            >
              {formatPct(pnlPct, true)}
            </span>
            <span className="text-slate-500 dark:text-slate-400">{t.kpiOnInvested}</span>
          </div>
          {totalIncomeBase > 0 && (
            <div className="mt-1 text-[11px] text-amber-600 dark:text-amber-400 tabular-nums">
              {t.includesIncomeNote.replace('{amount}', `+${fmt(totalIncomeBase)}`)}
            </div>
          )}
        </div>

        {/* PAC */}
        <div
          onClick={() => onGoToTab('projections')}
          className={`cursor-pointer ${cardClass} hover:border-slate-300 dark:hover:border-slate-700 transition-colors`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>{t.kpiPacMonthly}</span>
            <Repeat className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
            {fmt(totalMonthlyPacBase)}
            <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
              {t.perMonth}
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {fmt(totalMonthlyPacBase * 12)} {t.perYearScheduled}
          </div>
        </div>

        {/* Passive income & TER */}
        <div className={cardClass}>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>{t.kpiIncomeYear}</span>
            <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
            {fmt(annualIncomeBase)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums flex items-center justify-between">
            <span>
              {t.kpiYield}:{' '}
              {totalBase > 0 ? formatPct((annualIncomeBase / totalBase) * 100) : '0%'}
            </span>
            <span>
              {t.kpiAvgTer}:{' '}
              <span className="text-slate-700 dark:text-slate-200">
                {weightedTerPct.toFixed(2)}%
              </span>{' '}
              ({fmt(annualCostBase)})
            </span>
          </div>
        </div>
      </div>

      {/* Historical performance chart */}
      <div className={cardClass}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.historyTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {history.length === 1
                ? t.historySubSingle
                : t.historySubPlural.replace('{n}', String(history.length))}
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-950 p-1 border border-slate-200 dark:border-slate-800 text-xs">
            <button
              onClick={() => setHistoryMode('total')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                historyMode === 'total'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.historyModeTotal}
            </button>
            <button
              onClick={() => setHistoryMode('stacked')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                historyMode === 'stacked'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.historyModeStacked}
            </button>
          </div>
        </div>

        {history.length < 2 ? (
          <div className="h-56 flex flex-col items-center justify-center text-center border border-dashed border-slate-300 dark:border-slate-800 rounded-xl p-6">
            <p className="text-sm text-slate-600 dark:text-slate-300 font-medium">
              {t.historyEmpty}
            </p>
            <button
              onClick={() => onGoToTab('snapshots')}
              className="mt-3 px-4 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
            >
              {t.btnNewSnapshot}
            </button>
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {historyMode === 'total' ? (
                <AreaChart
                  data={historyWithDelta}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="gradTotal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradInvested" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#64748b" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#64748b" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} vertical={false} />
                  <XAxis
                    dataKey="date"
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
                    tickFormatter={(v) => fmt(v, true)}
                  />
                  <Tooltip content={renderHistoryTotalTooltip} />
                  <Area
                    type="monotone"
                    dataKey="investedBase"
                    stroke="#94a3b8"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    fill="url(#gradInvested)"
                  />
                  <Area
                    type="monotone"
                    dataKey="totalBase"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fill="url(#gradTotal)"
                  />
                </AreaChart>
              ) : (
                <AreaChart
                  data={historyWithDelta}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} vertical={false} />
                  <XAxis
                    dataKey="date"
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
                    tickFormatter={(v) => fmt(v, true)}
                  />
                  <Tooltip content={renderHistoryStackedTooltip} />
                  {ASSET_TYPES.map((type) => (
                    <Area
                      key={type}
                      type="monotone"
                      dataKey={type}
                      stackId="1"
                      stroke={ASSET_TYPE_META[type].color}
                      fill={ASSET_TYPE_META[type].color}
                      fillOpacity={0.55}
                    />
                  ))}
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Allocation by Type & Broker */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* By Asset Class */}
        <div className={cardClass}>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
            {t.allocCategory}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={localizedByType}
                    dataKey="totalBase"
                    nameKey="label"
                    innerRadius={56}
                    outerRadius={84}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {localizedByType.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={renderGroupPieTooltip} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2.5">
              {localizedByType.map((g) => (
                <div key={g.key} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: g.color }}
                    />
                    <span className="text-slate-700 dark:text-slate-200 font-medium truncate">
                      {g.label}
                    </span>
                    <span className="text-slate-400 dark:text-slate-500">({g.count})</span>
                  </div>
                  <div className="text-right tabular-nums shrink-0 ml-2">
                    <div className="text-slate-900 dark:text-slate-100 font-semibold">
                      {fmt(g.totalBase)}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {g.weightPct.toFixed(1)}% ·{' '}
                      <span
                        className={
                          g.pnlBase >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        {formatPct(g.pnlPct, true)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* By Broker */}
        <div className={cardClass}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              {t.allocBroker}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {byBroker.length} {t.intermediaries}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={byBroker}
                    dataKey="totalBase"
                    nameKey="label"
                    innerRadius={56}
                    outerRadius={84}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {byBroker.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={renderGroupPieTooltip} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
              {byBroker.map((g) => (
                <div key={g.key} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: g.color }}
                    />
                    <span className="text-slate-700 dark:text-slate-200 font-medium truncate">
                      {g.label}
                    </span>
                    <span className="text-slate-400 dark:text-slate-500">({g.count})</span>
                  </div>
                  <div className="text-right tabular-nums shrink-0 ml-2">
                    <div className="text-slate-900 dark:text-slate-100 font-semibold">
                      {fmt(g.totalBase)}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {g.weightPct.toFixed(1)}% ·{' '}
                      <span
                        className={
                          g.pnlBase >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        {formatPct(g.pnlPct, true)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Rebalancing & Geography */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Rebalancing */}
        <div className={`lg:col-span-2 ${cardClass}`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Scale className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              {t.rebalanceTitle}
            </h2>
            <button
              onClick={() => onGoToTab('snapshots')}
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
            >
              {t.btnEditTarget}
            </button>
          </div>

          {!hasTargetAllocation ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
              {t.noTargetText}{' '}
              <button
                onClick={() => onGoToTab('snapshots')}
                className="text-emerald-600 dark:text-emerald-400 underline cursor-pointer"
              >
                {t.noTargetLink}
              </button>
              .
            </p>
          ) : (
            <div className="space-y-3.5">
              {rebalancing.map((row) => (
                <div key={row.type} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: row.color }}
                      />
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {t.assetTypes[row.type]}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="text-slate-700 dark:text-slate-300">
                        {row.currentPct.toFixed(1)}%{' '}
                        <span className="text-slate-400 dark:text-slate-500">
                          / {row.targetPct.toFixed(0)}%
                        </span>
                      </span>
                      <span
                        className={`min-w-[92px] text-right font-semibold ${
                          Math.abs(row.diffPct) < 1
                            ? 'text-slate-400'
                            : row.suggestedDeltaBase > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {row.suggestedDeltaBase > 0 ? '+' : ''}
                        {fmt(row.suggestedDeltaBase)}
                      </span>
                    </div>
                  </div>
                  <div className="relative h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="absolute inset-y-0 left-0 rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, row.currentPct)}%`,
                        backgroundColor: row.color,
                      }}
                    />
                    {row.targetPct > 0 && (
                      <div
                        className="absolute inset-y-0 w-0.5 bg-slate-900 dark:bg-white shadow"
                        style={{ left: `${Math.min(100, row.targetPct)}%` }}
                        title={`Target: ${row.targetPct}%`}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Region breakdown */}
        <div className={cardClass}>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
            <Globe className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            {t.geoTitle}
          </h2>
          <div className="space-y-3">
            {byRegion.map((r) => (
              <div key={r.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 dark:text-slate-200 font-medium">{r.label}</span>
                  <span className="tabular-nums text-slate-600 dark:text-slate-300">
                    {r.weightPct.toFixed(1)}% · {fmt(r.totalBase)}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, r.weightPct)}%`,
                      backgroundColor: r.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
