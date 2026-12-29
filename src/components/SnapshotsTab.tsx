import React, { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Download,
  Plus,
  Sparkles,
  Trash2,
  Calendar,
  Settings,
  RefreshCw,
} from 'lucide-react';
import { ASSET_TYPES } from '../lib/constants';
import { fetchTickerPrice } from '../lib/prices';
import {
  cleanPortfolioForExport,
  computeEntryNative,
  convertToBase,
  formatCurrency,
  sortSnapshots,
} from '../lib/calculations';
import { useI18n } from '../lib/i18n';
import type {
  AssetType,
  PortfolioData,
  Snapshot,
  SnapshotEntry,
} from '../types/portfolio';

interface SnapshotsTabProps {
  portfolio: PortfolioData;
  rates: Record<string, number>;
  onSaveSnapshot: (snapshot: Snapshot) => void;
  onDeleteSnapshot: (date: string) => void;
  onUpdatePortfolioMeta: (patch: {
    name?: string;
    currency?: string;
    targetAllocation?: Partial<Record<AssetType, number>>;
  }) => void;
  onExportJson: () => void;
}

interface EditableRow {
  assetId: number | string;
  included: boolean;
  mode: 'quotes' | 'total';
  qty: string;
  buyPrice: string;
  price: string;
  invested: string;
  total: string;
  income: string;
}

export const SnapshotsTab: React.FC<SnapshotsTabProps> = ({
  portfolio,
  rates,
  onSaveSnapshot,
  onDeleteSnapshot,
  onUpdatePortfolioMeta,
  onExportJson,
}) => {
  const { t, locale, aiPrompt } = useI18n();
  const sorted = useMemo(() => sortSnapshots(portfolio.snapshots), [portfolio.snapshots]);
  const latest = sorted[sorted.length - 1];
  const todayStr = new Date().toISOString().slice(0, 10);

  const buildRowsFromSnapshot = (snap?: Snapshot): EditableRow[] => {
    const entryMap = new Map<string, SnapshotEntry>();
    for (const e of snap?.assets ?? []) {
      entryMap.set(String(e.id), e);
    }
    return portfolio.assets.map((asset) => {
      const e = entryMap.get(String(asset.id));
      const isQuotes = e
        ? typeof e.qty === 'number' && typeof e.price === 'number'
        : asset.type !== 'cash' && asset.type !== 'bond' && asset.type !== 'insurance';
      return {
        assetId: asset.id,
        included: snap ? Boolean(e) : true,
        mode: asset.type === 'cash' ? 'total' : isQuotes ? 'quotes' : 'total',
        qty: e?.qty?.toString() ?? '',
        buyPrice: e?.buyPrice?.toString() ?? '',
        price: e?.price?.toString() ?? '',
        invested: e?.invested?.toString() ?? '',
        total: e?.total?.toString() ?? '',
        income: e?.income?.toString() ?? '',
      };
    });
  };

  const [snapDate, setSnapDate] = useState(todayStr);
  const [rows, setRows] = useState<EditableRow[]>(() => buildRowsFromSnapshot(latest));
  const [savedBanner, setSavedBanner] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [refreshingRows, setRefreshingRows] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);

  const baseCur = (portfolio.currency || 'EUR').toUpperCase();
  const fmt = (v: number) => formatCurrency(v, baseCur, false, locale);

  const handleRefreshRowPrices = async () => {
    const eligible = rows.filter((r) => {
      if (!r.included || r.mode !== 'quotes') return false;
      const a = portfolio.assets.find((x) => String(x.id) === String(r.assetId));
      return Boolean(a?.ticker?.trim()) && a?.type !== 'cash';
    });
    if (eligible.length === 0) {
      setRefreshMsg(t.pricesNoTickers);
      setTimeout(() => setRefreshMsg(null), 3500);
      return;
    }

    setRefreshingRows(true);
    setRefreshMsg(null);
    let okCount = 0;

    try {
      const updates = await Promise.all(
        eligible.map(async (r) => {
          const asset = portfolio.assets.find((x) => String(x.id) === String(r.assetId))!;
          const cur = (asset.currency || baseCur).toUpperCase();
          const quote = await fetchTickerPrice({
            ticker: asset.ticker!,
            type: asset.type,
            targetCurrency: cur,
            baseCurrency: baseCur,
            fxRates: rates,
          });
          return { assetId: r.assetId, quote };
        })
      );

      setRows((prev) =>
        prev.map((row) => {
          const match = updates.find((u) => String(u.assetId) === String(row.assetId));
          if (!match?.quote) return row;
          okCount += 1;
          const p = match.quote.price;
          const formatted =
            p >= 100 ? Number(p.toFixed(2)) : p >= 1 ? Number(p.toFixed(4)) : Number(p.toFixed(6));
          return { ...row, price: String(formatted) };
        })
      );

      const finalOk = updates.filter((u) => Boolean(u.quote)).length;
      setRefreshMsg(
        finalOk > 0
          ? t.pricesUpdatedBanner
              .replace('{ok}', String(finalOk))
              .replace('{total}', String(eligible.length))
          : t.pricesNoneFound
      );
      setTimeout(() => setRefreshMsg(null), 4000);
    } finally {
      setRefreshingRows(false);
    }
  };

  const updateRow = (assetId: number | string, patch: Partial<EditableRow>) => {
    setRows((prev) =>
      prev.map((r) => (String(r.assetId) === String(assetId) ? { ...r, ...patch } : r))
    );
  };

  const loadSnapshotIntoEditor = (snap: Snapshot) => {
    setSnapDate(snap.date);
    setRows(buildRowsFromSnapshot(snap));
  };

  const parseNum = (v: string): number => {
    const n = parseFloat(v.replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(snapDate)) return;

    const entries: SnapshotEntry[] = [];
    for (const row of rows) {
      if (!row.included) continue;
      const asset = portfolio.assets.find((a) => String(a.id) === String(row.assetId));
      const inc = asset?.type !== 'cash' && row.income.trim() ? parseNum(row.income) : 0;
      const incomeField = inc > 0 ? { income: inc } : {};

      if (row.mode === 'quotes') {
        const qty = parseNum(row.qty);
        const price = parseNum(row.price);
        const buyPrice = row.buyPrice.trim() ? parseNum(row.buyPrice) : price;
        entries.push({ id: row.assetId, qty, buyPrice, price, ...incomeField });
      } else {
        const total = parseNum(row.total);
        const invested = row.invested.trim() ? parseNum(row.invested) : undefined;
        entries.push({
          id: row.assetId,
          total,
          ...(invested !== undefined && invested !== total ? { invested } : {}),
          ...incomeField,
        });
      }
    }

    onSaveSnapshot({ date: snapDate, assets: entries });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 3000);
  };

  const targetSum = ASSET_TYPES.reduce(
    (s, typeKey) => s + (portfolio.targetAllocation?.[typeKey] ?? 0),
    0
  );

  const updateTarget = (type: AssetType, val: number) => {
    onUpdatePortfolioMeta({
      targetAllocation: {
        ...(portfolio.targetAllocation ?? {}),
        [type]: Number.isFinite(val) ? val : 0,
      },
    });
  };

  const copyPrompt = async () => {
    await navigator.clipboard.writeText(aiPrompt);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2500);
  };

  const exportPreview = useMemo(
    () => JSON.stringify(cleanPortfolioForExport(portfolio), null, 2),
    [portfolio]
  );

  const cardClass =
    'rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-5 shadow-xs dark:shadow-none';
  const inputSm =
    'px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-emerald-500';

  return (
    <div className="space-y-6">
      {/* Snapshot Recorder */}
      <form onSubmit={handleSave} className={`${cardClass} space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Camera className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              {t.snapRecorderTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.snapRecorderDesc}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={refreshingRows}
              onClick={() => void handleRefreshRowPrices()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-50 border border-sky-500/30 text-sky-700 dark:text-sky-300 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingRows ? 'animate-spin' : ''}`} />
              {refreshingRows ? t.refreshingPrices : t.btnRefreshPrices}
            </button>
            <input
              type="date"
              required
              value={snapDate}
              onChange={(e) => setSnapDate(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t.btnSaveSnapshot}
            </button>
          </div>
        </div>

        {refreshMsg && (
          <div className="px-4 py-2 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-800 dark:text-sky-200 text-xs">
            {refreshMsg}
          </div>
        )}

        {savedBanner && (
          <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs">
            <span className="flex items-center gap-2">
              <Check className="w-4 h-4" />
              {t.snapSavedMsg.replace('{date}', snapDate)}
            </span>
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {t.btnExport}
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 uppercase">
                <th className="py-2.5 px-2 w-8">{t.colActive}</th>
                <th className="py-2.5 px-2">{t.colAsset}</th>
                <th className="py-2.5 px-2">{t.colMode}</th>
                <th className="py-2.5 px-2">{t.colValuesNative}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
              {rows.map((row) => {
                const asset = portfolio.assets.find(
                  (a) => String(a.id) === String(row.assetId)
                );
                if (!asset) return null;
                const cur = (asset.currency || baseCur).toUpperCase();
                return (
                  <tr key={String(row.assetId)} className={!row.included ? 'opacity-45' : ''}>
                    <td className="py-2.5 px-2">
                      <input
                        type="checkbox"
                        checked={row.included}
                        onChange={(e) => updateRow(row.assetId, { included: e.target.checked })}
                        className="accent-emerald-500"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="font-medium text-slate-900 dark:text-white">{asset.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {t.assetTypes[asset.type]} · {asset.broker} · {cur}
                      </div>
                    </td>
                    <td className="py-2.5 px-2">
                      {asset.type === 'cash' ? (
                        <span className="text-slate-400 dark:text-slate-500">{t.modeBalance}</span>
                      ) : (
                        <select
                          disabled={!row.included}
                          value={row.mode}
                          onChange={(e) =>
                            updateRow(row.assetId, {
                              mode: e.target.value as 'quotes' | 'total',
                            })
                          }
                          className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-800 dark:text-slate-200"
                        >
                          <option value="quotes">{t.modeQuotesShort}</option>
                          <option value="total">{t.modeTotal}</option>
                        </select>
                      )}
                    </td>
                    <td className="py-2.5 px-2">
                      {row.mode === 'quotes' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                            {t.lblQtyShort}
                            <input
                              disabled={!row.included}
                              type="number"
                              step="any"
                              value={row.qty}
                              onChange={(e) => updateRow(row.assetId, { qty: e.target.value })}
                              className={`w-24 ${inputSm}`}
                            />
                          </label>
                          <label className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                            {t.lblBuyShort}
                            <input
                              disabled={!row.included}
                              type="number"
                              step="any"
                              value={row.buyPrice}
                              onChange={(e) => updateRow(row.assetId, { buyPrice: e.target.value })}
                              className={`w-24 ${inputSm}`}
                            />
                          </label>
                          <label className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                            {t.lblCurrentShort}
                            <input
                              disabled={!row.included}
                              type="number"
                              step="any"
                              value={row.price}
                              onChange={(e) => updateRow(row.assetId, { price: e.target.value })}
                              className={`w-24 ${inputSm}`}
                            />
                          </label>
                          <label className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                            {t.lblIncomeShort}
                            <input
                              disabled={!row.included}
                              type="number"
                              step="any"
                              min="0"
                              placeholder="0"
                              value={row.income}
                              onChange={(e) => updateRow(row.assetId, { income: e.target.value })}
                              className={`w-20 ${inputSm}`}
                            />
                          </label>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                            {t.lblTotalShort}
                            <input
                              disabled={!row.included}
                              type="number"
                              step="any"
                              value={row.total}
                              onChange={(e) => updateRow(row.assetId, { total: e.target.value })}
                              className={`w-28 ${inputSm}`}
                            />
                          </label>
                          {asset.type !== 'cash' && (
                            <>
                              <label className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                                {t.lblInvestedShort}
                                <input
                                  disabled={!row.included}
                                  type="number"
                                  step="any"
                                  value={row.invested}
                                  onChange={(e) =>
                                    updateRow(row.assetId, { invested: e.target.value })
                                  }
                                  className={`w-28 ${inputSm}`}
                                />
                              </label>
                              <label className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                                {t.lblIncomeShort}
                                <input
                                  disabled={!row.included}
                                  type="number"
                                  step="any"
                                  min="0"
                                  placeholder="0"
                                  value={row.income}
                                  onChange={(e) =>
                                    updateRow(row.assetId, { income: e.target.value })
                                  }
                                  className={`w-20 ${inputSm}`}
                                />
                              </label>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </form>

      {/* Existing snapshots list & Portfolio Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Snapshots History */}
        <div className={`${cardClass} space-y-3`}>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            {t.snapHistoryTitle} ({sorted.length})
          </h3>
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {[...sorted].reverse().map((snap) => {
              const total = snap.assets.reduce((sum, e) => {
                const a = portfolio.assets.find((x) => String(x.id) === String(e.id));
                if (!a) return sum;
                const cur = (a.currency || baseCur).toUpperCase();
                return sum + convertToBase(computeEntryNative(e).total, cur, baseCur, rates);
              }, 0);
              return (
                <div
                  key={snap.date}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-xs"
                >
                  <div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white">
                      {snap.date}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {snap.assets.length} {t.positionsCount} ·{' '}
                      <span className="text-slate-800 dark:text-slate-200 tabular-nums">
                        {fmt(total)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => loadSnapshotIntoEditor(snap)}
                      className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 cursor-pointer"
                    >
                      {t.btnEdit}
                    </button>
                    {sorted.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteSnapshot(snap.date)}
                        title={t.deleteSnapTitle}
                        className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Settings & Target Allocation */}
        <div className={`${cardClass} space-y-4`}>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Settings className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            {t.settingsTitle}
          </h3>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                {t.fieldPortfolioName}
              </label>
              <input
                value={portfolio.name}
                onChange={(e) => onUpdatePortfolioMeta({ name: e.target.value })}
                className="w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                {t.fieldBaseCurrency}
              </label>
              <input
                value={portfolio.currency}
                maxLength={5}
                onChange={(e) =>
                  onUpdatePortfolioMeta({ currency: e.target.value.toUpperCase() })
                }
                className="w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-xs text-slate-900 dark:text-white uppercase focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="text-slate-500 dark:text-slate-400">{t.targetAllocationPct}</span>
              <span
                className={`font-semibold tabular-nums ${
                  Math.abs(targetSum - 100) < 0.1
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : targetSum === 0
                    ? 'text-slate-400 dark:text-slate-500'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {t.totalLabel}: {targetSum}%
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {ASSET_TYPES.map((typeKey) => (
                <div key={typeKey} className="space-y-1">
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {t.assetTypesShort[typeKey]}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={portfolio.targetAllocation?.[typeKey] ?? 0}
                    onChange={(e) => updateTarget(typeKey, parseFloat(e.target.value))}
                    className={`w-full text-xs ${inputSm}`}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={copyPrompt}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 border border-violet-500/30 text-violet-700 dark:text-violet-200 text-xs font-medium cursor-pointer"
            >
              {copiedPrompt ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {copiedPrompt ? t.btnPromptCopied : t.btnCopyPrompt}
            </button>
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {t.btnDownloadUpdatedJson}
            </button>
          </div>
        </div>
      </div>

      {/* Minimal JSON Preview */}
      <details className="rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-4 shadow-xs dark:shadow-none">
        <summary className="text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
          {t.jsonPreviewSummary}
        </summary>
        <pre className="mt-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] text-emerald-700 dark:text-emerald-300/90 overflow-x-auto max-h-96 font-mono">
          {exportPreview}
        </pre>
      </details>
    </div>
  );
};
