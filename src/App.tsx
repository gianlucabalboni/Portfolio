import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Upload,
  ShieldCheck,
  RefreshCw,
  LayoutDashboard,
  Briefcase,
  TrendingUp,
  Camera,
  LogOut,
  AlertTriangle,
  ClipboardPaste,
  Pencil,
  Check,
  Save,
  Copy,
} from 'lucide-react';
import { LandingView } from './components/LandingView';
import { OverviewTab } from './components/OverviewTab';
import { AssetsTab } from './components/AssetsTab';
import { ProjectionsTab } from './components/ProjectionsTab';
import { SnapshotsTab } from './components/SnapshotsTab';
import { AssetModal } from './components/AssetModal';
import { PasteJsonModal } from './components/PasteJsonModal';
import { fetchExchangeRates } from './lib/fx';
import { fetchTickerPrice } from './lib/prices';
import {
  downloadJsonFallback,
  isFileSystemAccessSupported,
  openJsonWithPicker,
  saveAsWithPicker,
  writeToFileHandle,
  type FileSystemFileHandleLike,
} from './lib/fileAccess';
import { LanguageSwitcher, useI18n } from './lib/i18n';
import { ThemeSwitcher } from './lib/theme';
import {
  buildPlainTextSummary,
  cleanPortfolioForExport,
  computeCurrentPositions,
  computeHistory,
  computeRebalancing,
  groupByBroker,
  groupByRegion,
  groupByType,
  sortSnapshots,
  validatePortfolioJson,
} from './lib/calculations';
import type {
  AssetDef,
  AssetType,
  FxState,
  PortfolioData,
  ProjectionsConfig,
  RecurringPlan,
  Snapshot,
  SnapshotEntry,
} from './types/portfolio';

type TabKey = 'overview' | 'assets' | 'projections' | 'snapshots';

export default function App() {
  const { t, locale } = useI18n();
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [fx, setFx] = useState<FxState>({
    status: 'single-currency',
    base: 'EUR',
    rates: { EUR: 1 },
    extraCurrencies: [],
  });
  const [showFxEditor, setShowFxEditor] = useState(false);

  const [assetModalState, setAssetModalState] = useState<
    | { open: false }
    | { open: true; editingId?: number | string }
  >({ open: false });
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [fileHandle, setFileHandle] = useState<FileSystemFileHandleLike | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [refreshingPrices, setRefreshingPrices] = useState(false);
  const [priceStatusBanner, setPriceStatusBanner] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch exchange rates ONLY when multi-currency assets exist
  const fxKey = useMemo(() => {
    if (!portfolio) return '';
    const base = (portfolio.currency || 'EUR').toUpperCase();
    const extras = Array.from(
      new Set(
        portfolio.assets
          .map((a) => (a.currency || base).toUpperCase())
          .filter((c) => c !== base)
      )
    ).sort();
    return `${base}|${extras.join(',')}`;
  }, [portfolio]);

  useEffect(() => {
    if (!portfolio) return;
    let cancelled = false;
    const base = (portfolio.currency || 'EUR').toUpperCase();
    const hasExtras = fxKey.split('|')[1]?.length > 0;

    if (!hasExtras) {
      setFx({
        status: 'single-currency',
        base,
        rates: { [base]: 1 },
        extraCurrencies: [],
      });
      return;
    }

    setFx((prev) => ({ ...prev, status: 'loading', base }));
    fetchExchangeRates(portfolio).then((res) => {
      if (!cancelled) setFx(res);
    });

    return () => {
      cancelled = true;
    };
  }, [fxKey]);

  const handleJsonText = (
    text: string,
    handle: FileSystemFileHandleLike | null = null
  ): string | null => {
    try {
      const parsed = JSON.parse(text);
      const res = validatePortfolioJson(parsed);
      if (!res.ok) {
        return res.error;
      }
      setPortfolio(res.data);
      setFileHandle(handle);
      setHasUnsavedChanges(false);
      setActiveTab('overview');
      setLoadError(null);
      return null;
    } catch {
      return t.errInvalidJson;
    }
  };

  const handleFile = async (file: File, handle: FileSystemFileHandleLike | null = null) => {
    setLoadError(null);
    try {
      const text = await file.text();
      const err = handleJsonText(text, handle);
      if (err) setLoadError(err);
    } catch {
      setLoadError(t.errInvalidJson);
    }
  };

  const handleOpenFileClick = async () => {
    if (isFileSystemAccessSupported()) {
      try {
        const picked = await openJsonWithPicker();
        if (picked) {
          await handleFile(picked.file, picked.handle);
        }
        return;
      } catch {
        // Fallback to hidden input
      }
    }
    fileInputRef.current?.click();
  };

  const handleLoadDemo = async () => {
    setLoadError(null);
    try {
      const res = await fetch('./portfolio.template.json');
      if (!res.ok) throw new Error('Template not found');
      const parsed = await res.json();
      const validated = validatePortfolioJson(parsed);
      if (!validated.ok) {
        setLoadError(validated.error);
        return;
      }
      setPortfolio(validated.data);
      setFileHandle(null);
      setHasUnsavedChanges(false);
      setActiveTab('overview');
    } catch {
      setLoadError(t.errDemoLoad);
    }
  };

  const handleCreateEmpty = () => {
    setLoadError(null);
    const today = new Date().toISOString().slice(0, 10);
    setPortfolio({
      name: t.defaultPortfolioName,
      currency: 'EUR',
      assets: [],
      snapshots: [{ date: today, assets: [] }],
      recurring: [],
      targetAllocation: { cash: 15, etf: 60, stock: 10, bond: 10, crypto: 5 },
      projections: { horizonYears: 15, inflationRate: 2.0 },
    });
    setFileHandle(null);
    setHasUnsavedChanges(true);
    setActiveTab('assets');
    setAssetModalState({ open: true });
  };

  const getSuggestedFilename = (clean: PortfolioData) => {
    const slug = (clean.name || 'portfolio')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return `${slug || 'portfolio'}.json`;
  };

  const triggerSavedFeedback = () => {
    setHasUnsavedChanges(false);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 2000);
  };

  const handleSave = async (forceSaveAs = false) => {
    if (!portfolio) return;
    const clean = cleanPortfolioForExport(portfolio);
    const content = JSON.stringify(clean, null, 2);
    const suggestedName = fileHandle?.name || getSuggestedFilename(clean);

    // 1. Overwrite existing file in-place if handle is linked
    if (fileHandle && !forceSaveAs) {
      try {
        const ok = await writeToFileHandle(fileHandle, content);
        if (ok) {
          triggerSavedFeedback();
          return;
        }
      } catch {
        // Permission denied or handle stale -> fall through to Save As
      }
    }

    // 2. Use File System Access Save Picker (remembers handle for future in-place overwrites!)
    if (isFileSystemAccessSupported()) {
      try {
        const newHandle = await saveAsWithPicker(suggestedName, content);
        if (newHandle) {
          setFileHandle(newHandle);
          triggerSavedFeedback();
        }
        return;
      } catch {
        // Fall through to standard download
      }
    }

    // 3. Fallback for Firefox / Safari
    downloadJsonFallback(suggestedName, content);
    triggerSavedFeedback();
  };

  // Keyboard shortcut Ctrl+S / Cmd+S to save in-place
  useEffect(() => {
    if (!portfolio) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const updatePortfolio = (updater: (prev: PortfolioData) => PortfolioData) => {
    setPortfolio((prev) => (prev ? updater(prev) : prev));
    setHasUnsavedChanges(true);
  };

  const handleSaveAsset = (
    assetData: Omit<AssetDef, 'id'> & { id?: number | string },
    entryData: Omit<SnapshotEntry, 'id'>
  ) => {
    updatePortfolio((prev) => {
      const numericIds = prev.assets
        .map((a) => (typeof a.id === 'number' ? a.id : parseInt(String(a.id), 10)))
        .filter((n) => Number.isFinite(n));
      const nextId = assetData.id ?? (numericIds.length ? Math.max(...numericIds) + 1 : 1);
      const fullAsset: AssetDef = { ...assetData, id: nextId };

      const exists = prev.assets.some((a) => String(a.id) === String(nextId));
      const nextAssets = exists
        ? prev.assets.map((a) => (String(a.id) === String(nextId) ? fullAsset : a))
        : [...prev.assets, fullAsset];

      const sortedSnaps = sortSnapshots(prev.snapshots);
      const today = new Date().toISOString().slice(0, 10);
      if (sortedSnaps.length === 0) {
        sortedSnaps.push({ date: today, assets: [{ ...entryData, id: nextId }] });
      } else {
        const last = { ...sortedSnaps[sortedSnaps.length - 1] };
        const hasEntry = last.assets.some((e) => String(e.id) === String(nextId));
        last.assets = hasEntry
          ? last.assets.map((e) =>
              String(e.id) === String(nextId) ? { ...entryData, id: nextId } : e
            )
          : [...last.assets, { ...entryData, id: nextId }];
        sortedSnaps[sortedSnaps.length - 1] = last;
      }

      return { ...prev, assets: nextAssets, snapshots: sortedSnaps };
    });
    setAssetModalState({ open: false });
  };

  const handleDeleteAsset = (assetId: number | string) => {
    if (!confirm(t.confirmDeleteAsset)) return;
    updatePortfolio((prev) => ({
      ...prev,
      assets: prev.assets.filter((a) => String(a.id) !== String(assetId)),
      snapshots: prev.snapshots.map((s) => ({
        ...s,
        assets: s.assets.filter((e) => String(e.id) !== String(assetId)),
      })),
      recurring: prev.recurring?.filter((r) => String(r.assetId) !== String(assetId)),
    }));
  };

  const handleSaveSnapshot = (snap: Snapshot) => {
    updatePortfolio((prev) => {
      const exists = prev.snapshots.some((s) => s.date === snap.date);
      const nextSnaps = exists
        ? prev.snapshots.map((s) => (s.date === snap.date ? snap : s))
        : [...prev.snapshots, snap];
      return { ...prev, snapshots: sortSnapshots(nextSnaps) };
    });
  };

  const handleDeleteSnapshot = (date: string) => {
    if (!confirm(t.confirmDeleteSnap.replace('{date}', date))) return;
    updatePortfolio((prev) => ({
      ...prev,
      snapshots: prev.snapshots.filter((s) => s.date !== date),
    }));
  };

  const handleRefreshAllPrices = async () => {
    if (!portfolio) return;
    const sorted = sortSnapshots(portfolio.snapshots);
    const latest = sorted[sorted.length - 1];
    if (!latest) return;

    const base = (portfolio.currency || 'EUR').toUpperCase();
    const assetMap = new Map<string, AssetDef>();
    for (const a of portfolio.assets) assetMap.set(String(a.id), a);

    const eligible = latest.assets.filter((entry) => {
      if (typeof entry.qty !== 'number') return false;
      const a = assetMap.get(String(entry.id));
      return Boolean(a?.ticker?.trim()) && a?.type !== 'cash';
    });

    if (eligible.length === 0) {
      setPriceStatusBanner(t.pricesNoTickers);
      setTimeout(() => setPriceStatusBanner(null), 4000);
      return;
    }

    setRefreshingPrices(true);
    setPriceStatusBanner(null);

    try {
      const results = await Promise.all(
        eligible.map(async (entry) => {
          const asset = assetMap.get(String(entry.id))!;
          const cur = (asset.currency || base).toUpperCase();
          const quote = await fetchTickerPrice({
            ticker: asset.ticker!,
            type: asset.type,
            targetCurrency: cur,
            baseCurrency: base,
            fxRates: fx.rates,
          });
          return { id: entry.id, quote };
        })
      );

      const priceById = new Map<string, number>();
      for (const r of results) {
        if (r.quote) {
          const p = r.quote.price;
          const rounded =
            p >= 100 ? Number(p.toFixed(2)) : p >= 1 ? Number(p.toFixed(4)) : Number(p.toFixed(6));
          priceById.set(String(r.id), rounded);
        }
      }

      if (priceById.size > 0) {
        updatePortfolio((prev) => {
          const s = sortSnapshots(prev.snapshots);
          const last = { ...s[s.length - 1] };
          last.assets = last.assets.map((entry) => {
            const newPrice = priceById.get(String(entry.id));
            if (newPrice === undefined) return entry;
            return { ...entry, price: newPrice };
          });
          s[s.length - 1] = last;
          return { ...prev, snapshots: s };
        });
        setPriceStatusBanner(
          t.pricesUpdatedBanner
            .replace('{ok}', String(priceById.size))
            .replace('{total}', String(eligible.length))
        );
      } else {
        setPriceStatusBanner(t.pricesNoneFound);
      }
      setTimeout(() => setPriceStatusBanner(null), 4500);
    } finally {
      setRefreshingPrices(false);
    }
  };

  const computed = useMemo(() => {
    if (!portfolio) return null;
    const summary = computeCurrentPositions(portfolio, fx.rates);
    const byType = groupByType(summary.positions, summary.totalBase);
    const byBroker = groupByBroker(summary.positions, summary.totalBase);
    const byRegion = groupByRegion(summary.positions, summary.totalBase);
    const history = computeHistory(portfolio, fx.rates);
    const rebalancing = computeRebalancing(
      summary.positions,
      summary.totalBase,
      portfolio.targetAllocation
    );
    const hasTargetAllocation = Object.values(portfolio.targetAllocation ?? {}).some(
      (v) => typeof v === 'number' && v > 0
    );
    return {
      ...summary,
      byType,
      byBroker,
      byRegion,
      history,
      rebalancing,
      hasTargetAllocation,
    };
  }, [portfolio, fx.rates]);

  if (!portfolio || !computed) {
    return (
      <>
        <LandingView
          onFileSelected={handleFile}
          onOpenPasteModal={() => setPasteModalOpen(true)}
          onLoadDemo={handleLoadDemo}
          onCreateEmpty={handleCreateEmpty}
          error={loadError}
        />
        {pasteModalOpen && (
          <PasteJsonModal
            onClose={() => setPasteModalOpen(false)}
            onSubmitJsonText={handleJsonText}
          />
        )}
      </>
    );
  }

  const baseCur = (portfolio.currency || 'EUR').toUpperCase();
  const sortedSnaps = sortSnapshots(portfolio.snapshots);
  const latestSnap = sortedSnaps[sortedSnaps.length - 1];

  const editingAsset =
    assetModalState.open && assetModalState.editingId !== undefined
      ? portfolio.assets.find((a) => String(a.id) === String(assetModalState.editingId))
      : undefined;
  const editingEntry =
    editingAsset && latestSnap
      ? latestSnap.assets.find((e) => String(e.id) === String(editingAsset.id))
      : undefined;

  const existingBrokers = Array.from(new Set(portfolio.assets.map((a) => a.broker))).sort();

  const handleCopySummary = async () => {
    if (!portfolio || !computed) return;
    const text = buildPlainTextSummary(portfolio.name, computed.positions, baseCur, locale);
    await navigator.clipboard.writeText(text);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'overview', label: t.tabOverview, icon: <LayoutDashboard className="w-4 h-4" /> },
    { key: 'assets', label: t.tabAssets, icon: <Briefcase className="w-4 h-4" /> },
    { key: 'projections', label: t.tabProjections, icon: <TrendingUp className="w-4 h-4" /> },
    { key: 'snapshots', label: t.tabSnapshots, icon: <Camera className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
          e.target.value = '';
        }}
      />

      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Brand + Portfolio Name */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-slate-950 font-bold text-base shrink-0 shadow-md shadow-emerald-500/20">
              P
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {editingName ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = nameDraft.trim();
                      if (trimmed && trimmed !== portfolio.name) {
                        updatePortfolio((prev) => ({ ...prev, name: trimmed }));
                      }
                      setEditingName(false);
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      autoFocus
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onBlur={() => {
                        const trimmed = nameDraft.trim();
                        if (trimmed && trimmed !== portfolio.name) {
                          updatePortfolio((prev) => ({ ...prev, name: trimmed }));
                        }
                        setEditingName(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setEditingName(false);
                        }
                      }}
                      className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-emerald-500 text-sm sm:text-base font-bold text-slate-900 dark:text-white focus:outline-none w-44 sm:w-60"
                    />
                    <button
                      type="submit"
                      onMouseDown={(e) => e.preventDefault()}
                      className="p-1 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/30 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(portfolio.name);
                      setEditingName(true);
                    }}
                    title={t.editPortfolioNameTitle}
                    className="group inline-flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
                  >
                    <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-300 transition-colors">
                      {portfolio.name}
                    </h1>
                    <Pencil className="w-3 h-3 text-slate-400 dark:text-slate-500 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 shrink-0 transition-colors" />
                  </button>
                )}
                {computed.latestDate && (
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {computed.latestDate}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                {fx.status === 'single-currency' && (
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400/90">
                    <ShieldCheck className="w-3 h-3" />
                    {t.fxOfflineSingle} ({baseCur})
                  </span>
                )}
                {fx.status === 'loading' && (
                  <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    {t.fxLoading}
                  </span>
                )}
                {(fx.status === 'live' || fx.status === 'fallback') && (
                  <button
                    onClick={() => setShowFxEditor((v) => !v)}
                    className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:text-sky-500 dark:hover:text-sky-300 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    FX {fx.source}:{' '}
                    {fx.extraCurrencies
                      .map((c) => `1 ${baseCur} = ${fx.rates[c]?.toFixed(3)} ${c}`)
                      .join(' · ')}
                  </button>
                )}
                {fx.status === 'error' && (
                  <button
                    onClick={() => setShowFxEditor((v) => !v)}
                    className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:text-amber-500 dark:hover:text-amber-300 cursor-pointer"
                  >
                    <AlertTriangle className="w-3 h-3" />
                    {t.fxOfflineError}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            <LanguageSwitcher />

            <button
              onClick={() => void handleCopySummary()}
              title={t.btnCopySummaryTitle}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium cursor-pointer"
            >
              {copiedSummary ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              )}
              <span className="hidden lg:inline">
                {copiedSummary ? t.btnSummaryCopied : t.btnCopySummary}
              </span>
            </button>

            <button
              onClick={() => setPasteModalOpen(true)}
              title={t.btnPasteJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="hidden md:inline">{t.btnPasteJson}</span>
            </button>

            <button
              onClick={handleOpenFileClick}
              title={t.btnLoadTitle}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.btnLoad}</span>
            </button>

            <button
              onClick={() => void handleSave(false)}
              title={
                fileHandle
                  ? t.btnSaveTitle.replace('{file}', fileHandle.name)
                  : t.btnExport
              }
              className="relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              {justSaved ? (
                <Check className="w-3.5 h-3.5" />
              ) : fileHandle ? (
                <Save className="w-3.5 h-3.5" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {justSaved ? t.btnSaved : fileHandle ? t.btnSave : t.btnExport}
              {hasUnsavedChanges && !justSaved && (
                <span
                  title={t.unsavedTooltip}
                  className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-white dark:ring-slate-950"
                />
              )}
            </button>

            {fileHandle && (
              <button
                onClick={() => void handleSave(true)}
                title={t.btnSaveAsTitle}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              onClick={() => {
                if (!hasUnsavedChanges || confirm(t.confirmCloseUnsaved)) {
                  setPortfolio(null);
                  setFileHandle(null);
                  setHasUnsavedChanges(false);
                }
              }}
              title={t.btnClosePortfolio}
              className="p-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Optional FX Manual Editor bar */}
        {showFxEditor && fx.extraCurrencies.length > 0 && (
          <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 px-4 sm:px-6 py-2.5">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  {t.fxRatesLabel} (1 {baseCur} =):
                </span>
                {fx.extraCurrencies.map((cur) => (
                  <label
                    key={cur}
                    className="inline-flex items-center gap-1.5 text-slate-800 dark:text-slate-200"
                  >
                    <span>{cur}</span>
                    <input
                      type="number"
                      step="0.0001"
                      value={fx.rates[cur] ?? 1}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (Number.isFinite(v) && v > 0) {
                          setFx((prev) => ({
                            ...prev,
                            rates: { ...prev.rates, [cur]: v },
                          }));
                        }
                      }}
                      className="w-24 px-2 py-1 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
                    />
                  </label>
                ))}
              </div>
              <button
                onClick={() => setShowFxEditor(false)}
                className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                {t.btnClose}
              </button>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-emerald-500 dark:border-emerald-400 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'overview' && (
          <OverviewTab
            currency={baseCur}
            totalBase={computed.totalBase}
            investedBase={computed.investedBase}
            totalIncomeBase={computed.totalIncomeBase}
            pnlBase={computed.pnlBase}
            pnlPct={computed.pnlPct}
            annualIncomeBase={computed.annualIncomeBase}
            annualCostBase={computed.annualCostBase}
            weightedTerPct={computed.weightedTerPct}
            totalMonthlyPacBase={computed.totalMonthlyPacBase}
            byType={computed.byType}
            byBroker={computed.byBroker}
            byRegion={computed.byRegion}
            history={computed.history}
            rebalancing={computed.rebalancing}
            hasTargetAllocation={computed.hasTargetAllocation}
            onGoToTab={setActiveTab}
          />
        )}

        {activeTab === 'assets' && (
          <AssetsTab
            currency={baseCur}
            positions={computed.positions}
            refreshingPrices={refreshingPrices}
            priceStatusBanner={priceStatusBanner}
            onRefreshPrices={() => void handleRefreshAllPrices()}
            onAddAsset={() => setAssetModalState({ open: true })}
            onEditAsset={(id) => setAssetModalState({ open: true, editingId: id })}
            onDeleteAsset={handleDeleteAsset}
          />
        )}

        {activeTab === 'projections' && (
          <ProjectionsTab
            portfolio={portfolio}
            positions={computed.positions}
            rates={fx.rates}
            onUpdateRecurring={(recurring: RecurringPlan[]) =>
              updatePortfolio((prev) => ({ ...prev, recurring }))
            }
            onUpdateProjections={(projections: ProjectionsConfig) =>
              updatePortfolio((prev) => ({ ...prev, projections }))
            }
          />
        )}

        {activeTab === 'snapshots' && (
          <SnapshotsTab
            portfolio={portfolio}
            rates={fx.rates}
            onSaveSnapshot={handleSaveSnapshot}
            onDeleteSnapshot={handleDeleteSnapshot}
            onUpdatePortfolioMeta={(patch: {
              name?: string;
              currency?: string;
              targetAllocation?: Partial<Record<AssetType, number>>;
            }) => updatePortfolio((prev) => ({ ...prev, ...patch }))}
            onExportJson={() => void handleSave(false)}
          />
        )}
      </main>

      {/* Asset Modal */}
      {assetModalState.open && (
        <AssetModal
          baseCurrency={baseCur}
          fxRates={fx.rates}
          initialAsset={editingAsset}
          initialEntry={editingEntry}
          existingBrokers={existingBrokers}
          onClose={() => setAssetModalState({ open: false })}
          onSave={handleSaveAsset}
        />
      )}

      {/* Paste JSON Modal */}
      {pasteModalOpen && (
        <PasteJsonModal
          onClose={() => setPasteModalOpen(false)}
          onSubmitJsonText={handleJsonText}
        />
      )}
    </div>
  );
}
