import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppSettings,
  DatasetEntry,
  PageId,
  TitleHistoryEntry,
  TitleVariation,
  ToastMessage,
} from './types/analysis';
import {
  DEFAULT_PERCENTILES,
  computeFullStats,
  createBuiltInDatasets,
} from './lib/titleAnalysis';
import {
  decodeCsvBuffer,
  extractTitlesFromParsedCsv,
  parseCsvText,
} from './lib/csvParser';
import {
  DEFAULT_SETTINGS,
  loadCustomDatasets,
  loadSettings,
  loadTitleHistory,
  loadVariations,
  saveCustomDatasets,
  saveSettings,
  saveTitleHistory,
  saveVariations,
} from './lib/storage';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { ToastContainer } from './components/ui/ToastContainer';
import { OverviewPage } from './pages/OverviewPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { TitleStudioPage } from './pages/TitleStudioPage';
import { DatasetExplorerPage } from './pages/DatasetExplorerPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );

  const [builtInDatasets] = useState<DatasetEntry[]>(() =>
    createBuiltInDatasets(),
  );
  const [customDatasets, setCustomDatasets] = useState<DatasetEntry[]>(() =>
    loadCustomDatasets(),
  );

  const datasets = useMemo(
    () => [...builtInDatasets, ...customDatasets],
    [builtInDatasets, customDatasets],
  );

  const [activeDatasetId, setActiveDatasetId] = useState<string>(() => {
    const initial = loadSettings().defaultDatasetId;
    const all = [...createBuiltInDatasets(), ...loadCustomDatasets()];
    return all.some((d) => d.id === initial) ? initial : all[0].id;
  });

  const [activePage, setActivePage] = useState<PageId>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  // Chart & stats interactive controls
  const [percentiles, setPercentiles] = useState<number[]>(DEFAULT_PERCENTILES);
  const [binCount, setBinCount] = useState<number>(
    () => loadSettings().defaultBinCount,
  );
  const [showKde, setShowKde] = useState<boolean>(
    () => loadSettings().defaultShowKde,
  );
  const [showMarkers, setShowMarkers] = useState<boolean>(
    () => loadSettings().defaultShowMarkers,
  );

  // Title Studio state
  const [draftTitle, setDraftTitle] = useState<string>(
    'How I Analyzed 40,739 YouTube Video Titles in Python',
  );
  const [variations, setVariations] = useState<TitleVariation[]>(() =>
    loadVariations(),
  );
  const [history, setHistory] = useState<TitleHistoryEntry[]>(() =>
    loadTitleHistory(),
  );

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const quickCsvInputRef = useRef<HTMLInputElement | null>(null);

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Listen to OS color scheme changes when theme === 'system'
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    settings.theme === 'dark'
      ? 'dark'
      : settings.theme === 'light'
        ? 'light'
        : systemPrefersDark
          ? 'dark'
          : 'light';

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [resolvedTheme]);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleResetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    saveSettings(DEFAULT_SETTINGS);
    setBinCount(DEFAULT_SETTINGS.defaultBinCount);
    setShowKde(DEFAULT_SETTINGS.defaultShowKde);
    setShowMarkers(DEFAULT_SETTINGS.defaultShowMarkers);
    pushToast('info', 'Preferences reset to defaults');
  }, [pushToast]);

  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === activeDatasetId) ?? datasets[0],
    [datasets, activeDatasetId],
  );

  const baselineStats = useMemo(
    () => computeFullStats(builtInDatasets[0].lengths, percentiles),
    [builtInDatasets, percentiles],
  );

  const activeStats = useMemo(
    () => computeFullStats(activeDataset.lengths, percentiles),
    [activeDataset.lengths, percentiles],
  );

  const handleAddDataset = useCallback(
    (entry: DatasetEntry) => {
      setCustomDatasets((prev) => {
        const next = [entry, ...prev];
        const persisted = saveCustomDatasets(next);
        if (!persisted) {
          pushToast(
            'info',
            'Dataset loaded in session memory',
            'File exceeded browser localStorage quota; it will remain active until you reload.',
          );
        }
        return next;
      });
      setActiveDatasetId(entry.id);
    },
    [pushToast],
  );

  const handleRemoveDataset = useCallback(
    (id: string) => {
      setCustomDatasets((prev) => {
        const next = prev.filter((d) => d.id !== id);
        saveCustomDatasets(next);
        return next;
      });
      if (activeDatasetId === id) {
        setActiveDatasetId(builtInDatasets[0].id);
      }
      pushToast('info', 'Dataset removed');
    },
    [activeDatasetId, builtInDatasets, pushToast],
  );

  const handleClearCustomDatasets = useCallback(() => {
    setCustomDatasets([]);
    saveCustomDatasets([]);
    setActiveDatasetId(builtInDatasets[0].id);
    pushToast('info', 'All custom datasets removed');
  }, [builtInDatasets, pushToast]);

  // Quick CSV upload triggered from TopBar or Overview CTA
  const handleQuickCsvUpload = async (file: File) => {
    try {
      const buffer = await file.arrayBuffer();
      const text = decodeCsvBuffer(buffer, settings.defaultCsvEncoding);
      const parsed = parseCsvText(text);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        pushToast('error', 'Empty CSV file', 'No readable rows were found.');
        return;
      }
      const extracted = extractTitlesFromParsedCsv(
        parsed,
        parsed.suggestedTitleColumnIndex,
        settings.defaultCsvEncoding,
      );
      if (extracted.records.length === 0) {
        pushToast(
          'error',
          'No valid titles detected',
          'Open Dataset Explorer to map a specific title column.',
        );
        setActivePage('dataset-explorer');
        return;
      }
      const now = new Date().toISOString();
      const entry: DatasetEntry = {
        id: `csv-${Date.now()}`,
        name: file.name,
        description: `Imported CSV dataset (${extracted.records.length.toLocaleString()} valid titles from column "${extracted.quality.titleColumn}").`,
        provenance: 'imported-csv',
        isBuiltIn: false,
        createdAt: now,
        updatedAt: now,
        lengths: extracted.lengths,
        records: extracted.records,
        quality: extracted.quality,
        rawCsvPreview: {
          headers: parsed.headers,
          rows: parsed.rows.slice(0, 10),
          selectedColumnIndex: parsed.suggestedTitleColumnIndex,
        },
      };
      handleAddDataset(entry);
      pushToast(
        'success',
        `Imported ${file.name}`,
        `${entry.lengths.length.toLocaleString()} valid titles from "${extracted.quality.titleColumn}".`,
      );
    } catch {
      pushToast('error', 'Failed to import CSV file');
    }
  };

  // Title Studio actions
  const handleAddVariation = useCallback((title: string) => {
    setVariations((prev) => {
      if (prev.some((v) => v.title === title)) return prev;
      const next = [
        { id: `var-${Date.now()}`, title, createdAt: new Date().toISOString() },
        ...prev,
      ];
      saveVariations(next);
      return next;
    });
  }, []);

  const handleRemoveVariation = useCallback((id: string) => {
    setVariations((prev) => {
      const next = prev.filter((v) => v.id !== id);
      saveVariations(next);
      return next;
    });
  }, []);

  const handleSaveToHistory = useCallback(
    (title: string) => {
      if (!activeStats) return;
      const trimmed = title.trim();
      if (!trimmed) return;
      const charCount = [...trimmed].length;
      const wordCount = trimmed.split(/\s+/).length;

      // Consistent percentile rank using binary search helper
      const sorted = activeStats.sortedValues;
      let lo = 0;
      let hi = sorted.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (sorted[mid] <= charCount) lo = mid + 1;
        else hi = mid;
      }
      const percentileRank = sorted.length > 0 ? (lo / sorted.length) * 100 : null;

      const entry: TitleHistoryEntry = {
        id: `hist-${Date.now()}`,
        title: trimmed,
        charCount,
        wordCount,
        percentileRank,
        datasetId: activeDataset.id,
        datasetName: activeDataset.name,
        analyzedAt: new Date().toISOString(),
      };

      setHistory((prev) => {
        const next = [entry, ...prev.filter((h) => h.title !== trimmed)].slice(
          0,
          50,
        );
        saveTitleHistory(next);
        return next;
      });
    },
    [activeDataset, activeStats],
  );

  const handleClearHistory = useCallback(() => {
    setHistory([]);
    saveTitleHistory([]);
    pushToast('info', 'Title analysis history cleared');
  }, [pushToast]);

  return (
    <div className="min-h-screen flex bg-[#f7f8fb] dark:bg-[#060913] text-slate-900 dark:text-slate-100">
      <input
        ref={quickCsvInputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleQuickCsvUpload(f);
          e.target.value = '';
        }}
        className="hidden"
        aria-label="Quick import CSV file"
      />

      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        datasetCount={datasets.length}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activePage={activePage}
          onNavigate={setActivePage}
          datasets={datasets}
          activeDatasetId={activeDataset.id}
          onSelectDataset={setActiveDatasetId}
          theme={settings.theme}
          resolvedTheme={resolvedTheme}
          onThemeChange={(theme) => handleUpdateSettings({ theme })}
          globalSearch={globalSearch}
          onGlobalSearchChange={setGlobalSearch}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onTriggerCsvUpload={() => quickCsvInputRef.current?.click()}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {activePage === 'overview' && (
            <OverviewPage
              dataset={activeDataset}
              datasets={datasets}
              baselineStats={baselineStats}
              stats={activeStats}
              binCount={binCount}
              onBinCountChange={setBinCount}
              showKde={showKde}
              onToggleKde={() => setShowKde((v) => !v)}
              showMarkers={showMarkers}
              onToggleMarkers={() => setShowMarkers((v) => !v)}
              onSelectDataset={setActiveDatasetId}
              onTriggerCsvUpload={() => quickCsvInputRef.current?.click()}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'analytics' && (
            <AnalyticsPage
              dataset={activeDataset}
              datasets={datasets}
              onSelectDataset={setActiveDatasetId}
              percentiles={percentiles}
              onPercentilesChange={setPercentiles}
              binCount={binCount}
              onBinCountChange={setBinCount}
              showKde={showKde}
              onToggleKde={() => setShowKde((v) => !v)}
              showMarkers={showMarkers}
              onToggleMarkers={() => setShowMarkers((v) => !v)}
            />
          )}

          {activePage === 'title-studio' && (
            <TitleStudioPage
              dataset={activeDataset}
              stats={activeStats}
              draftTitle={draftTitle}
              onDraftTitleChange={setDraftTitle}
              variations={variations}
              onAddVariation={handleAddVariation}
              onRemoveVariation={handleRemoveVariation}
              history={history}
              onSaveToHistory={handleSaveToHistory}
              onClearHistory={handleClearHistory}
              onNotify={(title, desc) => pushToast('success', title, desc)}
            />
          )}

          {activePage === 'dataset-explorer' && (
            <DatasetExplorerPage
              datasets={datasets}
              activeDataset={activeDataset}
              stats={activeStats}
              defaultEncoding={settings.defaultCsvEncoding}
              globalSearch={globalSearch}
              onGlobalSearchChange={setGlobalSearch}
              onSelectDataset={setActiveDatasetId}
              onAddDataset={handleAddDataset}
              onRemoveDataset={handleRemoveDataset}
              onSendTitleToStudio={setDraftTitle}
              onNavigate={setActivePage}
              onNotify={pushToast}
            />
          )}

          {activePage === 'reports' && (
            <ReportsPage
              dataset={activeDataset}
              stats={activeStats}
              binCount={binCount}
              variations={variations}
              onNotify={(title, desc) => pushToast('success', title, desc)}
            />
          )}

          {activePage === 'settings' && (
            <SettingsPage
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onResetSettings={handleResetSettings}
              datasets={datasets}
              customDatasetCount={customDatasets.length}
              historyCount={history.length}
              onClearCustomDatasets={handleClearCustomDatasets}
              onClearHistory={handleClearHistory}
            />
          )}
        </main>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
