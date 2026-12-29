import React, { useMemo, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { ASSET_TYPES } from '../lib/constants';
import { formatCurrency } from '../lib/calculations';
import { useI18n } from '../lib/i18n';
import { fetchTickerPrice } from '../lib/prices';
import type { AssetDef, AssetType, SnapshotEntry } from '../types/portfolio';

interface AssetModalProps {
  baseCurrency: string;
  fxRates: Record<string, number>;
  initialAsset?: AssetDef;
  initialEntry?: SnapshotEntry;
  existingBrokers: string[];
  onClose: () => void;
  onSave: (
    asset: Omit<AssetDef, 'id'> & { id?: number | string },
    entry: Omit<SnapshotEntry, 'id'>
  ) => void;
}

type EntryMode = 'quotes' | 'fromValue' | 'total';

function roundPrice(n: number): string {
  if (n >= 100) return Number(n.toFixed(2)).toString();
  if (n >= 1) return Number(n.toFixed(4)).toString();
  return Number(n.toFixed(6)).toString();
}

function roundQty(n: number, type: AssetType): number {
  const decimals = type === 'crypto' ? 8 : 6;
  return Number(n.toFixed(decimals));
}

export const AssetModal: React.FC<AssetModalProps> = ({
  baseCurrency,
  fxRates,
  initialAsset,
  initialEntry,
  existingBrokers,
  onClose,
  onSave,
}) => {
  const { t, locale } = useI18n();
  const [name, setName] = useState(initialAsset?.name ?? '');
  const [type, setType] = useState<AssetType>(initialAsset?.type ?? 'etf');
  const [broker, setBroker] = useState(initialAsset?.broker ?? '');
  const [currency, setCurrency] = useState(initialAsset?.currency ?? baseCurrency);
  const [ticker, setTicker] = useState(initialAsset?.ticker ?? '');
  const [isin, setIsin] = useState(initialAsset?.isin ?? '');
  const [region, setRegion] = useState(initialAsset?.region ?? '');
  const [sector, setSector] = useState(initialAsset?.sector ?? '');
  const [ter, setTer] = useState(initialAsset?.ter?.toString() ?? '');
  const [apy, setApy] = useState(initialAsset?.apy?.toString() ?? '');
  const [dividendYield, setDividendYield] = useState(initialAsset?.dividendYield?.toString() ?? '');
  const [couponRate, setCouponRate] = useState(initialAsset?.couponRate?.toString() ?? '');
  const [maturityDate, setMaturityDate] = useState(initialAsset?.maturityDate ?? '');
  const [expectedReturn, setExpectedReturn] = useState(
    initialAsset?.expectedReturn?.toString() ?? ''
  );

  const defaultMode: EntryMode = initialEntry
    ? typeof initialEntry.qty === 'number'
      ? 'quotes'
      : 'total'
    : type === 'cash' || type === 'bond' || type === 'insurance'
    ? 'total'
    : 'quotes';

  const [entryMode, setEntryMode] = useState<EntryMode>(defaultMode);
  const [qty, setQty] = useState(initialEntry?.qty?.toString() ?? '');
  const [buyPrice, setBuyPrice] = useState(initialEntry?.buyPrice?.toString() ?? '');
  const [price, setPrice] = useState(initialEntry?.price?.toString() ?? '');
  const [invested, setInvested] = useState(initialEntry?.invested?.toString() ?? '');
  const [income, setIncome] = useState(initialEntry?.income?.toString() ?? '');
  const [total, setTotal] = useState(() => {
    if (initialEntry?.total !== undefined) return initialEntry.total.toString();
    if (typeof initialEntry?.qty === 'number' && typeof initialEntry?.price === 'number') {
      return Number((initialEntry.qty * initialEntry.price).toFixed(2)).toString();
    }
    return '';
  });

  const [fetchingPrice, setFetchingPrice] = useState(false);
  const [priceFeedback, setPriceFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const parseOptNum = (v: string): number | undefined => {
    const n = parseFloat(v.replace(',', '.'));
    return Number.isFinite(n) ? n : undefined;
  };

  const handleTypeChange = (nextType: AssetType) => {
    setType(nextType);
    if (!initialEntry) {
      setEntryMode(
        nextType === 'cash' || nextType === 'bond' || nextType === 'insurance'
          ? 'total'
          : 'quotes'
      );
    }
  };

  const activeCur = (currency.trim() || baseCurrency).toUpperCase();

  const handleFetchPrice = async () => {
    if (!ticker.trim() || type === 'cash') return;
    setFetchingPrice(true);
    setPriceFeedback(null);
    try {
      const res = await fetchTickerPrice({
        ticker: ticker.trim(),
        type,
        targetCurrency: activeCur,
        baseCurrency,
        fxRates,
      });
      if (res) {
        setPrice(roundPrice(res.price));
        setPriceFeedback({
          ok: true,
          message: t.priceFetchedMsg
            .replace('{price}', formatCurrency(res.price, res.currency, false, locale))
            .replace('{symbol}', res.symbolUsed)
            .replace('{source}', res.source),
        });
      } else {
        setPriceFeedback({
          ok: false,
          message: t.priceNotFoundMsg.replace('{ticker}', ticker.trim().toUpperCase()),
        });
      }
    } finally {
      setFetchingPrice(false);
    }
  };

  const computedFromValue = useMemo(() => {
    const curVal = parseOptNum(total);
    const curP = parseOptNum(price);
    const buyP = parseOptNum(buyPrice) ?? curP;
    if (!curVal || curVal <= 0 || !curP || curP <= 0) return null;
    const calcQty = roundQty(curVal / curP, type);
    const calcInvested = buyP ? calcQty * buyP : curVal;
    return { calcQty, calcInvested };
  }, [total, price, buyPrice, type]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !broker.trim()) return;

    const assetPayload: Omit<AssetDef, 'id'> & { id?: number | string } = {
      ...(initialAsset ? { id: initialAsset.id } : {}),
      name: name.trim(),
      type,
      broker: broker.trim(),
      ...(activeCur !== baseCurrency.toUpperCase() ? { currency: activeCur } : {}),
      ...(ticker.trim() ? { ticker: ticker.trim() } : {}),
      ...(isin.trim() ? { isin: isin.trim() } : {}),
      ...(region.trim() ? { region: region.trim() } : {}),
      ...(sector.trim() ? { sector: sector.trim() } : {}),
      ...(parseOptNum(ter) !== undefined ? { ter: parseOptNum(ter) } : {}),
      ...(parseOptNum(apy) !== undefined ? { apy: parseOptNum(apy) } : {}),
      ...(parseOptNum(dividendYield) !== undefined
        ? { dividendYield: parseOptNum(dividendYield) }
        : {}),
      ...(parseOptNum(couponRate) !== undefined ? { couponRate: parseOptNum(couponRate) } : {}),
      ...(maturityDate.trim() ? { maturityDate: maturityDate.trim() } : {}),
      ...(parseOptNum(expectedReturn) !== undefined
        ? { expectedReturn: parseOptNum(expectedReturn) }
        : {}),
    };

    let entryPayload: Omit<SnapshotEntry, 'id'>;
    const parsedIncome = type !== 'cash' ? parseOptNum(income) : undefined;
    const incomeField =
      parsedIncome !== undefined && parsedIncome > 0 ? { income: parsedIncome } : {};

    if (entryMode === 'quotes' && type !== 'cash') {
      entryPayload = {
        qty: parseOptNum(qty) ?? 0,
        buyPrice: parseOptNum(buyPrice) ?? parseOptNum(price) ?? 0,
        price: parseOptNum(price) ?? 0,
        ...incomeField,
      };
    } else if (entryMode === 'fromValue' && type !== 'cash') {
      const curVal = parseOptNum(total) ?? 0;
      const curP = parseOptNum(price) ?? parseOptNum(buyPrice) ?? 0;
      const buyP = parseOptNum(buyPrice) ?? curP;
      const calcQty = curP > 0 ? roundQty(curVal / curP, type) : 0;
      entryPayload = {
        qty: calcQty,
        buyPrice: buyP,
        price: curP,
        ...incomeField,
      };
    } else {
      entryPayload = {
        total: parseOptNum(total) ?? 0,
        ...(type !== 'cash' && parseOptNum(invested) !== undefined
          ? { invested: parseOptNum(invested) }
          : {}),
        ...incomeField,
      };
    }

    onSave(assetPayload, entryPayload);
  };

  const inputBase =
    'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500';
  const inputSm =
    'w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-emerald-500';
  const inputXs =
    'w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-xs text-slate-900 dark:text-white';

  const canFetch = Boolean(ticker.trim()) && type !== 'cash';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 dark:bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {initialAsset ? t.modalEditAsset : t.modalNewAsset}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {t.fieldAssetName}
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Vanguard FTSE All-World (VWCE)"
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {t.fieldCategory}
              </label>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as AssetType)}
                className={inputBase}
              >
                {ASSET_TYPES.map((typeKey) => (
                  <option key={typeKey} value={typeKey}>
                    {t.assetTypes[typeKey]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {t.fieldBroker}
              </label>
              <input
                required
                list="broker-suggestions"
                value={broker}
                onChange={(e) => setBroker(e.target.value)}
                placeholder="Directa, Fineco, Kraken..."
                className={inputBase}
              />
              <datalist id="broker-suggestions">
                {existingBrokers.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {t.fieldCurrency}
              </label>
              <input
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                maxLength={5}
                placeholder={baseCurrency}
                className={`${inputBase} uppercase`}
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {t.fieldTicker}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  value={ticker}
                  onChange={(e) => {
                    setTicker(e.target.value);
                    if (priceFeedback) setPriceFeedback(null);
                  }}
                  placeholder="VWCE, AAPL, BTC"
                  className={inputBase}
                />
                {type !== 'cash' && (
                  <button
                    type="button"
                    disabled={!canFetch || fetchingPrice}
                    onClick={() => void handleFetchPrice()}
                    title={t.btnFetchPrice}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-40 border border-sky-500/30 text-sky-700 dark:text-sky-300 text-xs font-medium cursor-pointer disabled:cursor-not-allowed"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${fetchingPrice ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">
                      {fetchingPrice ? t.fetchingPrice : t.btnFetchPrice}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {priceFeedback && (
            <div
              className={`px-3 py-2 rounded-xl text-xs border ${
                priceFeedback.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
              }`}
            >
              {priceFeedback.message}
            </div>
          )}

          {/* Position in current snapshot */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {t.fieldCurrentSnapshotValue} ({activeCur})
              </span>
              {type !== 'cash' && (
                <div className="inline-flex rounded-lg bg-slate-200/70 dark:bg-slate-900 p-0.5 border border-slate-300 dark:border-slate-800 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setEntryMode('quotes')}
                    className={`px-2 py-1 rounded-md cursor-pointer ${
                      entryMode === 'quotes'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {t.modeQuotes}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntryMode('fromValue')}
                    className={`px-2 py-1 rounded-md cursor-pointer ${
                      entryMode === 'fromValue'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {t.modeFromValue}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntryMode('total')}
                    className={`px-2 py-1 rounded-md cursor-pointer ${
                      entryMode === 'total'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {t.modeTotal}
                  </button>
                </div>
              )}
            </div>

            {entryMode === 'quotes' && type !== 'cash' && (
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    {t.fieldQty}
                  </label>
                  <input
                    required
                    type="number"
                    step="any"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    className={inputSm}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    {t.fieldBuyPrice}
                  </label>
                  <input
                    required
                    type="number"
                    step="any"
                    value={buyPrice}
                    onChange={(e) => setBuyPrice(e.target.value)}
                    className={inputSm}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    {t.fieldCurrentPrice}
                  </label>
                  <input
                    required
                    type="number"
                    step="any"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className={inputSm}
                  />
                </div>
              </div>
            )}

            {entryMode === 'fromValue' && type !== 'cash' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      {t.fieldCurrentValue}
                    </label>
                    <input
                      required
                      type="number"
                      step="any"
                      value={total}
                      onChange={(e) => setTotal(e.target.value)}
                      className={inputSm}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      {t.fieldBuyPrice}
                    </label>
                    <input
                      required
                      type="number"
                      step="any"
                      value={buyPrice}
                      onChange={(e) => setBuyPrice(e.target.value)}
                      className={inputSm}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      {t.fieldCurrentPrice}
                    </label>
                    <input
                      required
                      type="number"
                      step="any"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className={inputSm}
                    />
                  </div>
                </div>
                {computedFromValue ? (
                  <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs flex flex-wrap items-center justify-between gap-2 tabular-nums">
                    <span className="text-slate-700 dark:text-slate-200">
                      {t.calculatedQtyPreview}:{' '}
                      <strong className="text-emerald-700 dark:text-emerald-400 font-mono">
                        {computedFromValue.calcQty}
                      </strong>
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {t.calculatedInvestedPreview}:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {formatCurrency(computedFromValue.calcInvested, activeCur, false, locale)}
                      </strong>
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t.fromValueHint}
                  </p>
                )}
              </div>
            )}

            {(entryMode === 'total' || type === 'cash') && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    {t.fieldCurrentValue}
                  </label>
                  <input
                    required
                    type="number"
                    step="any"
                    value={total}
                    onChange={(e) => setTotal(e.target.value)}
                    className={inputSm}
                  />
                </div>
                {type !== 'cash' && (
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      {t.fieldInvestedOpt}
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={invested}
                      onChange={(e) => setInvested(e.target.value)}
                      className={inputSm}
                    />
                  </div>
                )}
              </div>
            )}

            {type !== 'cash' && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      {t.fieldIncomeReceived}
                    </label>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      {t.incomeReceivedHint}
                    </p>
                  </div>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={income}
                    onChange={(e) => setIncome(e.target.value)}
                    placeholder="0"
                    className="w-full sm:w-32 shrink-0 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Optional metadata */}
          <details className="rounded-xl bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800/80 p-3.5">
            <summary className="text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              {t.optionalDetails}
            </summary>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-3">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  ISIN
                </label>
                <input
                  value={isin}
                  onChange={(e) => setIsin(e.target.value)}
                  className={inputXs}
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  {t.fieldRegion}
                </label>
                <input
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="Global, USA, Europe"
                  className={inputXs}
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  {t.fieldSector}
                </label>
                <input
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                  placeholder="Technology..."
                  className={inputXs}
                />
              </div>
              {(type === 'etf' || type === 'fund' || type === 'insurance') && (
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    TER (%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={ter}
                    onChange={(e) => setTer(e.target.value)}
                    className={inputXs}
                  />
                </div>
              )}
              {(type === 'cash' || type === 'crypto' || type === 'insurance') && (
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    {t.fieldApy}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={apy}
                    onChange={(e) => setApy(e.target.value)}
                    className={inputXs}
                  />
                </div>
              )}
              {(type === 'stock' || type === 'etf' || type === 'fund') && (
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    {t.fieldDividend}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={dividendYield}
                    onChange={(e) => setDividendYield(e.target.value)}
                    className={inputXs}
                  />
                </div>
              )}
              {type === 'bond' && (
                <>
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      {t.fieldCoupon}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={couponRate}
                      onChange={(e) => setCouponRate(e.target.value)}
                      className={inputXs}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      {t.fieldMaturity}
                    </label>
                    <input
                      type="date"
                      value={maturityDate}
                      onChange={(e) => setMaturityDate(e.target.value)}
                      className={inputXs}
                    />
                  </div>
                </>
              )}
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  {t.fieldCustomReturn}
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={expectedReturn}
                  onChange={(e) => setExpectedReturn(e.target.value)}
                  placeholder={t.placeholderDefaultCategory}
                  className={inputXs}
                />
              </div>
            </div>
          </details>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-medium cursor-pointer"
            >
              {t.btnCancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              {t.btnSaveAsset}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
