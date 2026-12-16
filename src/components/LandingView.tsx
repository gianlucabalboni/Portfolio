import React, { useRef, useState } from 'react';
import {
  Upload,
  ShieldCheck,
  Sparkles,
  FileJson,
  PlusCircle,
  Check,
  Copy,
  TrendingUp,
  PieChart,
  Layers,
  ClipboardPaste,
} from 'lucide-react';
import { LanguageSwitcher, useI18n } from '../lib/i18n';
import { ThemeSwitcher } from '../lib/theme';
import {
  extractDropFileAndHandle,
  isFileSystemAccessSupported,
  openJsonWithPicker,
  type FileSystemFileHandleLike,
} from '../lib/fileAccess';

interface LandingViewProps {
  onFileSelected: (file: File, handle?: FileSystemFileHandleLike | null) => void;
  onOpenPasteModal: () => void;
  onLoadDemo: () => void;
  onCreateEmpty: () => void;
  error: string | null;
}

export const LandingView: React.FC<LandingViewProps> = ({
  onFileSelected,
  onOpenPasteModal,
  onLoadDemo,
  onCreateEmpty,
  error,
}) => {
  const { t, aiPrompt } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const extracted = await extractDropFileAndHandle(e.dataTransfer);
    if (extracted) {
      onFileSelected(extracted.file, extracted.handle);
    }
  };

  const handleBrowseClick = async () => {
    if (isFileSystemAccessSupported()) {
      try {
        const picked = await openJsonWithPicker();
        if (picked) {
          onFileSelected(picked.file, picked.handle);
        }
        return;
      } catch {
        // Fallback to standard file input
      }
    }
    inputRef.current?.click();
  };

  const copyPrompt = async () => {
    await navigator.clipboard.writeText(aiPrompt);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2500);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center px-4 py-12 relative transition-colors">
      {/* Top-right theme & language switchers */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6 flex items-center gap-2">
        <ThemeSwitcher />
        <LanguageSwitcher />
      </div>

      <div className="w-full max-w-3xl space-y-8">
        {/* Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-xs font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            {t.badgePrivacy}
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white">
            Portfolio
          </h1>
          <p className="text-slate-600 dark:text-slate-400 text-base sm:text-lg max-w-xl mx-auto">
            {t.landingSubtitle}
          </p>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={handleBrowseClick}
          className={`cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition-all ${
            dragging
              ? 'border-emerald-500 bg-emerald-500/10 scale-[1.01]'
              : 'border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-400 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 shadow-xs dark:shadow-none'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFileSelected(file);
            }}
          />
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto mb-4 text-emerald-600 dark:text-emerald-400">
            <Upload className="w-7 h-7" />
          </div>
          <p className="text-lg font-semibold text-slate-900 dark:text-white">
            {t.dropzoneTitlePrefix}{' '}
            <span className="font-mono text-emerald-600 dark:text-emerald-400">portfolio.json</span>
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t.dropzoneSub}</p>
          {error && (
            <div className="mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm">
              {error}
            </div>
          )}
        </div>

        {/* Quick actions */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            onClick={onLoadDemo}
            className="flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer shadow-xs"
          >
            <TrendingUp className="w-4 h-4" />
            {t.btnDemo}
          </button>

          <button
            onClick={onOpenPasteModal}
            className="flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 font-medium text-sm transition-colors cursor-pointer shadow-xs dark:shadow-none"
          >
            <ClipboardPaste className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            {t.btnPasteJson}
          </button>

          <button
            onClick={onCreateEmpty}
            className="flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 font-medium text-sm transition-colors cursor-pointer shadow-xs dark:shadow-none"
          >
            <PlusCircle className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            {t.btnCreateEmpty}
          </button>

          <a
            href="./portfolio.template.json"
            download="portfolio.template.json"
            className="flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 font-medium text-sm transition-colors shadow-xs dark:shadow-none"
          >
            <FileJson className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            {t.btnDownloadTemplate}
          </a>
        </div>

        {/* AI Generator card */}
        <div className="rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs dark:shadow-none">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-violet-500/10 dark:bg-violet-500/15 border border-violet-500/30 text-violet-600 dark:text-violet-400 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
                {t.aiCardTitle}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.aiCardDesc}</p>
            </div>
          </div>
          <button
            onClick={copyPrompt}
            className="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-500/15 dark:bg-violet-500/20 hover:bg-violet-500/25 dark:hover:bg-violet-500/30 border border-violet-500/30 text-violet-700 dark:text-violet-200 text-xs font-semibold transition-colors cursor-pointer"
          >
            {copiedPrompt ? (
              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            {copiedPrompt ? t.btnPromptCopied : t.btnCopyPrompt}
          </button>
        </div>

        {/* Feature highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-start gap-2.5">
            <PieChart className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>{t.feat1}</span>
          </div>
          <div className="flex items-start gap-2.5">
            <Layers className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
            <span>{t.feat2}</span>
          </div>
          <div className="flex items-start gap-2.5">
            <TrendingUp className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span>{t.feat3}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
