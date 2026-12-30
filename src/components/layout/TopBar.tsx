import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Command,
  Compass,
  Menu,
  Monitor,
  Moon,
  Search,
  Sun,
  Upload,
  User,
} from 'lucide-react';
import { DatasetEntry, PageId, ThemeMode } from '../../types/analysis';
import { PWAInstallButton } from '../ui/PWAInstallButton';

interface TopBarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  datasets: DatasetEntry[];
  activeDatasetId: string;
  onSelectDataset: (id: string) => void;
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  onThemeChange: (theme: ThemeMode) => void;
  globalSearch: string;
  onGlobalSearchChange: (q: string) => void;
  onOpenMobileMenu: () => void;
  onTriggerCsvUpload: () => void;
  onOpenCommandPalette: () => void;
  onOpenTour?: () => void;
}

const PAGE_TITLES: Record<PageId, string> = {
  overview: 'Overview',
  analytics: 'Analytics',
  comparison: 'Dataset Comparison',
  keywords: 'Keyword Intelligence',
  'title-studio': 'Title Studio',
  'ai-analyst': 'AI Data Analyst',
  'dataset-explorer': 'Dataset Explorer',
  reports: 'Report Center',
  settings: 'Settings',
};

export const TopBar: React.FC<TopBarProps> = ({
  activePage,
  onNavigate,
  datasets,
  activeDatasetId,
  onSelectDataset,
  theme,
  resolvedTheme,
  onThemeChange,
  globalSearch,
  onGlobalSearchChange,
  onOpenMobileMenu,
  onTriggerCsvUpload,
  onOpenCommandPalette,
  onOpenTour,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (globalSearch.trim() && activePage !== 'dataset-explorer') {
      onNavigate('dataset-explorer');
    }
  };

  const toggleLightDark = () => {
    onThemeChange(resolvedTheme === 'dark' ? 'light' : 'dark');
  };

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/85 dark:bg-[#0A0F1D]/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
      {/* Left: Mobile drawer button + Breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('overview')}
            className="hidden sm:inline text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            TitleAnalysis Studio
          </button>
          <span
            aria-hidden="true"
            className="hidden sm:inline text-slate-300 dark:text-slate-700"
          >
            /
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-50 truncate">
            {PAGE_TITLES[activePage]}
          </span>
        </nav>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <PWAInstallButton />

        {onOpenTour && (
          <button
            type="button"
            onClick={onOpenTour}
            aria-label="Open guided creator walkthrough"
            title="Interactive Guided Tour"
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50/90 dark:bg-indigo-950/60 border border-indigo-200/90 dark:border-indigo-800 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer min-h-[36px] whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Guided Tour</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Open command palette"
          title="Command Palette (Ctrl/Cmd + K)"
          className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1.5 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/90 dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-800 rounded-lg hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer min-h-[36px]"
        >
          <Command className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Quick Jump</span>
          <kbd className="text-[10px] font-mono px-1 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
            ⌘K
          </kbd>
        </button>

        <form onSubmit={handleSearchSubmit} className="hidden xl:flex items-center relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            type="search"
            value={globalSearch}
            onChange={(e) => onGlobalSearchChange(e.target.value)}
            placeholder="Search titles..."
            aria-label="Search titles in active dataset"
            className="w-44 focus:w-56 transition-[width] duration-200 pl-8 pr-3 py-1.5 text-xs bg-slate-50/90 dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </form>

        <div className="hidden md:flex items-center">
          <label htmlFor="topbar-dataset-select" className="sr-only">
            Active Dataset
          </label>
          <select
            id="topbar-dataset-select"
            value={activeDatasetId}
            onChange={(e) => onSelectDataset(e.target.value)}
            className="max-w-[210px] truncate px-3 py-1.5 text-xs font-medium bg-slate-50/90 dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer"
          >
            {datasets.map((ds) => (
              <option key={ds.id} value={ds.id}>
                {ds.name} ({ds.lengths.length.toLocaleString()})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={toggleLightDark}
          title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme (currently ${theme})`}
          aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
          className="p-2 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center"
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>

        <button
          type="button"
          onClick={onTriggerCsvUpload}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-gradient-to-b from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 dark:from-indigo-500 dark:to-indigo-600 dark:hover:from-indigo-400 dark:hover:to-indigo-500 rounded-lg shadow-sm shadow-indigo-600/20 transition-all whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
        >
          <Upload className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Import CSV</span>
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label="Workspace menu"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer min-h-[36px]"
          >
            <User className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-56 bg-white dark:bg-[#0D1324] border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl py-1.5 z-50"
            >
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Local Research Workspace
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  IndexedDB &amp; local analytics
                </p>
              </div>

              <div className="py-1">
                {onOpenTour && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onOpenTour();
                      setMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/50 cursor-pointer"
                  >
                    Interactive Guided Tour
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onNavigate('reports');
                    setMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer"
                >
                  Export &amp; Report Center
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onNavigate('settings');
                    setMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer"
                >
                  Workspace Settings
                </button>
              </div>

              <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800 px-3 py-1.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Theme Preference
                </p>
                <div className="grid grid-cols-3 gap-1">
                  {(['light', 'dark', 'system'] as ThemeMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onThemeChange(mode)}
                      className={`inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded text-[11px] font-medium capitalize cursor-pointer ${
                        theme === mode
                          ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {mode === 'light' && <Sun className="w-3 h-3" />}
                      {mode === 'dark' && <Moon className="w-3 h-3" />}
                      {mode === 'system' && <Monitor className="w-3 h-3" />}
                      <span>{mode}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
