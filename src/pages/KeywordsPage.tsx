import React, { useMemo, useState } from 'react';
import {
  Download,
  Filter,
  GitCompare,
  Hash,
  PenTool,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { DatasetEntry, PageId } from '../types/analysis';
import {
  DEFAULT_STOP_WORDS,
  analyzeKeywordIntelligence,
  analyzeKeywordTrends,
  compareKeywordSets,
  doesTitleMatchPattern,
} from '../lib/keywordIntelligence';
import { formatOutcomeCompact } from '../lib/outcomeCorrelation';
import { formatPValue } from '../lib/twoSampleTests';
import { exportKeywordsCsv } from '../lib/exportUtils';
import { KeywordDeepDiveSection } from '../components/keywords/KeywordDeepDiveSection';

interface KeywordsPageProps {
  dataset: DatasetEntry;
  datasets: DatasetEntry[];
  onSelectDataset: (id: string) => void;
  customStopWords: string[];
  disabledDefaultStopWords: string[];
  onAddCustomStopWord: (word: string) => void;
  onRemoveCustomStopWord: (word: string) => void;
  onToggleDefaultStopWord: (word: string) => void;
  onResetStopWords: () => void;
  onSendTitleToStudio: (title: string) => void;
  onNavigate: (page: PageId) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const KeywordsPage: React.FC<KeywordsPageProps> = ({
  dataset,
  datasets,
  onSelectDataset,
  customStopWords,
  disabledDefaultStopWords,
  onAddCustomStopWord,
  onRemoveCustomStopWord,
  onToggleDefaultStopWord,
  onResetStopWords,
  onSendTitleToStudio,
  onNavigate,
  onNotify,
}) => {
  const [searchFilter, setSearchFilter] = useState('');
  const [minWordLen, setMinWordLen] = useState(2);
  const [maxWordLen, setMaxWordLen] = useState(24);
  const [activeNgramTab, setActiveNgramTab] = useState<'unigrams' | 'bigrams' | 'trigrams'>('unigrams');
  const [keywordSort, setKeywordSort] = useState<'frequency' | 'avgOutcome' | 'medianOutcome'>('frequency');
  const [compareDatasetId, setCompareDatasetId] = useState<string>('');
  const [selectedKeyword, setSelectedKeyword] = useState<string | null>(null);
  const [selectedPatternId, setSelectedPatternId] = useState<string | null>(null);
  const [stopWordInput, setStopWordInput] = useState('');
  const [showStopWordManager, setShowStopWordManager] = useState(false);

  const outcomeLabel = dataset.quality.outcomeColumn || 'views';

  const intel = useMemo(
    () =>
      analyzeKeywordIntelligence(
        dataset.records,
        customStopWords,
        disabledDefaultStopWords,
        {
          minWordLength: minWordLen,
          maxWordLength: maxWordLen,
          searchFilter,
        },
      ),
    [
      dataset.records,
      customStopWords,
      disabledDefaultStopWords,
      minWordLen,
      maxWordLen,
      searchFilter,
    ],
  );

  const hasOutcomeData = useMemo(
    () => intel.unigrams.some((u) => u.outcomeCount > 0 && u.avgOutcome !== null),
    [intel.unigrams],
  );

  const effectiveSort = hasOutcomeData ? keywordSort : 'frequency';

  const sortedUnigrams = useMemo(() => {
    const items = [...intel.unigrams];
    if (effectiveSort === 'avgOutcome') {
      return items
        .filter((u) => u.avgOutcome !== null && u.outcomeCount > 0)
        .sort((a, b) => (b.avgOutcome ?? 0) - (a.avgOutcome ?? 0) || b.outcomeCount - a.outcomeCount);
    }
    if (effectiveSort === 'medianOutcome') {
      return items
        .filter((u) => u.medianOutcome !== null && u.outcomeCount > 0)
        .sort(
          (a, b) =>
            (b.medianOutcome ?? 0) - (a.medianOutcome ?? 0) || b.outcomeCount - a.outcomeCount,
        );
    }
    return items.sort((a, b) => b.count - a.count || b.documentCount - a.documentCount);
  }, [intel.unigrams, effectiveSort]);

  const comparableTextDatasets = useMemo(
    () => datasets.filter((d) => d.id !== dataset.id && d.records.length > 0),
    [datasets, dataset.id],
  );

  const resolvedCompareDataset = useMemo(() => {
    if (comparableTextDatasets.length === 0) return null;
    return (
      comparableTextDatasets.find((d) => d.id === compareDatasetId) ??
      comparableTextDatasets[0]
    );
  }, [comparableTextDatasets, compareDatasetId]);

  const compareIntel = useMemo(() => {
    if (!resolvedCompareDataset) return null;
    return analyzeKeywordIntelligence(
      resolvedCompareDataset.records,
      customStopWords,
      disabledDefaultStopWords,
      {
        minWordLength: minWordLen,
        maxWordLength: maxWordLen,
      },
    );
  }, [
    resolvedCompareDataset,
    customStopWords,
    disabledDefaultStopWords,
    minWordLen,
    maxWordLen,
  ]);

  const keywordDiff = useMemo(() => {
    if (!compareIntel) return null;
    return compareKeywordSets(intel, compareIntel);
  }, [intel, compareIntel]);

  const keywordTrends = useMemo(
    () =>
      analyzeKeywordTrends(
        dataset.records,
        customStopWords,
        disabledDefaultStopWords,
        {
          minWordLength: minWordLen,
          maxWordLength: maxWordLen,
        },
      ),
    [dataset.records, customStopWords, disabledDefaultStopWords, minWordLen, maxWordLen],
  );

  const selectedPatternMeta = useMemo(
    () => (selectedPatternId ? intel.patterns.find((p) => p.id === selectedPatternId) ?? null : null),
    [intel.patterns, selectedPatternId],
  );

  const matchingTitlesResult = useMemo(() => {
    if (selectedPatternId) {
      const all = dataset.records.filter((r) => doesTitleMatchPattern(selectedPatternId, r.title));
      return { total: all.length, shown: all.slice(0, 25) };
    }
    if (!selectedKeyword) return { total: 0, shown: [] };
    const q = selectedKeyword.toLowerCase();
    const all = dataset.records.filter((r) => r.title.toLowerCase().includes(q));
    return { total: all.length, shown: all.slice(0, 25) };
  }, [dataset.records, selectedKeyword, selectedPatternId]);

  const selectKeywordDrill = (term: string | null) => {
    setSelectedPatternId(null);
    setSelectedKeyword(term);
  };

  const selectPatternDrill = (patternId: string | null) => {
    setSelectedKeyword(null);
    setSelectedPatternId((prev) => (prev === patternId ? null : patternId));
  };

  const handleAddStopWordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = stopWordInput.trim().toLowerCase();
    if (!cleaned) return;
    onAddCustomStopWord(cleaned);
    setStopWordInput('');
    onNotify('success', `Added "${cleaned}" to stop words`);
  };

  const sampleTextDatasets = datasets.filter((d) => d.records.length > 0);

  if (dataset.records.length === 0) {
    return (
      <div className="space-y-6">
        <section className="surface-card rounded-xl p-8 text-center max-w-2xl mx-auto">
          <Hash className="w-8 h-8 text-indigo-600 dark:text-indigo-400 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
            Keyword Intelligence Requires Title Text Records
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
            The currently selected dataset (<span className="font-medium">{dataset.name}</span>)
            stores reconstructed numeric length observations only (no raw text strings). Switch to
            a dataset containing real titles or import a CSV to analyze word frequencies, bigrams,
            trigrams, and patterns.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {sampleTextDatasets.map((ds) => (
              <button
                key={ds.id}
                type="button"
                onClick={() => onSelectDataset(ds.id)}
                className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
              >
                Switch to {ds.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onNavigate('dataset-explorer')}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Import CSV Dataset
            </button>
          </div>
        </section>
      </div>
    );
  }

  const maxUnigramMetric =
    sortedUnigrams.length === 0
      ? 1
      : effectiveSort === 'avgOutcome'
        ? Math.max(1, sortedUnigrams[0].avgOutcome ?? 1)
        : effectiveSort === 'medianOutcome'
          ? Math.max(1, sortedUnigrams[0].medianOutcome ?? 1)
          : Math.max(1, sortedUnigrams[0].count);
  const maxBigramCount = intel.bigrams[0]?.count ?? 1;
  const maxTrigramCount = intel.trigrams[0]?.count ?? 1;
  const maxWordBucketPct = Math.max(
    ...intel.wordLengthDistribution.map((b) => b.pct),
    1,
  );

  return (
    <div className="space-y-6">
      {/* Controls & Filtering Bar */}
      <section className="surface-card rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Keyword &amp; Pattern Intelligence
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Analyzed {intel.totalTitlesAnalyzed.toLocaleString()} titles ·{' '}
              {intel.totalTokens.toLocaleString()} total tokens ·{' '}
              {intel.uniqueTokens.toLocaleString()} unique keywords in{' '}
              <span className="font-medium">{dataset.name}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowStopWordManager((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Stop Words ({intel.activeStopWords.length})
            </button>
            <button
              type="button"
              onClick={() => {
                exportKeywordsCsv(dataset, intel);
                onNotify('success', 'Exported Keyword Intelligence CSV');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Keywords CSV
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter titles containing keyword..."
              aria-label="Filter keyword intelligence by title substring"
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <Filter className="w-3.5 h-3.5" />
            <span>Word length:</span>
            <input
              type="number"
              min={1}
              max={maxWordLen}
              value={minWordLen}
              onChange={(e) => setMinWordLen(Math.max(1, Number(e.target.value)))}
              aria-label="Minimum word length"
              className="w-14 px-2 py-1 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <span>to</span>
            <input
              type="number"
              min={minWordLen}
              max={40}
              value={maxWordLen}
              onChange={(e) => setMaxWordLen(Math.max(minWordLen, Number(e.target.value)))}
              aria-label="Maximum word length"
              className="w-14 px-2 py-1 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </label>
        </div>

        {/* Stop-word manager */}
        {showStopWordManager && (
          <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800/80 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Stop-Word Management
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Exclude filler words from unigram rankings or click default words to toggle them.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onResetStopWords();
                  onNotify('info', 'Stop words reset to defaults');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Stop Words
              </button>
            </div>

            <form onSubmit={handleAddStopWordSubmit} className="flex items-center gap-2 max-w-sm">
              <input
                type="text"
                value={stopWordInput}
                onChange={(e) => setStopWordInput(e.target.value)}
                placeholder="Add custom stop word (e.g. official)..."
                className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </form>

            {customStopWords.length > 0 && (
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Custom Excluded Words
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {customStopWords.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onRemoveCustomStopWord(w)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 cursor-pointer"
                    >
                      <span>{w}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Default Stop Words (click to toggle on/off)
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {DEFAULT_STOP_WORDS.slice(0, 65).map((w) => {
                  const isDisabled = disabledDefaultStopWords.includes(w);
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onToggleDefaultStopWord(w)}
                      className={`px-2 py-0.5 text-[11px] font-mono rounded border cursor-pointer transition-colors ${
                        isDisabled
                          ? 'border-slate-200 dark:border-slate-800 text-slate-400 line-through'
                          : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {w}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Main Grid: N-Gram Frequency Charts + Word Length & Patterns */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Interactive Frequency Chart (Unigrams / Bigrams / Trigrams) */}
        <section className="xl:col-span-7 surface-card rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Frequency Analysis
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Click any keyword or phrase to inspect matching dataset titles.
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 text-xs">
              {(
                [
                  { id: 'unigrams', label: 'Words' },
                  { id: 'bigrams', label: '2-Word Phrases' },
                  { id: 'trigrams', label: '3-Word Phrases' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveNgramTab(tab.id)}
                  className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    activeNgramTab === tab.id
                      ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {activeNgramTab === 'unigrams' && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setKeywordSort('frequency')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    effectiveSort === 'frequency'
                      ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Frequency
                </button>
                <button
                  type="button"
                  disabled={!hasOutcomeData}
                  onClick={() => setKeywordSort('avgOutcome')}
                  title={
                    hasOutcomeData
                      ? `Rank keywords by mean ${outcomeLabel}`
                      : 'Import a CSV with a numeric views/outcome column to rank by average outcome'
                  }
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                    effectiveSort === 'avgOutcome'
                      ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Avg Outcome
                </button>
                <button
                  type="button"
                  disabled={!hasOutcomeData}
                  onClick={() => setKeywordSort('medianOutcome')}
                  title={
                    hasOutcomeData
                      ? `Rank keywords by median ${outcomeLabel}`
                      : 'Import a CSV with a numeric views/outcome column to rank by median outcome'
                  }
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                    effectiveSort === 'medianOutcome'
                      ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Median Outcome
                </button>
              </div>
              {hasOutcomeData ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                  <TrendingUp className="w-3 h-3" />
                  Outcome metric: <span className="font-mono">{outcomeLabel}</span> (descriptive, not causal)
                </span>
              ) : (
                <span className="text-[11px] text-slate-400">
                  Outcome rankings unlock when a numeric views/likes column is mapped
                </span>
              )}
            </div>
          )}

          <div className="mt-4 space-y-2.5">
            {activeNgramTab === 'unigrams' &&
              (sortedUnigrams.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No matching keywords found with current filters.
                </p>
              ) : (
                sortedUnigrams.slice(0, 18).map((u) => {
                  const activeMetric =
                    effectiveSort === 'avgOutcome'
                      ? u.avgOutcome ?? 0
                      : effectiveSort === 'medianOutcome'
                        ? u.medianOutcome ?? 0
                        : u.count;
                  const pctWidth = Math.max(4, (activeMetric / maxUnigramMetric) * 100);
                  const active = selectedKeyword === u.term;
                  const barGradient =
                    effectiveSort === 'frequency'
                      ? 'from-indigo-600 to-violet-500'
                      : 'from-emerald-600 to-teal-500';
                  return (
                    <button
                      key={u.term}
                      type="button"
                      onClick={() => setSelectedKeyword(active ? null : u.term)}
                      className={`w-full text-left p-2 rounded-lg transition-colors cursor-pointer ${
                        active
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-500/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {u.term}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2">
                          <span>
                            {u.count} hits · {u.documentPct.toFixed(1)}% · avg{' '}
                            {u.avgTitleLength.toFixed(0)} ch
                          </span>
                          {hasOutcomeData && u.avgOutcome !== null && u.medianOutcome !== null && (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                              med {formatOutcomeCompact(u.medianOutcome)} · avg{' '}
                              {formatOutcomeCompact(u.avgOutcome)}
                              {u.outcomeCount !== u.documentCount ? ` (n=${u.outcomeCount})` : ''}
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${barGradient}`}
                          style={{ width: `${pctWidth}%` }}
                        />
                      </div>
                    </button>
                  );
                })
              ))}

            {activeNgramTab === 'bigrams' &&
              (intel.bigrams.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No recurring 2-word phrases found in the current selection.
                </p>
              ) : (
                intel.bigrams.slice(0, 18).map((b) => {
                  const pctWidth = Math.max(4, (b.count / maxBigramCount) * 100);
                  const active = selectedKeyword === b.phrase;
                  return (
                    <button
                      key={b.phrase}
                      type="button"
                      onClick={() => setSelectedKeyword(active ? null : b.phrase)}
                      className={`w-full text-left p-2 rounded-lg transition-colors cursor-pointer ${
                        active
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-500/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {b.phrase}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {b.count} · {b.pct.toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500"
                          style={{ width: `${pctWidth}%` }}
                        />
                      </div>
                    </button>
                  );
                })
              ))}

            {activeNgramTab === 'trigrams' &&
              (intel.trigrams.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No recurring 3-word phrases found in the current selection.
                </p>
              ) : (
                intel.trigrams.slice(0, 18).map((t) => {
                  const pctWidth = Math.max(4, (t.count / maxTrigramCount) * 100);
                  const active = selectedKeyword === t.phrase;
                  return (
                    <button
                      key={t.phrase}
                      type="button"
                      onClick={() => setSelectedKeyword(active ? null : t.phrase)}
                      className={`w-full text-left p-2 rounded-lg transition-colors cursor-pointer ${
                        active
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-500/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {t.phrase}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {t.count} · {t.pct.toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500"
                          style={{ width: `${pctWidth}%` }}
                        />
                      </div>
                    </button>
                  );
                })
              ))}
          </div>
        </section>

        {/* Right Column: Common Title Patterns + Word-Length Distribution */}
        <div className="xl:col-span-5 space-y-6">
          {/* Common Title Patterns */}
          <section className="surface-card rounded-xl p-6">
            <div className="pb-3 border-b border-slate-100 dark:border-slate-800/80">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Common Title Patterns
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Click any pattern to inspect matching dataset titles.
              </p>
            </div>
            <div className="mt-4 space-y-2.5">
              {intel.patterns.map((p) => {
                const isActive = selectedPatternId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={p.count === 0}
                    onClick={() => selectPatternDrill(p.id)}
                    className={`w-full text-left p-2.5 rounded-lg transition-colors text-xs ${
                      p.count === 0
                        ? 'opacity-60 cursor-default'
                        : isActive
                          ? 'bg-indigo-50/80 dark:bg-indigo-950/45 ring-1 ring-indigo-500/40 cursor-pointer'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {p.label}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {p.count.toLocaleString()} ({p.pct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-500"
                        style={{ width: `${Math.min(100, Math.max(2, p.pct))}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {p.description}
                      {p.count > 0 ? ` · Mean ${p.meanLength.toFixed(1)} chars` : ''}
                    </p>
                    {hasOutcomeData && p.withMedianOutcome !== null && p.withoutMedianOutcome !== null && (
                      <p className="text-[11px] font-mono tabular-nums mt-0.5 text-slate-600 dark:text-slate-300">
                        With med {formatOutcomeCompact(p.withMedianOutcome)} vs. without{' '}
                        {formatOutcomeCompact(p.withoutMedianOutcome)}
                        {p.medianDiffPct !== null && (
                          <span
                            className={
                              p.medianDiffPct >= 0
                                ? 'text-emerald-600 dark:text-emerald-400 font-semibold ml-1.5'
                                : 'text-rose-600 dark:text-rose-400 font-semibold ml-1.5'
                            }
                          >
                            ({p.medianDiffPct >= 0 ? '+' : ''}
                            {p.medianDiffPct.toFixed(1)}%)
                          </span>
                        )}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Word-Length Analysis */}
          <section className="surface-card rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-100 dark:border-slate-800/80">
              Word-Length Distribution
            </h2>
            <div className="mt-4 space-y-2.5 text-xs">
              {intel.wordLengthDistribution.map((bucket) => (
                <div key={bucket.label}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {bucket.label}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {bucket.count.toLocaleString()} words ({bucket.pct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-500"
                      style={{
                        width: `${Math.max(2, (bucket.pct / maxWordBucketPct) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Structural Pattern Outcome Impact (With vs. Without) */}
      {hasOutcomeData && intel.patterns.some((p) => p.withOutcomeCount > 0) && (
        <section className="surface-card rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Structural Pattern Outcome Impact ({outcomeLabel})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Median &amp; mean {outcomeLabel} comparing titles with vs. without each structural
                pattern, with two-sided Mann-Whitney U significance. Observational only, not causal.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-3 text-left font-medium">Pattern</th>
                  <th className="py-2.5 px-3 text-right font-medium">With (n)</th>
                  <th className="py-2.5 px-3 text-right font-medium">With Median</th>
                  <th className="py-2.5 px-3 text-right font-medium">Without Median</th>
                  <th className="py-2.5 px-3 text-right font-medium">Median Diff</th>
                  <th className="py-2.5 px-3 text-right font-medium">With Mean</th>
                  <th className="py-2.5 px-3 text-right font-medium">Without Mean</th>
                  <th className="py-2.5 px-3 text-right font-medium">Mean Diff</th>
                  <th className="py-2.5 px-3 text-right font-medium">MWU p-value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                {intel.patterns.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-3 font-sans font-medium text-slate-900 dark:text-slate-100">
                      {p.label}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-600 dark:text-slate-300">
                      {p.withOutcomeCount.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                      {p.withMedianOutcome !== null ? formatOutcomeCompact(p.withMedianOutcome) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-600 dark:text-slate-400">
                      {p.withoutMedianOutcome !== null
                        ? formatOutcomeCompact(p.withoutMedianOutcome)
                        : '—'}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-semibold ${
                        p.medianDiffPct === null
                          ? 'text-slate-400'
                          : p.medianDiffPct >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {p.medianDiffPct !== null
                        ? `${p.medianDiffPct >= 0 ? '+' : ''}${p.medianDiffPct.toFixed(1)}%`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                      {p.withMeanOutcome !== null ? formatOutcomeCompact(p.withMeanOutcome) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400">
                      {p.withoutMeanOutcome !== null
                        ? formatOutcomeCompact(p.withoutMeanOutcome)
                        : '—'}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right ${
                        p.meanDiffPct === null
                          ? 'text-slate-400'
                          : p.meanDiffPct >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {p.meanDiffPct !== null
                        ? `${p.meanDiffPct >= 0 ? '+' : ''}${p.meanDiffPct.toFixed(1)}%`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-600 dark:text-slate-300">
                      {p.outcomePValue !== null
                        ? formatPValue(p.outcomePValue)
                        : p.withOutcomeCount < 3
                          ? 'n < 3'
                          : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Keyword Diff vs. Another Dataset */}
      {comparableTextDatasets.length > 0 && resolvedCompareDataset && keywordDiff && (
        <section className="surface-card rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Keyword Diff vs. Another Dataset
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Compare title-share % of keywords between{' '}
                <span className="font-medium text-slate-700 dark:text-slate-200">{dataset.name}</span>{' '}
                and a second text dataset.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>Compare with:</span>
              <select
                value={resolvedCompareDataset.id}
                onChange={(e) => setCompareDatasetId(e.target.value)}
                aria-label="Select comparison dataset for keyword diff"
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {comparableTextDatasets.map((ds) => (
                  <option key={ds.id} value={ds.id}>
                    {ds.name} ({ds.records.length.toLocaleString()} titles)
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
            {/* Shared Keywords with Delta */}
            <div>
              <h3 className="font-semibold text-slate-800 dark:text-slate-200 mb-2.5">
                Shared Keywords (Share % Delta)
              </h3>
              {keywordDiff.shared.length === 0 ? (
                <p className="text-slate-500 py-4">
                  No overlapping keywords found between the top terms of these two datasets.
                </p>
              ) : (
                <div className="space-y-2">
                  {keywordDiff.shared.slice(0, 12).map((row) => {
                    const maxDelta = Math.max(
                      ...keywordDiff.shared.slice(0, 12).map((r) => Math.abs(r.deltaPct)),
                      1,
                    );
                    const widthPct = Math.max(6, (Math.abs(row.deltaPct) / maxDelta) * 100);
                    const higherInPrimary = row.deltaPct >= 0;
                    return (
                      <button
                        key={row.term}
                        type="button"
                        onClick={() => setSelectedKeyword(row.term)}
                        className="w-full text-left p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {row.term}
                          </span>
                          <span
                            className={`font-mono tabular-nums font-medium ${
                              higherInPrimary
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {higherInPrimary ? '+' : ''}
                            {row.deltaPct.toFixed(1)} pp
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              higherInPrimary ? 'bg-indigo-500' : 'bg-amber-500'
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                        <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-slate-500">
                          <span>Active: {row.primaryPct.toFixed(1)}%</span>
                          <span>Compare: {row.secondaryPct.toFixed(1)}%</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Unique to Active */}
            <div>
              <h3 className="font-semibold text-slate-800 dark:text-slate-200 mb-2.5">
                Unique to Active ({keywordDiff.onlyInPrimary.length})
              </h3>
              {keywordDiff.onlyInPrimary.length === 0 ? (
                <p className="text-slate-500 py-4">Every top keyword also appears in the comparison dataset.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {keywordDiff.onlyInPrimary.slice(0, 20).map((item) => (
                    <button
                      key={item.term}
                      type="button"
                      onClick={() => setSelectedKeyword(item.term)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 font-mono text-[11px] cursor-pointer hover:border-indigo-400"
                    >
                      <span>{item.term}</span>
                      <span className="text-indigo-500 dark:text-indigo-400">
                        {item.documentPct.toFixed(0)}%
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Unique to Comparison */}
            <div>
              <h3 className="font-semibold text-slate-800 dark:text-slate-200 mb-2.5">
                Unique to {resolvedCompareDataset.name} ({keywordDiff.onlyInSecondary.length})
              </h3>
              {keywordDiff.onlyInSecondary.length === 0 ? (
                <p className="text-slate-500 py-4">Every top comparison keyword also appears in the active dataset.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {keywordDiff.onlyInSecondary.slice(0, 20).map((item) => (
                    <span
                      key={item.term}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 font-mono text-[11px]"
                    >
                      <span>{item.term}</span>
                      <span className="text-slate-400">{item.documentPct.toFixed(0)}%</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Rising & Fading Keywords Over Time */}
      {keywordTrends.hasDates && (
        <section className="surface-card rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Rising &amp; Fading Keywords Over Time
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Compares earlier half ({keywordTrends.earlierLabel}, n={keywordTrends.earlierCount.toLocaleString()}) vs. recent half ({keywordTrends.recentLabel}, n={keywordTrends.recentCount.toLocaleString()}) title-share % (threshold ±2.0 pp). Click any term to inspect matching titles.
              </p>
            </div>
          </div>

          {keywordTrends.rising.length === 0 && keywordTrends.fading.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
              No recurring keywords shifted by at least ±2.0 percentage points between the earlier and recent halves of this dataset.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div className="space-y-2.5">
                <h3 className="font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5" />
                  Rising Terms ({keywordTrends.rising.length})
                </h3>
                {keywordTrends.rising.length === 0 ? (
                  <p className="text-slate-500 dark:text-slate-400">No terms rose by ≥ 2.0 pp.</p>
                ) : (
                  <div className="space-y-1.5">
                    {keywordTrends.rising.map((item) => (
                      <button
                        key={item.term}
                        type="button"
                        onClick={() => selectKeywordDrill(item.term)}
                        className="w-full text-left px-3 py-2 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/60 dark:border-emerald-900/50 hover:border-emerald-400 transition-colors cursor-pointer flex items-center justify-between gap-3"
                      >
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {item.term}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] flex items-center gap-2 shrink-0">
                          <span className="text-slate-500 dark:text-slate-400">
                            {item.earlierPct.toFixed(1)}% → {item.recentPct.toFixed(1)}%
                          </span>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            +{item.deltaPp.toFixed(1)} pp
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <h3 className="font-semibold text-rose-700 dark:text-rose-400 inline-flex items-center gap-1.5">
                  <TrendingDown className="w-3.5 h-3.5" />
                  Fading Terms ({keywordTrends.fading.length})
                </h3>
                {keywordTrends.fading.length === 0 ? (
                  <p className="text-slate-500 dark:text-slate-400">No terms fell by ≥ 2.0 pp.</p>
                ) : (
                  <div className="space-y-1.5">
                    {keywordTrends.fading.map((item) => (
                      <button
                        key={item.term}
                        type="button"
                        onClick={() => selectKeywordDrill(item.term)}
                        className="w-full text-left px-3 py-2 rounded-lg bg-rose-50/50 dark:bg-rose-950/25 border border-rose-200/60 dark:border-rose-900/50 hover:border-rose-400 transition-colors cursor-pointer flex items-center justify-between gap-3"
                      >
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {item.term}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] flex items-center gap-2 shrink-0">
                          <span className="text-slate-500 dark:text-slate-400">
                            {item.earlierPct.toFixed(1)}% → {item.recentPct.toFixed(1)}%
                          </span>
                          <span className="font-semibold text-rose-700 dark:text-rose-400">
                            {item.deltaPp.toFixed(1)} pp
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Matching Titles Preview for Clicked Keyword or Structural Pattern */}
      {(selectedKeyword || selectedPatternMeta) && (
        <section className="surface-card rounded-xl p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {selectedPatternMeta
                  ? `Titles Matching Pattern “${selectedPatternMeta.label}”`
                  : `Titles Matching “${selectedKeyword}”`}{' '}
                ({matchingTitlesResult.shown.length} of {matchingTitlesResult.total.toLocaleString()})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedKeyword(null);
                setSelectedPatternId(null);
              }}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/70">
            {matchingTitlesResult.shown.map((rec) => (
              <div
                key={rec.id}
                className="py-2.5 flex items-center justify-between gap-4 text-xs"
              >
                <span className="text-slate-800 dark:text-slate-200 truncate">
                  {rec.title}
                </span>
                <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                  {rec.views !== undefined && (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {formatOutcomeCompact(rec.views)} {outcomeLabel}
                    </span>
                  )}
                  <span className="text-slate-500">{rec.length} ch</span>
                  <button
                    type="button"
                    onClick={() => {
                      onSendTitleToStudio(rec.title);
                      onNavigate('title-studio');
                    }}
                    className="inline-flex items-center gap-1 font-sans font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    <PenTool className="w-3 h-3" />
                    Test
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <KeywordDeepDiveSection
        records={dataset.records}
        outcomeLabel={outcomeLabel}
        topUnigrams={intel.unigrams}
        customStopWords={customStopWords}
        disabledDefaultStopWords={disabledDefaultStopWords}
        onInspectKeyword={(term) => selectKeywordDrill(term)}
        onSendTitleToStudio={onSendTitleToStudio}
        onNavigate={onNavigate}
      />
    </div>
  );
};
