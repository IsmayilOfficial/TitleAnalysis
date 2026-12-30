import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  FileText,
  FlaskConical,
  FolderPlus,
  Gauge,
  History,
  Info,
  Layers,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
} from 'lucide-react';
import {
  DatasetEntry,
  FullStats,
  SavedTitleCollection,
  TitleHistoryEntry,
  TitleScoringWeights,
  TitleVariation,
} from '../types/analysis';
import { analyzeSingleTitle } from '../lib/titleAnalysis';
import { analyzeKeywordIntelligence } from '../lib/keywordIntelligence';
import { analyzeReadability, scoreTitleWithConfig } from '../lib/titleScoring';
import { findSimilarChannelTitles } from '../lib/titleSimilarity';
import { analyzeHookArchetypes } from '../lib/contentIntelligence';
import {
  exportCollectionsCsv,
  exportCollectionsMarkdown,
  exportScoredVariationsCsv,
} from '../lib/exportUtils';
import {
  DEFAULT_SCORING_WEIGHTS,
  loadAbExperiments,
  loadPipelineItems,
  loadThumbnailDrafts,
} from '../lib/storage';
import { HistogramChart } from '../components/charts/HistogramChart';
import { YouTubePreviewCard } from '../components/studio/YouTubePreviewCard';
import { OutcomeBenchmarkCard } from '../components/studio/OutcomeBenchmarkCard';
import { TitleBrainstormerCard } from '../components/studio/TitleBrainstormerCard';
import { PatternVariationGeneratorCard } from '../components/studio/PatternVariationGeneratorCard';
import { TitleFixChecklist } from '../components/studio/TitleFixChecklist';
import { AbPreviewCard } from '../components/studio/AbPreviewCard';
import { AbExperimentTrackerCard } from '../components/studio/AbExperimentTrackerCard';
import { BatchTitleScorerCard } from '../components/studio/BatchTitleScorerCard';
import { HookPowerAuditCard } from '../components/studio/HookPowerAuditCard';
import { PrePublishReadinessCard } from '../components/studio/PrePublishReadinessCard';
import { PackagingPipelineCard } from '../components/studio/PackagingPipelineCard';
import { VisualThumbnailStudioCard } from '../components/studio/VisualThumbnailStudioCard';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { evaluatePrePublishReadiness } from '../lib/creatorMetrics';

interface TitleStudioPageProps {
  dataset: DatasetEntry;
  stats: FullStats | null;
  draftTitle: string;
  onDraftTitleChange: (title: string) => void;
  variations: TitleVariation[];
  onAddVariation: (title: string) => void;
  onAddVariationsBulk?: (titles: string[]) => number;
  onRemoveVariation: (id: string) => void;
  history: TitleHistoryEntry[];
  onSaveToHistory: (title: string) => void;
  onClearHistory: () => void;
  collections: SavedTitleCollection[];
  onCreateCollection: (name: string, description: string, initialTitles?: string[]) => void;
  onAddTitleToCollection: (collectionId: string, title: string) => void;
  onRemoveCollection: (collectionId: string) => void;
  scoringWeights: TitleScoringWeights;
  onUpdateScoringWeights: (weights: TitleScoringWeights) => void;
  customStopWords: string[];
  disabledDefaultStopWords: string[];
  initialTab?: 'editor' | 'visual-lab' | 'readiness' | 'generators' | 'pipeline' | 'lab';
  onNotify: (title: string, description?: string) => void;
}

export const TitleStudioPage: React.FC<TitleStudioPageProps> = ({
  dataset,
  stats,
  draftTitle,
  onDraftTitleChange,
  variations,
  onAddVariation,
  onAddVariationsBulk,
  onRemoveVariation,
  history,
  onSaveToHistory,
  onClearHistory,
  collections,
  onCreateCollection,
  onAddTitleToCollection,
  onRemoveCollection,
  scoringWeights,
  onUpdateScoringWeights,
  customStopWords,
  disabledDefaultStopWords,
  initialTab,
  onNotify,
}) => {
  const [sortOrder, setSortOrder] = useState<'added' | 'asc' | 'desc' | 'pct' | 'score'>(
    'added',
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [showScoringConfig, setShowScoringConfig] = useState(false);
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>(
    collections[0]?.id ?? '',
  );
  const [newCollectionName, setNewCollectionName] = useState('');
  const [activeThumbId, setActiveThumbId] = useState<string | null>(
    () => loadThumbnailDrafts()[0]?.id ?? null,
  );
  const [studioTab, setStudioTab] = useState<
    'editor' | 'visual-lab' | 'readiness' | 'generators' | 'pipeline' | 'lab'
  >(() => initialTab ?? 'editor');

  React.useEffect(() => {
    if (initialTab) {
      setStudioTab(initialTab);
    }
  }, [initialTab]);
  const [abExperimentCount, setAbExperimentCount] = useState<number>(
    () => loadAbExperiments().length,
  );
  const [pipelineCount, setPipelineCount] = useState<number>(
    () => loadPipelineItems().length,
  );

  const analysis = useMemo(
    () => analyzeSingleTitle(draftTitle, stats),
    [draftTitle, stats],
  );

  const keywordIntel = useMemo(
    () =>
      dataset.records.length > 0
        ? analyzeKeywordIntelligence(
            dataset.records,
            customStopWords,
            disabledDefaultStopWords,
          )
        : null,
    [dataset.records, customStopWords, disabledDefaultStopWords],
  );

  const readability = useMemo(() => analyzeReadability(draftTitle), [draftTitle]);

  const draftScore = useMemo(
    () =>
      scoreTitleWithConfig(
        draftTitle,
        stats,
        keywordIntel,
        dataset.records,
        scoringWeights,
      ),
    [draftTitle, stats, keywordIntel, dataset.records, scoringWeights],
  );

  const similarMatches = useMemo(
    () => findSimilarChannelTitles(draftTitle, dataset.records, 5),
    [draftTitle, dataset.records],
  );

  const hasHighOverlap = similarMatches.some((m) => m.similarityPct >= 50);
  const maxSimilarityPct = similarMatches[0]?.similarityPct ?? 0;

  const activeThumbOverlay = useMemo(() => {
    const drafts = loadThumbnailDrafts();
    return drafts.find((d) => d.id === activeThumbId)?.overlayText ?? '';
  }, [activeThumbId]);

  const quickReadiness = useMemo(
    () =>
      evaluatePrePublishReadiness({
        title: draftTitle,
        stats,
        maxSimilarityPct,
        thumbnailOverlayText: activeThumbOverlay,
      }),
    [draftTitle, stats, maxSimilarityPct, activeThumbOverlay],
  );

  const outcomeLabel = dataset.quality.outcomeColumn || 'views';
  const hookArchetypes = useMemo(
    () => analyzeHookArchetypes(dataset.records, outcomeLabel),
    [dataset.records, outcomeLabel],
  );

  const neighborTitles = useMemo(
    () =>
      dataset.records
        .filter((r) => r.title.trim().toLowerCase() !== draftTitle.trim().toLowerCase())
        .slice(0, 5)
        .map((r) => r.title),
    [dataset.records, draftTitle],
  );

  const totalCollectionTitles = useMemo(
    () => collections.reduce((sum, c) => sum + c.titles.length, 0),
    [collections],
  );

  const analyzedVariations = useMemo(() => {
    const mapped = variations.map((v) => ({
      variation: v,
      result: analyzeSingleTitle(v.title, stats),
      readability: analyzeReadability(v.title),
      score: scoreTitleWithConfig(
        v.title,
        stats,
        keywordIntel,
        dataset.records,
        scoringWeights,
      ),
    }));

    if (sortOrder === 'asc') {
      return [...mapped].sort((a, b) => a.result.charCount - b.result.charCount);
    }
    if (sortOrder === 'desc') {
      return [...mapped].sort((a, b) => b.result.charCount - a.result.charCount);
    }
    if (sortOrder === 'pct') {
      return [...mapped].sort(
        (a, b) => (b.result.percentileRank ?? 0) - (a.result.percentileRank ?? 0),
      );
    }
    if (sortOrder === 'score') {
      return [...mapped].sort((a, b) => b.score.overallScore - a.score.overallScore);
    }
    return mapped;
  }, [variations, stats, keywordIntel, dataset.records, scoringWeights, sortOrder]);

  const topVariationId = useMemo(() => {
    if (analyzedVariations.length < 2) return null;
    const sorted = [...analyzedVariations].sort((a, b) => {
      if (b.score.overallScore !== a.score.overallScore) {
        return b.score.overallScore - a.score.overallScore;
      }
      return b.readability.score - a.readability.score;
    });
    return sorted[0].variation.id;
  }, [analyzedVariations]);

  const handleBulkPasteSubmit = () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    if (onAddVariationsBulk) {
      const added = onAddVariationsBulk(lines);
      onNotify(
        added > 0 ? `Scored & added ${added} title${added === 1 ? '' : 's'}` : 'All pasted titles already exist',
      );
    } else {
      lines.forEach((l) => onAddVariation(l));
      onNotify(`Added ${lines.length} title${lines.length === 1 ? '' : 's'}`);
    }
    setBulkText('');
    setShowBulkPaste(false);
  };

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

  const handleCreateCollectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCollectionName.trim();
    if (!name) return;
    const starter = draftTitle.trim() ? [draftTitle.trim()] : [];
    onCreateCollection(name, `Saved title collection (${starter.length} starter items)`, starter);
    setNewCollectionName('');
    onNotify('Created collection', name);
  };

  const activeCollection = useMemo(
    () => collections.find((c) => c.id === selectedCollectionId) ?? collections[0] ?? null,
    [collections, selectedCollectionId],
  );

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
              Advanced Title Studio
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Measure structure, readability, keyword overlap, and transparent scoring against{' '}
              <span className="font-medium">{dataset.name}</span>.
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
            {activeCollection && (
              <button
                type="button"
                disabled={!draftTitle.trim()}
                onClick={() => {
                  onAddTitleToCollection(activeCollection.id, draftTitle.trim());
                  onNotify('Saved to collection', activeCollection.name);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5" />
                Save to Collection
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setStudioTab('lab');
                setTimeout(() => {
                  document
                    .getElementById('ab-experiment-tracker')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 40);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Live A/B Tests{abExperimentCount > 0 ? ` (${abExperimentCount})` : ''}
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
            className="w-full px-4 py-3 text-base font-medium bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>

        {/* Live Metrics Strip */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Characters
            </div>
            <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {analysis.charCount}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              No Spaces
            </div>
            <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {analysis.charCountNoSpaces}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Words
            </div>
            <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {analysis.wordCount}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Avg Word Len
            </div>
            <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {analysis.avgWordLength.toFixed(1)}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Readability
            </div>
            <div className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              {analysis.charCount > 0 ? `${readability.score}/100` : '—'}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Percentile
            </div>
            <div className="mt-1 text-lg font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
              {analysis.percentileRank !== null
                ? `${analysis.percentileRank.toFixed(1)}%`
                : '—'}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Title Score
            </div>
            <div className="mt-1 text-lg font-bold font-mono tabular-nums text-violet-600 dark:text-violet-400">
              {analysis.charCount > 0 ? `${draftScore.overallScore}/100` : '—'}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Longest Word
            </div>
            <div
              className="mt-1 text-xs font-semibold font-mono text-slate-900 dark:text-slate-50 truncate"
              title={analysis.longestWord}
            >
              {analysis.longestWord
                ? `${analysis.longestWord} (${analysis.longestWordLength})`
                : '—'}
            </div>
          </div>
        </div>

        {/* Visual Length Gauge & Data-Backed Target */}
        {stats && (
          <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800/80">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {analysis.positionLabel}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {analysis.positionDescription} Data-derived IQR target band:{' '}
                  <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
                    {Math.round(stats.q1)}–{Math.round(stats.q3)} chars
                  </span>{' '}
                  (median {stats.median.toFixed(0)}).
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
                Scores and percentile placement reflect alignment with the selected dataset&apos;s
                structure and readability metrics; title length does not predict CTR, views, or
                YouTube ranking.
              </span>
            </p>
          </div>
        )}

        <TitleFixChecklist
          title={draftTitle}
          stats={stats}
          uppercaseRatio={readability.uppercaseRatio}
          readabilityScore={readability.score}
          onApplyFix={(next, label) => {
            onDraftTitleChange(next);
            onNotify(`Applied: ${label}`);
          }}
        />
      </section>

      {/* Studio Sub-Navigation Tabs */}
      <nav
        aria-label="Title Studio Sections"
        className="surface-card rounded-xl p-2 flex flex-wrap items-center gap-1.5"
      >
        {(
          [
            { id: 'editor', label: 'Editor & Previews' },
            { id: 'visual-lab', label: 'Thumbnail Studio & Grid' },
            {
              id: 'readiness',
              label: draftTitle.trim()
                ? `Readiness & Audits (${quickReadiness.readinessScore}%)`
                : 'Readiness & Audits',
            },
            { id: 'generators', label: 'Generators & Batch' },
            {
              id: 'pipeline',
              label: `Packaging Pipeline (${pipelineCount})`,
            },
            {
              id: 'lab',
              label: `Variations & A/B Lab (${variations.length})`,
            },
          ] as const
        ).map((tab) => {
          const active = studioTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStudioTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {studioTab === 'editor' && (
        <>
          {/* Live Pixel-Width Multi-Platform Previews */}
          <YouTubePreviewCard
            title={draftTitle}
            datasetMedian={stats?.median ?? null}
            neighborTitles={neighborTitles}
            selectedThumbId={activeThumbId}
            onSelectThumbId={setActiveThumbId}
            onOpenThumbnailStudio={() => setStudioTab('visual-lab')}
          />

          {/* Similar-Title Outcome Benchmarks */}
          <OutcomeBenchmarkCard title={draftTitle} dataset={dataset} />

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
        </>
      )}

      {studioTab === 'visual-lab' && (
        <VisualThumbnailStudioCard
          currentTitle={draftTitle}
          channelName={dataset.name}
          activeThumbId={activeThumbId}
          onSelectThumbId={setActiveThumbId}
          onNotify={onNotify}
        />
      )}

      {studioTab === 'readiness' && (
        <>
          {/* Pre-Publish Readiness, Grade Level, Glance Timer, Sentiment & Series */}
          <PrePublishReadinessCard
            draftTitle={draftTitle}
            stats={stats}
            records={dataset.records}
            maxSimilarityPct={maxSimilarityPct}
            thumbnailOverlayText={activeThumbOverlay}
            onUseDraft={onDraftTitleChange}
          />

          {/* Hook & Power-Word Audit + Thumbnail Text Redundancy & Drafts */}
          <HookPowerAuditCard
            draftTitle={draftTitle}
            datasetName={dataset.name}
            topKeywords={keywordIntel ? keywordIntel.unigrams.slice(0, 8).map((u) => u.term) : []}
            datasetHooks={hookArchetypes.archetypes}
            activeThumbId={activeThumbId}
            onSelectThumbId={setActiveThumbId}
            onNotify={onNotify}
          />
        </>
      )}

      {studioTab === 'readiness' && (
        <>
          {/* Existing Title Overlap Checker */}
          <section className="surface-card rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
                  {hasHighOverlap && (
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                  Existing Title Overlap Check
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Compares your draft against {dataset.records.length.toLocaleString()} titles in{' '}
                  <span className="font-medium">{dataset.name}</span> using Jaccard token &amp; bigram similarity.
                </p>
              </div>
              {draftTitle.trim() && dataset.records.length > 0 && (
                <span
                  className={`text-xs font-mono font-semibold px-2.5 py-1 rounded-md border self-start sm:self-auto ${
                    hasHighOverlap
                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  }`}
                >
                  {hasHighOverlap
                    ? `High Overlap (${similarMatches[0].similarityPct.toFixed(0)}%)`
                    : similarMatches.length > 0
                      ? `Low Overlap (max ${similarMatches[0].similarityPct.toFixed(0)}%)`
                      : 'Original / No Overlap'}
                </span>
              )}
            </div>

            {dataset.records.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select a dataset with text titles (e.g., Curated Sample or imported CSV) to check for duplicate or overlapping concepts.
              </p>
            ) : !draftTitle.trim() ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Start typing a draft title above to check for overlap with existing titles in your dataset.
              </p>
            ) : similarMatches.length === 0 ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                No existing dataset titles share significant keyword or phrase overlap (≥ 15%) with this draft.
              </p>
            ) : (
              <div className="space-y-2.5">
                {hasHighOverlap && (
                  <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60 rounded-lg px-3 py-2">
                    At least one existing title closely resembles this draft (≥ 50% similarity). Consider a fresher hook or framing angle to avoid repetition.
                  </p>
                )}
                <div className="divide-y divide-slate-100 dark:divide-slate-800/70 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {similarMatches.map((m) => (
                    <div
                      key={m.record.id}
                      className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 space-y-1">
                        <button
                          type="button"
                          onClick={() => onDraftTitleChange(m.record.title)}
                          className="text-left font-medium text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 truncate block max-w-full cursor-pointer"
                        >
                          {m.record.title}
                        </button>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          Shared: {m.sharedTerms.join(', ')}
                        </p>
                      </div>
                      <span
                        className={`font-mono tabular-nums font-semibold shrink-0 px-2 py-0.5 rounded-md ${
                          m.similarityPct >= 50
                            ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {m.similarityPct.toFixed(1)}% match
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Transparent Title Intelligence Scoring + Readability */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Transparent Scoring Engine */}
            <section className="xl:col-span-7 surface-card rounded-xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
                <div className="flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      Transparent Title Intelligence Score
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Configurable rule-based scorecard derived directly from your dataset.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowScoringConfig((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer self-start sm:self-auto"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  Configure Weights
                </button>
              </div>

              {showScoringConfig && (
                <div className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Scoring Criterion Weights (auto-normalized across active criteria)
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateScoringWeights(DEFAULT_SCORING_WEIGHTS)}
                      className="inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {(
                      [
                        { key: 'lengthSuitability', label: 'Length Suitability' },
                        { key: 'readability', label: 'Readability & Clarity' },
                        { key: 'keywordRelevance', label: 'Keyword Alignment' },
                        { key: 'structuralDiversity', label: 'Structural Diversity' },
                        {
                          key: 'referenceSimilarity',
                          label: 'Outcome Similarity (CSV views)',
                        },
                      ] as const
                    ).map((item) => (
                      <label key={item.key} className="block">
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-600 dark:text-slate-300">{item.label}</span>
                          <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {scoringWeights[item.key]}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={60}
                          value={scoringWeights[item.key]}
                          onChange={(e) =>
                            onUpdateScoringWeights({
                              ...scoringWeights,
                              [item.key]: Number(e.target.value),
                            })
                          }
                          className="w-full accent-indigo-600 dark:accent-indigo-400 cursor-pointer"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {draftScore.criteria.length > 0 ? (
                <div className="mt-4 space-y-3.5">
                  {draftScore.criteria.map((c) => (
                    <div key={c.id} className="text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {c.label}{' '}
                          <span className="font-mono text-[11px] text-slate-400">
                            ({c.active ? `${c.weightPct.toFixed(0)}% weight` : 'Inactive'})
                          </span>
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {c.active && c.rawScore !== null ? `${c.rawScore}/100` : 'N/A'}
                        </span>
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            c.active
                              ? 'bg-gradient-to-r from-indigo-600 to-violet-500'
                              : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                          style={{ width: `${c.active && c.rawScore !== null ? c.rawScore : 0}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        {c.explanation}
                      </p>
                    </div>
                  ))}

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Data-Backed Observations
                    </p>
                    {draftScore.suggestions.map((s, idx) => (
                      <p key={idx} className="text-xs text-slate-600 dark:text-slate-400">
                        • {s}
                      </p>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="py-8 text-center text-xs text-slate-500">
                  Enter a title draft above to inspect rule-by-rule scoring.
                </p>
              )}
            </section>

            {/* Readability & Keyword Match Panel */}
            <section className="xl:col-span-5 surface-card rounded-xl p-6 space-y-5">
              <div className="pb-3 border-b border-slate-100 dark:border-slate-800/80">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Readability &amp; Keyword Profile
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Structural clarity, lexical diversity, and recurring keyword alignment.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400">Readability Band</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {analysis.charCount > 0 ? readability.band : '—'}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400">Avg Syllables / Word</div>
                  <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {readability.avgSyllablesPerWord.toFixed(2)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400">Lexical Diversity</div>
                  <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {(readability.lexicalDiversity * 100).toFixed(0)}%
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400">Uppercase Share</div>
                  <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {(readability.uppercaseRatio * 100).toFixed(1)}%
                  </div>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Matched Dataset Keywords
                </p>
                {draftScore.matchedKeywords.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {draftScore.matchedKeywords.map((kw) => (
                      <span
                        key={kw}
                        className="px-2.5 py-1 text-[11px] font-mono rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {dataset.records.length === 0
                      ? 'Keyword matching activates when using a dataset with text titles (e.g. Curated Sample or imported CSV).'
                      : 'No overlap with the top 35 recurring keywords in the active dataset.'}
                  </p>
                )}
              </div>
            </section>
          </div>
        </>
      )}

      {studioTab === 'generators' && (
        <>
          {/* Instant Auto-Generate Variations from High-Performing Patterns */}
          <PatternVariationGeneratorCard
            draftTitle={draftTitle}
            dataset={dataset}
            stats={stats}
            keywordIntel={keywordIntel}
            weights={scoringWeights}
            onUseDraft={onDraftTitleChange}
            onAddVariation={onAddVariation}
            onAddVariationsBulk={onAddVariationsBulk}
            onNotify={onNotify}
          />

          {/* Pattern-Grounded AI Title Brainstormer */}
          <TitleBrainstormerCard
            draftTitle={draftTitle}
            datasetName={dataset.name}
            stats={stats}
            keywordIntel={keywordIntel}
            onUseDraft={onDraftTitleChange}
            onAddVariation={onAddVariation}
            onNotify={onNotify}
          />

          {/* Batch Score CSV / Pasted Draft Titles */}
          <BatchTitleScorerCard
            dataset={dataset}
            stats={stats}
            keywordIntel={keywordIntel}
            weights={scoringWeights}
            onUseDraft={onDraftTitleChange}
            onNotify={onNotify}
          />
        </>
      )}

      {studioTab === 'pipeline' && (
        <PackagingPipelineCard
          currentDraft={draftTitle}
          activeThumbId={activeThumbId}
          variations={variations}
          onLoadDraft={(title) => {
            onDraftTitleChange(title);
            setStudioTab('editor');
          }}
          onSelectThumbId={setActiveThumbId}
          onJumpToAbLab={() => {
            setAbExperimentCount(loadAbExperiments().length);
            setStudioTab('lab');
            setTimeout(() => {
              document
                .getElementById('ab-experiment-tracker')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 60);
          }}
          onNotify={onNotify}
          onCountChange={setPipelineCount}
        />
      )}

      {studioTab === 'lab' && (
        <>
          {/* Side-by-Side A/B YouTube Feed Preview */}
          {analyzedVariations.length >= 2 && (
            <AbPreviewCard
              items={analyzedVariations.map((x) => ({
                id: x.variation.id,
                title: x.variation.title,
                analysis: x.result,
                readability: x.readability,
                score: x.score,
              }))}
              neighborTitles={neighborTitles}
              onLoadDraft={(title) => {
                onDraftTitleChange(title);
                onNotify('Loaded draft into editor');
              }}
            />
          )}

      {/* Multiple Title Comparison + Collections + History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Comparison Table */}
        <section className="xl:col-span-8 surface-card rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Side-by-Side Title Variations
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Compare candidate titles across length, readability, score, and percentile rank.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={sortOrder}
                  onChange={(e) =>
                    setSortOrder(
                      e.target.value as 'added' | 'asc' | 'desc' | 'pct' | 'score',
                    )
                  }
                  aria-label="Sort title variations"
                  className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <option value="added">Order added</option>
                  <option value="score">Highest score</option>
                  <option value="pct">Highest percentile</option>
                  <option value="asc">Shortest first</option>
                  <option value="desc">Longest first</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setShowBulkPaste((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Bulk Paste
              </button>

              <button
                type="button"
                disabled={analyzedVariations.length === 0}
                onClick={() => {
                  exportScoredVariationsCsv(
                    dataset,
                    analyzedVariations.map((x) => ({
                      analysis: x.result,
                      readability: x.readability,
                      score: x.score,
                    })),
                  );
                  onNotify('Exported Scored Variations CSV');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
            </div>
          </div>

          {showBulkPaste && (
            <div className="mt-4 rounded-xl border border-indigo-200/80 dark:border-indigo-900/70 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-2.5">
              <label
                htmlFor="bulk-titles-textarea"
                className="block text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                Paste multiple candidate titles (one per line)
              </label>
              <textarea
                id="bulk-titles-textarea"
                rows={4}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'How to Build Faster Web Apps in 10 Minutes\nWhy Your Dashboard Feels Slow (And How to Fix It)\n5 UI Contrast Mistakes to Avoid'}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkPaste(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!bulkText.trim()}
                  onClick={handleBulkPasteSubmit}
                  className="px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-40 cursor-pointer"
                >
                  Score &amp; Add All
                </button>
              </div>
            </div>
          )}

          {analyzedVariations.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No variations added yet. Type a title above and click{' '}
              <span className="font-medium text-indigo-600 dark:text-indigo-400">
                Add to Comparison
              </span>
              , or use{' '}
              <span className="font-medium text-indigo-600 dark:text-indigo-400">
                Bulk Paste
              </span>{' '}
              to score multiple drafts at once.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 text-left font-medium">Title</th>
                    <th className="py-2 text-right font-medium w-14">Chars</th>
                    <th className="py-2 text-right font-medium w-14">Words</th>
                    <th className="py-2 text-right font-medium w-20">Read.</th>
                    <th className="py-2 text-right font-medium w-20">Score</th>
                    <th className="py-2 text-right font-medium w-20">Pct.</th>
                    <th className="py-2 text-right font-medium w-20">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {analyzedVariations.map(({ variation, result, readability: vr, score }) => {
                    const isTop = variation.id === topVariationId;
                    return (
                    <tr
                      key={variation.id}
                      className={
                        isTop
                          ? 'bg-indigo-50/60 dark:bg-indigo-950/30 hover:bg-indigo-50/90 dark:hover:bg-indigo-950/45 transition-colors'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors'
                      }
                    >
                      <td className="py-2.5 pr-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onDraftTitleChange(variation.title)}
                            className="text-left text-slate-800 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 font-medium cursor-pointer"
                          >
                            {variation.title}
                          </button>
                          {isTop && (
                            <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-indigo-600 text-white shrink-0">
                              Top Score
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {result.charCount}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {result.wordCount}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        {vr.score}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-violet-600 dark:text-violet-400">
                        {score.overallScore}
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
                            onClick={() => handleCopy(variation.title, variation.id)}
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Stack: Saved Title Collections + Recent History */}
        <div className="xl:col-span-4 space-y-6">
          {/* Saved Title Collections */}
          <section className="surface-card rounded-xl p-6">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Saved Collections
                </h2>
                <span className="text-xs font-mono text-slate-400">({collections.length})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={totalCollectionTitles === 0}
                  onClick={() => {
                    const filename = exportCollectionsCsv(collections);
                    onNotify('Exported Collections CSV', filename);
                  }}
                  title="Export all saved collections as CSV"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  CSV
                </button>
                <button
                  type="button"
                  disabled={totalCollectionTitles === 0}
                  onClick={() => {
                    const filename = exportCollectionsMarkdown(collections);
                    onNotify('Exported Collections Markdown', filename);
                  }}
                  title="Export all saved collections as Markdown"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <FileText className="w-3 h-3" />
                  MD
                </button>
              </div>
            </div>

            <form onSubmit={handleCreateCollectionSubmit} className="mt-3 flex gap-2">
              <input
                type="text"
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="New collection name..."
                className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Add
              </button>
            </form>

            {collections.length > 0 && (
              <div className="mt-3 space-y-3">
                <div className="flex items-center gap-2">
                  <select
                    value={activeCollection?.id ?? ''}
                    onChange={(e) => setSelectedCollectionId(e.target.value)}
                    aria-label="Select title collection"
                    className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.titles.length})
                      </option>
                    ))}
                  </select>
                  {activeCollection && collections.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveCollection(activeCollection.id)}
                      aria-label="Delete collection"
                      className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {activeCollection && (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-44 overflow-y-auto">
                    {activeCollection.titles.map((title, idx) => (
                      <li key={idx} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => onDraftTitleChange(title)}
                          className="text-left text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 truncate cursor-pointer"
                        >
                          {title}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onAddVariation(title);
                            onNotify('Added from collection to comparison');
                          }}
                          className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 shrink-0 hover:underline cursor-pointer"
                        >
                          Compare
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>

          {/* Recent History */}
          <section className="surface-card rounded-xl p-6">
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
                Saved title checks appear here and persist locally in your browser.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/70 max-h-60 overflow-y-auto">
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
                        <span className="truncate font-sans">{item.datasetName}</span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Live A/B Title Experiment Log */}
      <AbExperimentTrackerCard
        currentDraft={draftTitle}
        variations={variations}
        onLoadDraft={onDraftTitleChange}
        onNotify={onNotify}
        onExperimentCountChange={setAbExperimentCount}
      />
        </>
      )}

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear title analysis history?"
        description="This will remove all locally saved title checks from your browser history. Side-by-side variations, collections, and datasets will remain intact."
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
