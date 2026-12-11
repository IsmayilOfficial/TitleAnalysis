import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookmarkPlus,
  Check,
  Copy,
  History,
  Info,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  DatasetEntry,
  FullStats,
  TitleHistoryEntry,
  TitleVariation,
} from '../types/analysis';
import { analyzeSingleTitle } from '../lib/titleAnalysis';
import { HistogramChart } from '../components/charts/HistogramChart';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

interface TitleStudioPageProps {
  dataset: DatasetEntry;
  stats: FullStats | null;
  draftTitle: string;
  onDraftTitleChange: (title: string) => void;
  variations: TitleVariation[];
  onAddVariation: (title: string) => void;
  onRemoveVariation: (id: string) => void;
  history: TitleHistoryEntry[];
  onSaveToHistory: (title: string) => void;
  onClearHistory: () => void;
  onNotify: (title: string, description?: string) => void;
}

export const TitleStudioPage: React.FC<TitleStudioPageProps> = ({
  dataset,
  stats,
  draftTitle,
  onDraftTitleChange,
  variations,
  onAddVariation,
  onRemoveVariation,
  history,
  onSaveToHistory,
  onClearHistory,
  onNotify,
}) => {
  const [sortOrder, setSortOrder] = useState<'added' | 'asc' | 'desc' | 'pct'>(
    'added',
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const analysis = useMemo(
    () => analyzeSingleTitle(draftTitle, stats),
    [draftTitle, stats],
  );

  const analyzedVariations = useMemo(() => {
    const mapped = variations.map((v) => ({
      variation: v,
      result: analyzeSingleTitle(v.title, stats),
    }));

    if (sortOrder === 'asc') {
      return [...mapped].sort((a, b) => a.result.charCount - b.result.charCount);
    }
    if (sortOrder === 'desc') {
      return [...mapped].sort((a, b) => b.result.charCount - a.result.charCount);
    }
    if (sortOrder === 'pct') {
      return [...mapped].sort(
        (a, b) =>
          (b.result.percentileRank ?? 0) - (a.result.percentileRank ?? 0),
      );
    }
    return mapped;
  }, [variations, stats, sortOrder]);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      onNotify('Copied to clipboard', text);
      setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      onNotify('Clipboard unavailable', 'Select and copy the title manually.');
    }
  };

  const handleAddCurrentToCompare = () => {
    const trimmed = draftTitle.trim();
    if (!trimmed) return;
    onAddVariation(trimmed);
    onNotify('Added variation to comparison table');
  };

  const handleSaveCurrentHistory = () => {
    const trimmed = draftTitle.trim();
    if (!trimmed) return;
    onSaveToHistory(trimmed);
    onNotify('Saved to title history');
  };

  const gaugePercent = useMemo(() => {
    if (!stats || analysis.charCount === 0) return 0;
    if (stats.max === stats.min) return 50;
    const raw = ((analysis.charCount - stats.min) / (stats.max - stats.min)) * 100;
    return Math.max(0, Math.min(100, raw));
  }, [stats, analysis.charCount]);

  return (
    <div className="space-y-6">
      {/* Main Title Workbench */}
      <section className="surface-card rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800/80">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Title Studio
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Measure structure, character density, and percentile placement
              against <span className="font-medium">{dataset.name}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!draftTitle.trim()}
              onClick={handleSaveCurrentHistory}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Save to History
            </button>
            <button
              type="button"
              disabled={!draftTitle.trim()}
              onClick={handleAddCurrentToCompare}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add to Comparison
            </button>
          </div>
        </div>

        {/* Input */}
        <div className="mt-5">
          <div className="flex items-center justify-between mb-2">
            <label
              htmlFor="studio-title-input"
              className="text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              YouTube Title Draft
            </label>
            {draftTitle.length > 0 && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleCopy(draftTitle, 'draft')}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedId === 'draft' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Copy</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDraftTitleChange('')}
                  className="text-xs text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>
          <input
            id="studio-title-input"
            type="text"
            value={draftTitle}
            onChange={(e) => onDraftTitleChange(e.target.value)}
            placeholder="Type or paste a YouTube title to analyze..."
            className="w-full px-4 py-3 text-base bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>

        {/* Live Metrics Grid */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4 pt-5 border-t border-slate-100 dark:border-slate-800/80">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Characters
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 mt-0.5">
              {analysis.charCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              No Spaces
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 mt-0.5">
              {analysis.charCountNoSpaces}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Words
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 mt-0.5">
              {analysis.wordCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Avg Word Len
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 mt-0.5">
              {analysis.avgWordLength.toFixed(1)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Longest Word
            </div>
            <div
              className="text-sm font-mono font-semibold text-slate-900 dark:text-slate-50 mt-1.5 truncate"
              title={analysis.longestWord}
            >
              {analysis.longestWord ? `${analysis.longestWord} (${analysis.longestWordLength})` : '—'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Percentile
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-0.5">
              {analysis.percentileRank !== null
                ? `${analysis.percentileRank.toFixed(1)}%`
                : '—'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Z-Score
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 mt-0.5">
              {analysis.zScore !== null
                ? `${analysis.zScore >= 0 ? '+' : ''}${analysis.zScore.toFixed(2)}`
                : '—'}
            </div>
          </div>
        </div>

        {/* Visual Length Gauge */}
        {stats && (
          <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800/80">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {analysis.positionLabel}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {analysis.positionDescription}
                </p>
              </div>
              {analysis.deltaFromMean !== null && (
                <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {analysis.deltaFromMean >= 0 ? '+' : ''}
                  {analysis.deltaFromMean.toFixed(1)} vs mean ·{' '}
                  {analysis.deltaFromMedian! >= 0 ? '+' : ''}
                  {analysis.deltaFromMedian!.toFixed(1)} vs median
                </span>
              )}
            </div>

            <div className="relative pt-4 pb-7">
              <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800/90 relative overflow-hidden flex ring-1 ring-inset ring-slate-200/70 dark:ring-white/[0.06]">
                <div className="h-full bg-gradient-to-r from-slate-200/80 to-slate-300/70 dark:from-slate-700/40 dark:to-slate-700/70 w-[25%]" />
                <div className="h-full bg-gradient-to-r from-indigo-500/25 via-indigo-500/35 to-violet-500/30 dark:from-indigo-500/30 dark:via-indigo-500/45 dark:to-violet-500/35 w-[50%]" />
                <div className="h-full bg-gradient-to-r from-violet-500/30 to-rose-500/25 dark:from-violet-500/35 dark:to-rose-500/30 w-[25%]" />
              </div>

              {/* Quartile ticks */}
              {[
                { label: `Min ${stats.min}`, val: stats.min },
                { label: `P25 ${stats.q1.toFixed(0)}`, val: stats.q1 },
                { label: `Med ${stats.median.toFixed(0)}`, val: stats.median },
                { label: `P75 ${stats.q3.toFixed(0)}`, val: stats.q3 },
                { label: `Max ${stats.max}`, val: stats.max },
              ].map((tick, idx) => {
                const pct =
                  stats.max > stats.min
                    ? ((tick.val - stats.min) / (stats.max - stats.min)) * 100
                    : idx * 25;
                return (
                  <div
                    key={tick.label}
                    style={{ left: `${pct}%` }}
                    className="absolute top-8 -translate-x-1/2 text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap"
                  >
                    {tick.label}
                  </div>
                );
              })}

              {/* Active marker */}
              {analysis.charCount > 0 && (
                <div
                  style={{ left: `${gaugePercent}%` }}
                  className="absolute top-2 -translate-x-1/2 transition-all duration-200"
                >
                  <div className="w-3.5 h-7 rounded-full bg-gradient-to-b from-rose-500 to-rose-600 border-2 border-white dark:border-[#0d1324] shadow-[0_2px_8px_rgba(244,63,94,0.45)]" />
                </div>
              )}
            </div>

            <p className="mt-3 flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
              <span>
                Percentile placement measures character length relative to the
                selected dataset only; title length alone does not predict CTR,
                views, or YouTube search ranking.
              </span>
            </p>
          </div>
        )}
      </section>

      {/* Distribution Context Plot */}
      <HistogramChart
        lengths={dataset.lengths}
        mean={stats?.mean ?? 0}
        median={stats?.median ?? 0}
        binCount={14}
        showKde={false}
        showMarkers={true}
        probeLength={analysis.charCount > 0 ? analysis.charCount : null}
        title="Draft Position in Active Dataset"
        compactControls={true}
      />

      {/* Multiple Title Comparison + History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Comparison Table */}
        <section className="xl:col-span-8 surface-card rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Side-by-Side Title Variations
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Compare candidate titles across length, word count, and
                percentile rank.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={sortOrder}
                onChange={(e) =>
                  setSortOrder(
                    e.target.value as 'added' | 'asc' | 'desc' | 'pct',
                  )
                }
                aria-label="Sort title variations"
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="added">Order added</option>
                <option value="asc">Shortest first</option>
                <option value="desc">Longest first</option>
                <option value="pct">Highest percentile</option>
              </select>
            </div>
          </div>

          {analyzedVariations.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No variations added yet. Type a title above and click{' '}
              <span className="font-medium text-indigo-600 dark:text-indigo-400">
                Add to Comparison
              </span>
              .
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 text-left font-medium">Title</th>
                    <th className="py-2 text-right font-medium w-16">Chars</th>
                    <th className="py-2 text-right font-medium w-16">Words</th>
                    <th className="py-2 text-right font-medium w-24">
                      Percentile
                    </th>
                    <th className="py-2 text-right font-medium w-24">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {analyzedVariations.map(({ variation, result }) => (
                    <tr
                      key={variation.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => onDraftTitleChange(variation.title)}
                          className="text-left text-slate-800 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 font-medium cursor-pointer"
                        >
                          {variation.title}
                        </button>
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {result.charCount}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {result.wordCount}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                        {result.percentileRank !== null
                          ? `${result.percentileRank.toFixed(1)}%`
                          : '—'}
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(variation.title, variation.id)
                            }
                            aria-label="Copy title"
                            className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          >
                            {copiedId === variation.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveVariation(variation.id)}
                            aria-label="Remove variation"
                            className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent History */}
        <section className="xl:col-span-4 surface-card rounded-xl p-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Recent History
              </h2>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Saved title checks appear here and persist locally in your
              browser.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/70 max-h-80 overflow-y-auto">
              {history.map((item) => (
                <li key={item.id} className="py-2.5">
                  <button
                    type="button"
                    onClick={() => onDraftTitleChange(item.title)}
                    className="w-full text-left group cursor-pointer"
                  >
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                      {item.title}
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span>{item.charCount} chars</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.percentileRank !== null
                          ? `P${item.percentileRank.toFixed(0)}`
                          : '—'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate font-sans">
                        {item.datasetName}
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear title analysis history?"
        description="This will remove all locally saved title checks from your browser history. Side-by-side variations and datasets will remain intact."
        confirmLabel="Clear History"
        destructive
        onConfirm={() => {
          onClearHistory();
          setConfirmClearOpen(false);
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
};
