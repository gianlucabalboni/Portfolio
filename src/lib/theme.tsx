import React, { createContext, useContext, useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

interface ChartTheme {
  gridStroke: string;
  axisStroke: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  tooltipLabel: string;
}

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
  chart: ChartTheme;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getInitialMode(): ThemeMode {
  try {
    const saved = localStorage.getItem('portfolio_theme');
    if (saved === 'system' || saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'system';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setModeState] = useState<ThemeMode>(getInitialMode);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolved: ResolvedTheme = mode === 'system' ? systemTheme : mode;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolved === 'dark');
    root.style.colorScheme = resolved;
  }, [resolved]);

  const setMode = (next: ThemeMode) => {
    setModeState(next);
    try {
      localStorage.setItem('portfolio_theme', next);
    } catch {
      // ignore
    }
  };

  const chart: ChartTheme =
    resolved === 'dark'
      ? {
          gridStroke: '#1e293b',
          axisStroke: '#94a3b8',
          tooltipBg: '#0f172a',
          tooltipBorder: '#334155',
          tooltipText: '#f1f5f9',
          tooltipLabel: '#e2e8f0',
        }
      : {
          gridStroke: '#e2e8f0',
          axisStroke: '#64748b',
          tooltipBg: '#ffffff',
          tooltipBorder: '#cbd5e1',
          tooltipText: '#0f172a',
          tooltipLabel: '#334155',
        };

  return (
    <ThemeContext.Provider value={{ mode, resolved, setMode, chart }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}

export const ThemeSwitcher: React.FC = () => {
  const { mode, setMode } = useTheme();
  const options: { value: ThemeMode; icon: React.ReactNode; title: string }[] = [
    { value: 'light', icon: <Sun className="w-3.5 h-3.5" />, title: 'Light' },
    { value: 'system', icon: <Monitor className="w-3.5 h-3.5" />, title: 'System' },
    { value: 'dark', icon: <Moon className="w-3.5 h-3.5" />, title: 'Dark' },
  ];

  return (
    <div
      className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-0.5"
      role="group"
      aria-label="Theme"
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => setMode(opt.value)}
          title={opt.title}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            mode === opt.value
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          {opt.icon}
        </button>
      ))}
    </div>
  );
};
