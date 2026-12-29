import React, { useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2, ArrowUpDown, Repeat, RefreshCw } from 'lucide-react';
import { ASSET_TYPES, ASSET_TYPE_META } from '../lib/constants';
import { formatCurrency, formatPct } from '../lib/calculations';
import { useI18n } from '../lib/i18n';
import type { AssetType, ComputedPosition } from '../types/portfolio';

interface AssetsTabProps {
  currency: string;
  positions: ComputedPosition[];
  refreshingPrices: boolean;
  priceStatusBanner: string | null;
  onRefreshPrices: () => void;
  onAddAsset: () => void;
  onEditAsset: (assetId: number | string) => void;
  onDeleteAsset: (assetId: number | string) => void;
}

type SortKey = 'totalBase' | 'pnlBase' | 'pnlPct' | 'weightPct' | 'name';

export const AssetsTab: React.FC<AssetsTabProps> = ({
  currency,
  positions,
  refreshingPrices,
  priceStatusBanner,
  onRefreshPrices,
  onAddAsset,
  onEditAsset,
  onDeleteAsset,
}) => {
  const { t, locale } = useI18n();
  const [typeFilter, setTypeFilter] = useState<AssetType | 'all'>('all');
  const [brokerFilter, setBrokerFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('totalBase');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const fmt = (v: number, cur = currency) => formatCurrency(v, cur, false, locale);

  const brokers = useMemo(() => {
    return Array.from(new Set(positions.map((p) => p.asset.broker))).sort();
  }, [positions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return positions
      .filter((p) => (typeFilter === 'all' ? true : p.asset.type === typeFilter))
      .filter((p) => (brokerFilter === 'all' ? true : p.asset.broker === brokerFilter))
      .filter((p) => {
        if (!q) return true;
        return (
          p.asset.name.toLowerCase().includes(q) ||
          p.asset.broker.toLowerCase().includes(q) ||
          (p.asset.ticker ?? '').toLowerCase().includes(q) ||
          (p.asset.isin ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const mult = sortDir === 'asc' ? 1 : -1;
        if (sortKey === 'name') return a.asset.name.localeCompare(b.asset.name) * mult;
        return (a[sortKey] - b[sortKey]) * mult;
      });
  }, [positions, typeFilter, brokerFilter, search, sortKey, sortDir]);

  const filteredTotal = filtered.reduce((s, p) => s + p.totalBase, 0);
  const filteredPnl = filtered.reduce((s, p) => s + p.pnlBase, 0);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar: Row 1 (Search, Broker & Primary Actions) + Row 2 (Category Pills) */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Left: Search & Broker filter */}
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <select
              value={brokerFilter}
              onChange={(e) => setBrokerFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              <option value="all">{t.allBrokers}</option>
              {brokers.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          {/* Right: Action buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onRefreshPrices}
              disabled={refreshingPrices}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-50 border border-sky-500/30 text-sky-700 dark:text-sky-300 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-wait"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingPrices ? 'animate-spin' : ''}`} />
              {refreshingPrices ? t.refreshingPrices : t.btnRefreshPrices}
            </button>

            <button
              onClick={onAddAsset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t.btnAddAsset}
            </button>
          </div>
        </div>

        {/* Row 2: Category filter pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setTypeFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
              typeFilter === 'all'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
            }`}
          >
            {t.filterAll} ({positions.length})
          </button>
          {ASSET_TYPES.map((type) => {
            const count = positions.filter((p) => p.asset.type === type).length;
            return (
              <button
                key={type}
                onClick={() => setTypeFilter(type)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                  typeFilter === type
                    ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-600'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: ASSET_TYPE_META[type].color }}
                />
                {t.assetTypes[type]} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {priceStatusBanner && (
        <div className="px-4 py-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-800 dark:text-sky-200 text-xs font-medium">
          {priceStatusBanner}
        </div>
      )}

      {/* Summary bar for current filter */}
      {(typeFilter !== 'all' || brokerFilter !== 'all' || search) && (
        <div className="flex flex-wrap items-center gap-4 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
          <span>
            {t.filteredCount}:{' '}
            <strong className="text-slate-900 dark:text-white">{filtered.length}</strong>{' '}
            {t.filteredAssets}
          </span>
          <span className="tabular-nums">
            {t.totalLabel}:{' '}
            <strong className="text-slate-900 dark:text-white">{fmt(filteredTotal)}</strong>
          </span>
          <span className="tabular-nums">
            {t.colPnl}:{' '}
            <strong
              className={
                filteredPnl >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }
            >
              {filteredPnl >= 0 ? '+' : ''}
              {fmt(filteredPnl)}
            </strong>
          </span>
        </div>
      )}

      {/* Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs dark:shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/40">
                <th className="py-3 px-4">
                  <button
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    {t.colAsset} <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3">{t.colBroker}</th>
                <th className="py-3 px-3 text-right">{t.colPosition}</th>
                <th className="py-3 px-3 text-right">
                  <button
                    onClick={() => toggleSort('totalBase')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    {t.colValue} <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    onClick={() => toggleSort('pnlBase')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    {t.colPnl} <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    onClick={() => toggleSort('weightPct')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    {t.colWeight} <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">{t.colInfoPac}</th>
                <th className="py-3 px-4 text-right">{t.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/70 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-12 text-center text-slate-500 dark:text-slate-400 text-sm"
                  >
                    {t.noAssetsMatch}
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const meta = ASSET_TYPE_META[p.asset.type];
                  const isPos = p.pnlBase >= 0;
                  const hasQuotes =
                    typeof p.entry.qty === 'number' && typeof p.entry.price === 'number';
                  return (
                    <tr
                      key={String(p.asset.id)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`mt-0.5 px-2 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${meta.bgClass} ${meta.textClass}`}
                          >
                            {t.assetTypesShort[p.asset.type]}
                          </span>
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 dark:text-white truncate max-w-[240px]">
                              {p.asset.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono flex items-center gap-2">
                              {p.asset.ticker && <span>{p.asset.ticker}</span>}
                              {p.asset.isin && (
                                <span className="text-slate-400 dark:text-slate-500">
                                  {p.asset.isin}
                                </span>
                              )}
                              {p.currency !== currency && (
                                <span className="px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 font-sans">
                                  {p.currency}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-700 dark:text-slate-300">
                        {p.asset.broker}
                      </td>
                      <td className="py-3.5 px-3 text-right text-xs tabular-nums">
                        {hasQuotes ? (
                          <div>
                            <div className="text-slate-800 dark:text-slate-200 font-medium">
                              {p.entry.qty} × {fmt(p.entry.price!, p.currency)}
                            </div>
                            <div className="text-slate-400 dark:text-slate-500">
                              {t.avgPriceShort}: {fmt(p.entry.buyPrice ?? p.entry.price!, p.currency)}
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div className="text-slate-700 dark:text-slate-200">
                              {t.countervalue}
                            </div>
                            {p.investedNative !== p.totalNative && (
                              <div className="text-slate-400 dark:text-slate-500">
                                {t.invShort}: {fmt(p.investedNative, p.currency)}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {fmt(p.totalBase)}
                        </div>
                        {p.currency !== currency && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {fmt(p.totalNative, p.currency)}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums">
                        <div
                          className={`font-semibold text-xs ${
                            isPos
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isPos ? '+' : ''}
                          {fmt(p.pnlBase)}
                        </div>
                        <div
                          className={`text-[11px] ${
                            isPos
                              ? 'text-emerald-600/80 dark:text-emerald-400/80'
                              : 'text-rose-600/80 dark:text-rose-400/80'
                          }`}
                        >
                          {formatPct(p.pnlPct, true)}
                        </div>
                        {p.incomeBase > 0 && (
                          <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                            {t.pnlCapitalShort}: {p.capitalPnlBase >= 0 ? '+' : ''}
                            {fmt(p.capitalPnlBase)} · {t.pnlIncomeShort}: +{fmt(p.incomeBase)}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {p.weightPct.toFixed(1)}%
                      </td>
                      <td className="py-3.5 px-3 text-right text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                        {p.asset.ter !== undefined && <div>TER {p.asset.ter}%</div>}
                        {p.asset.apy !== undefined && (
                          <div className="text-sky-600 dark:text-sky-300">APY {p.asset.apy}%</div>
                        )}
                        {p.asset.couponRate !== undefined && (
                          <div className="text-amber-600 dark:text-amber-300">
                            {t.couponLabel} {p.asset.couponRate}%
                          </div>
                        )}
                        {p.asset.dividendYield !== undefined && (
                          <div className="text-emerald-600 dark:text-emerald-300">
                            {t.divLabel} {p.asset.dividendYield}%
                          </div>
                        )}
                        {p.monthlyPacBase > 0 && (
                          <div className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 font-medium">
                            <Repeat className="w-3 h-3" />
                            {fmt(p.monthlyPacBase)}
                            {t.perMonth}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => onEditAsset(p.asset.id)}
                            title={t.editAssetTitle}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onDeleteAsset(p.asset.id)}
                            title={t.deleteAssetTitle}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
