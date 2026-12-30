import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppSettings,
  DatasetEntry,
  PageId,
  SavedTitleCollection,
  TitleHistoryEntry,
  TitleScoringWeights,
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
  loadAbExperiments,
  loadAnalyticsPresets,
  loadBrandVoiceRules,
  loadCustomDatasets,
  loadCustomStopWords,
  loadDisabledDefaultStopWords,
  loadExplorerPresets,
  loadMetricSnapshots,
  loadPipelineItems,
  loadScoringWeights,
  loadSettings,
  loadThumbnailDrafts,
  loadTitleCollections,
  loadTitleHistory,
  loadTrackedChannels,
  loadVariations,
  saveAbExperiments,
  saveAnalyticsPresets,
  saveBrandVoiceRules,
  saveCustomDatasets,
  saveCustomStopWords,
  saveDisabledDefaultStopWords,
  saveExplorerPresets,
  saveMetricSnapshots,
  savePipelineItems,
  saveScoringWeights,
  saveSettings,
  saveThumbnailDrafts,
  saveTitleCollections,
  saveTitleHistory,
  saveTrackedChannels,
  saveVariations,
} from './lib/storage';
import {
  clearAllDatasetsFromIdb,
  loadCustomDatasetsFromIdb,
  removeDatasetFromIdb,
  saveDatasetToIdb,
} from './lib/indexedDbStorage';
import {
  WorkspaceBackupPayload,
  exportWorkspaceBackupFile,
} from './lib/workspaceBackup';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { ToastContainer } from './components/ui/ToastContainer';
import { CommandPalette } from './components/ui/CommandPalette';
import { OnboardingTourModal } from './components/ui/OnboardingTourModal';
import { OverviewPage } from './pages/OverviewPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { ComparisonPage } from './pages/ComparisonPage';
import { KeywordsPage } from './pages/KeywordsPage';
import { TitleStudioPage } from './pages/TitleStudioPage';
import { AiAnalystPage } from './pages/AiAnalystPage';
import { DatasetExplorerPage } from './pages/DatasetExplorerPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

const SHORTCUT_PAGES: PageId[] = [
  'overview',
  'analytics',
  'comparison',
  'keywords',
  'title-studio',
  'ai-analyst',
  'dataset-explorer',
  'reports',
  'settings',
];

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
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [titleStudioInitialTab, setTitleStudioInitialTab] = useState<
    'editor' | 'visual-lab' | 'readiness' | 'generators' | 'pipeline' | 'lab'
  >('editor');

  const handleNavigateToStudioTab = useCallback(
    (tab: 'editor' | 'visual-lab' | 'readiness' | 'generators' | 'pipeline' | 'lab') => {
      setTitleStudioInitialTab(tab);
      setActivePage('title-studio');
    },
    [],
  );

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

  // Title Studio, Scoring, Collections & Keyword Stop Words
  const [draftTitle, setDraftTitle] = useState<string>(
    'How I Analyzed 40,739 YouTube Video Titles in Python',
  );
  const [variations, setVariations] = useState<TitleVariation[]>(() =>
    loadVariations(),
  );
  const [history, setHistory] = useState<TitleHistoryEntry[]>(() =>
    loadTitleHistory(),
  );
  const [collections, setCollections] = useState<SavedTitleCollection[]>(() =>
    loadTitleCollections(),
  );
  const [scoringWeights, setScoringWeights] = useState<TitleScoringWeights>(() =>
    loadScoringWeights(),
  );
  const [customStopWords, setCustomStopWords] = useState<string[]>(() =>
    loadCustomStopWords(),
  );
  const [disabledDefaultStopWords, setDisabledDefaultStopWords] = useState<string[]>(
    () => loadDisabledDefaultStopWords(),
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

  // Hydrate large custom datasets from IndexedDB on mount
  useEffect(() => {
    let active = true;
    loadCustomDatasetsFromIdb().then((idbItems) => {
      if (!active || !idbItems || idbItems.length === 0) return;
      setCustomDatasets((prev) => {
        const mergedMap = new Map<string, DatasetEntry>();
        for (const item of idbItems) mergedMap.set(item.id, item);
        for (const item of prev) {
          if (!mergedMap.has(item.id)) mergedMap.set(item.id, item);
        }
        return Array.from(mergedMap.values());
      });
      const preferred = loadSettings().defaultDatasetId;
      if (idbItems.some((d) => d.id === preferred)) {
        setActiveDatasetId(preferred);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Global keyboard shortcuts (Cmd/Ctrl+K palette, Alt+1..9 page switch)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      const isEditing =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (e.target as HTMLElement | null)?.isContentEditable;

      if (e.altKey && !e.ctrlKey && !e.metaKey && !isEditing) {
        const num = Number(e.key);
        if (num >= 1 && num <= SHORTCUT_PAGES.length) {
          e.preventDefault();
          setActivePage(SHORTCUT_PAGES[num - 1]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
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
      const withBackend: DatasetEntry = { ...entry, storageBackend: 'indexeddb' };
      setCustomDatasets((prev) => {
        const next = [withBackend, ...prev];
        saveCustomDatasets(next);
        return next;
      });
      setActiveDatasetId(withBackend.id);

      saveDatasetToIdb(withBackend).then((savedIdb) => {
        if (!savedIdb) {
          const fallbackSaved = saveCustomDatasets([withBackend]);
          if (!fallbackSaved) {
            pushToast(
              'info',
              'Dataset loaded in session memory',
              'Browser persistence unavailable; active until page reload.',
            );
          }
        }
      });
    },
    [pushToast],
  );

  const handleUpdateDataset = useCallback(
    (updated: DatasetEntry) => {
      const normalized: DatasetEntry = {
        ...updated,
        updatedAt: new Date().toISOString(),
      };
      setCustomDatasets((prev) => {
        const next = prev.map((d) => (d.id === normalized.id ? normalized : d));
        saveCustomDatasets(next);
        return next;
      });
      saveDatasetToIdb(normalized).then((savedIdb) => {
        if (!savedIdb) {
          saveCustomDatasets([normalized]);
        }
      });
    },
    [],
  );

  const handleRemoveDataset = useCallback(
    (id: string) => {
      setCustomDatasets((prev) => {
        const next = prev.filter((d) => d.id !== id);
        saveCustomDatasets(next);
        return next;
      });
      removeDatasetFromIdb(id);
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
    clearAllDatasetsFromIdb();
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
        availableOutcomeColumns: extracted.availableOutcomeColumns,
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
        {
          id: `var-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ];
      saveVariations(next);
      return next;
    });
  }, []);

  const handleAddVariationsBulk = useCallback(
    (titles: string[]) => {
      const existing = new Set(variations.map((v) => v.title.toLowerCase()));
      const additions: TitleVariation[] = [];
      const baseTs = Date.now();
      const iso = new Date().toISOString();
      titles.forEach((raw, idx) => {
        const clean = raw.trim();
        if (!clean || existing.has(clean.toLowerCase())) return;
        existing.add(clean.toLowerCase());
        additions.push({
          id: `var-${baseTs}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          title: clean,
          createdAt: iso,
        });
      });
      if (additions.length === 0) return 0;
      setVariations((prev) => {
        const prevSet = new Set(prev.map((v) => v.title.toLowerCase()));
        const uniqueNew = additions.filter((a) => !prevSet.has(a.title.toLowerCase()));
        if (uniqueNew.length === 0) return prev;
        const next = [...uniqueNew, ...prev];
        saveVariations(next);
        return next;
      });
      return additions.length;
    },
    [variations],
  );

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
        const next = [entry, ...prev.filter((h) => h.title !== trimmed)].slice(0, 60);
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

  // Saved Title Collections
  const handleCreateCollection = useCallback(
    (name: string, description: string, initialTitles: string[] = []) => {
      const now = new Date().toISOString();
      const entry: SavedTitleCollection = {
        id: `col-${Date.now()}`,
        name,
        description,
        titles: initialTitles,
        createdAt: now,
        updatedAt: now,
      };
      setCollections((prev) => {
        const next = [entry, ...prev];
        saveTitleCollections(next);
        return next;
      });
    },
    [],
  );

  const handleAddTitleToCollection = useCallback(
    (collectionId: string, title: string) => {
      setCollections((prev) => {
        const next = prev.map((c) => {
          if (c.id !== collectionId) return c;
          if (c.titles.includes(title)) return c;
          return {
            ...c,
            titles: [title, ...c.titles],
            updatedAt: new Date().toISOString(),
          };
        });
        saveTitleCollections(next);
        return next;
      });
    },
    [],
  );

  const handleRemoveCollection = useCallback((collectionId: string) => {
    setCollections((prev) => {
      const next = prev.filter((c) => c.id !== collectionId);
      saveTitleCollections(next);
      return next;
    });
  }, []);

  const handleUpdateScoringWeights = useCallback((weights: TitleScoringWeights) => {
    setScoringWeights(weights);
    saveScoringWeights(weights);
  }, []);

  // Stop-word handlers
  const handleAddCustomStopWord = useCallback((word: string) => {
    const clean = word.trim().toLowerCase();
    if (!clean) return;
    setCustomStopWords((prev) => {
      if (prev.includes(clean)) return prev;
      const next = [clean, ...prev];
      saveCustomStopWords(next);
      return next;
    });
  }, []);

  const handleRemoveCustomStopWord = useCallback((word: string) => {
    setCustomStopWords((prev) => {
      const next = prev.filter((w) => w !== word);
      saveCustomStopWords(next);
      return next;
    });
  }, []);

  const handleToggleDefaultStopWord = useCallback((word: string) => {
    setDisabledDefaultStopWords((prev) => {
      const next = prev.includes(word)
        ? prev.filter((w) => w !== word)
        : [...prev, word];
      saveDisabledDefaultStopWords(next);
      return next;
    });
  }, []);

  const handleResetStopWords = useCallback(() => {
    setCustomStopWords([]);
    setDisabledDefaultStopWords([]);
    saveCustomStopWords([]);
    saveDisabledDefaultStopWords([]);
  }, []);

  const handleExportWorkspaceBackup = useCallback(() => {
    const metricSnapshots = loadMetricSnapshots();
    const abExperiments = loadAbExperiments();
    const brandVoiceRules = loadBrandVoiceRules();
    const analyticsPresets = loadAnalyticsPresets();
    const explorerPresets = loadExplorerPresets();
    const thumbnailDrafts = loadThumbnailDrafts();
    const trackedChannels = loadTrackedChannels();
    const pipelineItems = loadPipelineItems();

    const filename = exportWorkspaceBackupFile({
      settings,
      percentiles,
      scoringWeights,
      customStopWords,
      disabledDefaultStopWords,
      variations,
      history,
      collections,
      customDatasets,
      metricSnapshots,
      abExperiments,
      brandVoiceRules,
      analyticsPresets,
      explorerPresets,
      thumbnailDrafts,
      trackedChannels,
      pipelineItems,
    });
    pushToast(
      'success',
      'Exported Workspace Backup JSON',
      `${filename} (${customDatasets.length} custom datasets, ${trackedChannels.length} channels, ${pipelineItems.length} pipeline cards, ${abExperiments.length} A/B logs)`,
    );
  }, [
    settings,
    percentiles,
    scoringWeights,
    customStopWords,
    disabledDefaultStopWords,
    variations,
    history,
    collections,
    customDatasets,
    pushToast,
  ]);

  const handleRestoreWorkspaceBackup = useCallback(
    async (backup: WorkspaceBackupPayload) => {
      // Persist settings, preferences, weights, stop words, variations, history, collections
      setSettings(backup.settings);
      saveSettings(backup.settings);
      setBinCount(backup.settings.defaultBinCount);
      setShowKde(backup.settings.defaultShowKde);
      setShowMarkers(backup.settings.defaultShowMarkers);

      setPercentiles(backup.percentiles);

      setScoringWeights(backup.scoringWeights);
      saveScoringWeights(backup.scoringWeights);

      setCustomStopWords(backup.customStopWords);
      saveCustomStopWords(backup.customStopWords);

      setDisabledDefaultStopWords(backup.disabledDefaultStopWords);
      saveDisabledDefaultStopWords(backup.disabledDefaultStopWords);

      setVariations(backup.variations);
      saveVariations(backup.variations);

      setHistory(backup.history);
      saveTitleHistory(backup.history);

      setCollections(backup.collections);
      saveTitleCollections(backup.collections);

      if (backup.metricSnapshots !== undefined) {
        saveMetricSnapshots(backup.metricSnapshots);
      }
      if (backup.abExperiments !== undefined) {
        saveAbExperiments(backup.abExperiments);
      }
      if (backup.brandVoiceRules !== undefined) {
        saveBrandVoiceRules(backup.brandVoiceRules);
      }
      if (backup.analyticsPresets !== undefined) {
        saveAnalyticsPresets(backup.analyticsPresets);
      }
      if (backup.explorerPresets !== undefined) {
        saveExplorerPresets(backup.explorerPresets);
      }
      if (backup.thumbnailDrafts !== undefined) {
        saveThumbnailDrafts(backup.thumbnailDrafts);
      }
      if (backup.trackedChannels !== undefined) {
        saveTrackedChannels(backup.trackedChannels);
      }
      if (backup.pipelineItems !== undefined) {
        savePipelineItems(backup.pipelineItems);
      }

      // Replace custom datasets in IndexedDB + fallback localStorage
      await clearAllDatasetsFromIdb();
      for (const ds of backup.customDatasets) {
        await saveDatasetToIdb(ds);
      }
      setCustomDatasets(backup.customDatasets);
      saveCustomDatasets(backup.customDatasets);

      const allAfterRestore = [...builtInDatasets, ...backup.customDatasets];
      const nextActiveId = allAfterRestore.some((d) => d.id === backup.settings.defaultDatasetId)
        ? backup.settings.defaultDatasetId
        : allAfterRestore[0].id;
      setActiveDatasetId(nextActiveId);

      pushToast(
        'success',
        'Workspace Restored from Backup',
        `${backup.customDatasets.length} custom datasets, ${backup.variations.length} variations, ${backup.metricSnapshots?.length ?? 0} snapshots, and ${backup.abExperiments?.length ?? 0} A/B logs loaded.`,
      );
    },
    [builtInDatasets, pushToast],
  );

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
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenTour={() => setTourOpen(true)}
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
              onSendTitleToStudio={setDraftTitle}
              onNavigate={setActivePage}
              onNavigateToStudioTab={handleNavigateToStudioTab}
              onOpenTour={() => setTourOpen(true)}
            />
          )}

          {activePage === 'analytics' && (
            <AnalyticsPage
              dataset={activeDataset}
              datasets={datasets}
              onSelectDataset={setActiveDatasetId}
              onUpdateDataset={handleUpdateDataset}
              percentiles={percentiles}
              onPercentilesChange={setPercentiles}
              binCount={binCount}
              onBinCountChange={setBinCount}
              showKde={showKde}
              onToggleKde={() => setShowKde((v) => !v)}
              showMarkers={showMarkers}
              onToggleMarkers={() => setShowMarkers((v) => !v)}
              onSendTitleToStudio={setDraftTitle}
              onNavigate={setActivePage}
              onNotify={pushToast}
            />
          )}

          {activePage === 'comparison' && (
            <ComparisonPage
              datasets={datasets}
              activeDatasetId={activeDataset.id}
              percentiles={percentiles}
              customStopWords={customStopWords}
              disabledDefaultStopWords={disabledDefaultStopWords}
              onAddDataset={handleAddDataset}
              onUpdateDataset={handleUpdateDataset}
              onSendTopicToStudio={(term) =>
                setDraftTitle(`How ${term} Works in Real Creator Workflows (2025 Guide)`)
              }
              onNavigate={setActivePage}
              onNotify={pushToast}
            />
          )}

          {activePage === 'keywords' && (
            <KeywordsPage
              dataset={activeDataset}
              datasets={datasets}
              onSelectDataset={setActiveDatasetId}
              customStopWords={customStopWords}
              disabledDefaultStopWords={disabledDefaultStopWords}
              onAddCustomStopWord={handleAddCustomStopWord}
              onRemoveCustomStopWord={handleRemoveCustomStopWord}
              onToggleDefaultStopWord={handleToggleDefaultStopWord}
              onResetStopWords={handleResetStopWords}
              onSendTitleToStudio={setDraftTitle}
              onNavigate={setActivePage}
              onNotify={pushToast}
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
              onAddVariationsBulk={handleAddVariationsBulk}
              onRemoveVariation={handleRemoveVariation}
              history={history}
              onSaveToHistory={handleSaveToHistory}
              onClearHistory={handleClearHistory}
              collections={collections}
              onCreateCollection={handleCreateCollection}
              onAddTitleToCollection={handleAddTitleToCollection}
              onRemoveCollection={handleRemoveCollection}
              scoringWeights={scoringWeights}
              onUpdateScoringWeights={handleUpdateScoringWeights}
              customStopWords={customStopWords}
              disabledDefaultStopWords={disabledDefaultStopWords}
              initialTab={titleStudioInitialTab}
              onNotify={(title, desc) => pushToast('success', title, desc)}
            />
          )}

          {activePage === 'ai-analyst' && (
            <AiAnalystPage
              dataset={activeDataset}
              datasets={datasets}
              stats={activeStats}
              customStopWords={customStopWords}
              disabledDefaultStopWords={disabledDefaultStopWords}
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
              onUpdateDataset={handleUpdateDataset}
              onRemoveDataset={handleRemoveDataset}
              onSendTitleToStudio={setDraftTitle}
              onNavigate={setActivePage}
              onNotify={pushToast}
            />
          )}

          {activePage === 'reports' && (
            <ReportsPage
              dataset={activeDataset}
              datasets={datasets}
              stats={activeStats}
              binCount={binCount}
              variations={variations}
              scoringWeights={scoringWeights}
              customStopWords={customStopWords}
              disabledDefaultStopWords={disabledDefaultStopWords}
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
              variationCount={variations.length}
              collectionCount={collections.length}
              historyCount={history.length}
              onClearCustomDatasets={handleClearCustomDatasets}
              onClearHistory={handleClearHistory}
              onExportWorkspace={handleExportWorkspaceBackup}
              onRestoreWorkspace={handleRestoreWorkspaceBackup}
              onNotify={pushToast}
            />
          )}
        </main>
      </div>

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        datasets={datasets}
        activeDatasetId={activeDataset.id}
        resolvedTheme={resolvedTheme}
        onNavigate={setActivePage}
        onSelectDataset={setActiveDatasetId}
        onToggleTheme={() =>
          handleUpdateSettings({
            theme: resolvedTheme === 'dark' ? 'light' : 'dark',
          })
        }
        onTriggerCsvUpload={() => quickCsvInputRef.current?.click()}
      />

      <OnboardingTourModal
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        onNavigate={setActivePage}
        onTrySampleWorkflow={() => {
          const sampleTitle = '7 Packaging Mistakes Killing Good YouTube Videos';
          const altTitle = 'Why Great Videos Flop (7 Packaging Fixes)';
          setDraftTitle(sampleTitle);
          handleAddVariationsBulk([sampleTitle, altTitle]);
          const existingPipeline = loadPipelineItems();
          if (existingPipeline.length === 0) {
            const now = new Date().toISOString();
            savePipelineItems([
              {
                id: `pipe-sample-${Date.now()}`,
                topic: 'YouTube Packaging Fixes',
                titleDraft: sampleTitle,
                altTitleDraft: altTitle,
                targetSlot: 'Thu 15:00 UTC',
                stage: 'ready',
                readabilityScore: 86,
                createdAt: now,
                updatedAt: now,
              },
            ]);
          }
          setActivePage('title-studio');
          pushToast(
            'success',
            'Sample Creator Workflow Loaded',
            'Loaded a sample title pair into Title Studio & Packaging Pipeline.',
          );
        }}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
