import React, { useMemo, useState } from 'react';
import {
  Download,
  Filter,
  Hash,
  PenTool,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { DatasetEntry, PageId } from '../types/analysis';
import {
  DEFAULT_STOP_WORDS,
  analyzeKeywordIntelligence,
} from '../lib/keywordIntelligence';
import { exportKeywordsCsv } from '../lib/exportUtils';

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
  const [selectedKeyword, setSelectedKeyword] = useState<string | null>(null);
  const [stopWordInput, setStopWordInput] = useState('');
  const [showStopWordManager, setShowStopWordManager] = useState(false);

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

  const matchingTitles = useMemo(() => {
    if (!selectedKeyword) return [];
    const q = selectedKeyword.toLowerCase();
    return dataset.records
      .filter((r) => r.title.toLowerCase().includes(q))
      .slice(0, 20);
  }, [dataset.records, selectedKeyword]);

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

  const maxUnigramCount = intel.unigrams[0]?.count ?? 1;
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

          <div className="mt-4 space-y-2.5">
            {activeNgramTab === 'unigrams' &&
              (intel.unigrams.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No matching keywords found with current filters.
                </p>
              ) : (
                intel.unigrams.slice(0, 18).map((u) => {
                  const pctWidth = Math.max(4, (u.count / maxUnigramCount) * 100);
                  const active = selectedKeyword === u.term;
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
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {u.term}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {u.count} hits · {u.documentPct.toFixed(1)}% of titles · avg{' '}
                          {u.avgTitleLength.toFixed(0)} ch
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-500"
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
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-100 dark:border-slate-800/80">
              Common Title Patterns
            </h2>
            <div className="mt-4 space-y-3">
              {intel.patterns.map((p) => (
                <div key={p.id} className="text-xs">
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
                </div>
              ))}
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

      {/* Matching Titles Preview for Clicked Keyword */}
      {selectedKeyword && (
        <section className="surface-card rounded-xl p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Titles Matching “{selectedKeyword}” ({matchingTitles.length} shown)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setSelectedKeyword(null)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/70">
            {matchingTitles.map((rec) => (
              <div
                key={rec.id}
                className="py-2.5 flex items-center justify-between gap-4 text-xs"
              >
                <span className="text-slate-800 dark:text-slate-200 truncate">
                  {rec.title}
                </span>
                <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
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
    </div>
  );
};
