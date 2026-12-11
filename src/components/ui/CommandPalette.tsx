import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bot,
  Command,
  Database,
  FileSpreadsheet,
  GitCompare,
  Hash,
  LayoutDashboard,
  Moon,
  PenTool,
  Search,
  Settings,
  Sun,
  Upload,
} from 'lucide-react';
import { DatasetEntry, PageId } from '../../types/analysis';

interface CommandAction {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  icon: React.ComponentType<{ className?: string }>;
  onRun: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  datasets: DatasetEntry[];
  activeDatasetId: string;
  resolvedTheme: 'light' | 'dark';
  onNavigate: (page: PageId) => void;
  onSelectDataset: (id: string) => void;
  onToggleTheme: () => void;
  onTriggerCsvUpload: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  datasets,
  activeDatasetId,
  resolvedTheme,
  onNavigate,
  onSelectDataset,
  onToggleTheme,
  onTriggerCsvUpload,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const actions = useMemo<CommandAction[]>(() => {
    const navItems: CommandAction[] = [
      {
        id: 'nav-overview',
        label: 'Go to Overview Dashboard',
        category: 'Navigation',
        shortcut: 'Alt+1',
        icon: LayoutDashboard,
        onRun: () => onNavigate('overview'),
      },
      {
        id: 'nav-analytics',
        label: 'Go to Analytics, Outliers & Trends',
        category: 'Navigation',
        shortcut: 'Alt+2',
        icon: BarChart3,
        onRun: () => onNavigate('analytics'),
      },
      {
        id: 'nav-comparison',
        label: 'Go to Dataset Comparison Engine',
        category: 'Navigation',
        shortcut: 'Alt+3',
        icon: GitCompare,
        onRun: () => onNavigate('comparison'),
      },
      {
        id: 'nav-keywords',
        label: 'Go to Keyword & Pattern Intelligence',
        category: 'Navigation',
        shortcut: 'Alt+4',
        icon: Hash,
        onRun: () => onNavigate('keywords'),
      },
      {
        id: 'nav-studio',
        label: 'Go to Title Studio & Scoring',
        category: 'Navigation',
        shortcut: 'Alt+5',
        icon: PenTool,
        onRun: () => onNavigate('title-studio'),
      },
      {
        id: 'nav-analyst',
        label: 'Go to AI Data Analyst',
        category: 'Navigation',
        shortcut: 'Alt+6',
        icon: Bot,
        onRun: () => onNavigate('ai-analyst'),
      },
      {
        id: 'nav-explorer',
        label: 'Go to Dataset Explorer & CSV Importer',
        category: 'Navigation',
        shortcut: 'Alt+7',
        icon: Database,
        onRun: () => onNavigate('dataset-explorer'),
      },
      {
        id: 'nav-reports',
        label: 'Go to Report Center',
        category: 'Navigation',
        shortcut: 'Alt+8',
        icon: FileSpreadsheet,
        onRun: () => onNavigate('reports'),
      },
      {
        id: 'nav-settings',
        label: 'Go to Workspace Settings',
        category: 'Navigation',
        shortcut: 'Alt+9',
        icon: Settings,
        onRun: () => onNavigate('settings'),
      },
    ];

    const quickActions: CommandAction[] = [
      {
        id: 'act-import',
        label: 'Import CSV Dataset',
        category: 'Actions',
        icon: Upload,
        onRun: onTriggerCsvUpload,
      },
      {
        id: 'act-theme',
        label: `Switch to ${resolvedTheme === 'dark' ? 'Light' : 'Dark'} Theme`,
        category: 'Actions',
        icon: resolvedTheme === 'dark' ? Sun : Moon,
        onRun: onToggleTheme,
      },
    ];

    const datasetSwitchers: CommandAction[] = datasets.map((ds) => ({
      id: `ds-${ds.id}`,
      label: `Activate Dataset: ${ds.name}${ds.id === activeDatasetId ? ' (Active)' : ''}`,
      category: 'Datasets',
      icon: Database,
      onRun: () => onSelectDataset(ds.id),
    }));

    return [...navItems, ...quickActions, ...datasetSwitchers];
  }, [
    datasets,
    activeDatasetId,
    resolvedTheme,
    onNavigate,
    onSelectDataset,
    onToggleTheme,
    onTriggerCsvUpload,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) || a.category.toLowerCase().includes(q),
    );
  }, [actions, query]);

  const activeIdx = Math.min(selectedIndex, Math.max(0, filtered.length - 1));

  if (!open) return null;

  const runSelected = (item: CommandAction | undefined) => {
    if (!item) return;
    item.onRun();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-xl bg-white dark:bg-[#0D1324] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                runSelected(filtered[activeIdx]);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Jump to page, switch dataset, or run command..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto py-2">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching commands found.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => runSelected(item)}
                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0 opacity-80" />
                    <span className="truncate font-medium">{item.label}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] text-slate-400">{item.category}</span>
                    {item.shortcut && (
                      <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                        {item.shortcut}
                      </kbd>
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Command className="w-3 h-3" />
            <span>Shortcuts: ↑↓ select · Enter open · Alt+1–9 pages</span>
          </span>
        </div>
      </div>
    </div>
  );
};
