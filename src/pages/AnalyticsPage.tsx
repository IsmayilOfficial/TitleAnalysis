import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart2,
  Bookmark,
  Calendar,
  Download,
  PenTool,
  PlayCircle,
  Search,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { AnalyticsFilterPreset, DatasetEntry, FullStats, MetricSnapshotEntry, PageId } from '../types/analysis';
import { computeFullStats, computeQuantileFromSorted } from '../lib/titleAnalysis';
import { switchDatasetOutcomeColumn } from '../lib/datasetTransform';
import { analyzePublishingHeatmap, analyzeTrends } from '../lib/trendAnalysis';
import { analyzeOutcomeCorrelation, formatOutcomeCompact } from '../lib/outcomeCorrelation';
import { analyzeKeywordIntelligence } from '../lib/keywordIntelligence';
import {
  computeBootstrapCIs,
  computeNormalityAndQqPlot,
  runPatternOutcomeRegression,
} from '../lib/advancedStats';
import { formatPValue } from '../lib/twoSampleTests';
import { exportOutliersCsv, exportSampleYouTubeCsv } from '../lib/exportUtils';
import { HistogramChart } from '../components/charts/HistogramChart';
import {
  BinDrillDownPanel,
  SelectedHistogramBin,
} from '../components/charts/BinDrillDownPanel';
import { BoxPlotChart } from '../components/charts/BoxPlotChart';
import { EcdfChart } from '../components/charts/EcdfChart';
import { QqPlotChart } from '../components/charts/QqPlotChart';
import { ComparisonOverlayChart } from '../components/charts/ComparisonOverlayChart';
import { TrendTimeSeriesChart } from '../components/charts/TrendTimeSeriesChart';
import { PublishingHeatmapChart } from '../components/charts/PublishingHeatmapChart';
import { OutcomeScatterChart } from '../components/charts/OutcomeScatterChart';
import { ResidualPlotChart } from '../components/charts/ResidualPlotChart';
import { FeatureCorrelationMatrix } from '../components/charts/FeatureCorrelationMatrix';
import { ParetoConcentrationChart } from '../components/charts/ParetoConcentrationChart';
import { TopBottomCohortCard } from '../components/charts/TopBottomCohortCard';
import { ContentPillarsCard } from '../components/charts/ContentPillarsCard';
import { OptimalLengthCurveChart } from '../components/charts/OptimalLengthCurveChart';
import { HookArchetypesCard } from '../components/charts/HookArchetypesCard';
import { SnapshotProjectionChart } from '../components/charts/SnapshotProjectionChart';
import {
  analyzeHookArchetypes,
  clusterTitlesIntoPillars,
  computeOptimalLengthCurve,
} from '../lib/contentIntelligence';
import {
  loadAnalyticsPresets,
  loadMetricSnapshots,
  saveAnalyticsPresets,
  saveMetricSnapshots,
} from '../lib/storage';
import {
  compareTopVsBottomPerformers,
  computeFeatureCorrelationMatrix,
  computeOutcomePareto,
  sliceDatasetRecords,
} from '../lib/cohortAnalysis';
import { DescribeTable } from '../components/DescribeTable';
import { YouTubeStudioFunnelCard } from '../components/charts/YouTubeStudioFunnelCard';

export type AnalyticsSubTab =
  | 'distribution'
  | 'outcomes'
  | 'trends'
  | 'content'
  | 'studio-funnel';

const ANALYTICS_TABS: Array<{
  id: AnalyticsSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}> = [
  {
    id: 'distribution',
    label: 'Distribution & Spread',
    icon: BarChart2,
    description: 'Histogram, Box Plot, ECDF, Q-Q Plot, and Outliers Table',
  },
  {
    id: 'outcomes',
    label: 'Outcomes & Regression',
    icon: TrendingUp,
    description: 'Scatter, Residuals, Correlation Matrix, and Cohort Comparison',
  },
  {
    id: 'trends',
    label: 'Trends & Heatmaps',
    icon: Calendar,
    description: 'Time-series shifts, moving averages, and publishing heatmaps',
  },
  {
    id: 'content',
    label: 'Content & Hooks',
    icon: Sparkles,
    description: 'Content pillars, hook archetypes, and optimal length curves',
  },
  {
    id: 'studio-funnel',
    label: 'YouTube Studio Funnel',
    icon: PlayCircle,
    description: 'Shorts vs Long-Form split, Impressions CTR sweet spot, and retention',
  },
];

interface AnalyticsPageProps {
  dataset: DatasetEntry;
  datasets: DatasetEntry[];
  onSelectDataset: (id: string) => void;
  onUpdateDataset?: (entry: DatasetEntry) => void;
  percentiles: number[];
  onPercentilesChange: (next: number[]) => void;
  binCount: number;
  onBinCountChange: (bins: number) => void;
  showKde: boolean;
  onToggleKde: () => void;
  showMarkers: boolean;
  onToggleMarkers: () => void;
  onSendTitleToStudio: (title: string) => void;
  onNavigate?: (page: PageId) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({
  dataset,
  datasets,
  onSelectDataset,
  onUpdateDataset,
  percentiles,
  onPercentilesChange,
  binCount,
  onBinCountChange,
  showKde,
  onToggleKde,
  showMarkers,
  onToggleMarkers,
  onSendTitleToStudio,
  onNavigate,
  onNotify,
}) => {
  const [analyticsTab, setAnalyticsTab] = useState<AnalyticsSubTab>('distribution');
  const [showPercentileLines, setShowPercentileLines] = useState(true);
  const [minFilter, setMinFilter] = useState<string>('');
  const [maxFilter, setMaxFilter] = useState<string>('');
  const [sliceKeyword, setSliceKeyword] = useState<string>('');
  const [slicePattern, setSlicePattern] = useState<string>('');
  const [sliceDateFrom, setSliceDateFrom] = useState<string>('');
  const [sliceDateTo, setSliceDateTo] = useState<string>('');
  const [corrMethod, setCorrMethod] = useState<'pearson' | 'spearman'>('spearman');
  const [outlierSideFilter, setOutlierSideFilter] = useState<'all' | 'low' | 'high'>('all');
  const [outlierSearch, setOutlierSearch] = useState('');
  const [selectedBin, setSelectedBin] = useState<SelectedHistogramBin | null>(null);
  const [presets, setPresets] = useState<AnalyticsFilterPreset[]>(() => loadAnalyticsPresets());
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetNameInput, setPresetNameInput] = useState('');
  const [metricSnapshots, setMetricSnapshots] = useState<MetricSnapshotEntry[]>(() =>
    loadMetricSnapshots(),
  );
  const outlierTableRef = useRef<HTMLDivElement | null>(null);
  const [compareDatasetId, setCompareDatasetId] = useState<string>(() => {
    const other = datasets.find((d) => d.id !== dataset.id);
    return other ? other.id : dataset.id;
  });

  useEffect(() => {
    const syncSnapshots = () => setMetricSnapshots(loadMetricSnapshots());
    window.addEventListener('ta-snapshots-updated', syncSnapshots);
    window.addEventListener('storage', syncSnapshots);
    return () => {
      window.removeEventListener('ta-snapshots-updated', syncSnapshots);
      window.removeEventListener('storage', syncSnapshots);
    };
  }, []);

  useEffect(() => {
    setSelectedBin(null);
  }, [dataset.id, binCount, minFilter, maxFilter, sliceKeyword, slicePattern, sliceDateFrom, sliceDateTo]);

  const jumpToOutliers = (side: 'all' | 'low' | 'high') => {
    setOutlierSideFilter(side);
    setTimeout(() => {
      outlierTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 20);
  };

  const hasSubgroupSlice =
    sliceKeyword.trim() !== '' ||
    slicePattern !== '' ||
    sliceDateFrom !== '' ||
    sliceDateTo !== '';

  const hasAnyDates = useMemo(
    () => dataset.records.some((r) => Boolean(r.publishedAt)),
    [dataset.records],
  );

  const slicedRecords = useMemo(() => {
    if (dataset.records.length === 0) return [];
    const base = hasSubgroupSlice
      ? sliceDatasetRecords(dataset.records, {
          keyword: sliceKeyword,
          patternId: slicePattern,
          dateFrom: sliceDateFrom,
          dateTo: sliceDateTo,
        })
      : dataset.records;
    const minVal = minFilter.trim() === '' ? -Infinity : Number(minFilter);
    const maxVal = maxFilter.trim() === '' ? Infinity : Number(maxFilter);
    if (!Number.isFinite(minVal) && minVal !== -Infinity) return base;
    if (!Number.isFinite(maxVal) && maxVal !== Infinity) return base;
    if (minVal === -Infinity && maxVal === Infinity) return base;
    return base.filter((r) => r.length >= minVal && r.length <= maxVal);
  }, [dataset.records, hasSubgroupSlice, sliceKeyword, slicePattern, sliceDateFrom, sliceDateTo, minFilter, maxFilter]);

  const filteredLengths = useMemo(() => {
    if (dataset.records.length > 0) {
      return slicedRecords.map((r) => r.length);
    }
    const minVal = minFilter.trim() === '' ? -Infinity : Number(minFilter);
    const maxVal = maxFilter.trim() === '' ? Infinity : Number(maxFilter);
    if (!Number.isFinite(minVal) && minVal !== -Infinity) return dataset.lengths;
    if (!Number.isFinite(maxVal) && maxVal !== Infinity) return dataset.lengths;
    if (minVal === -Infinity && maxVal === Infinity) return dataset.lengths;
    return dataset.lengths.filter((len) => len >= minVal && len <= maxVal);
  }, [dataset.records.length, slicedRecords, dataset.lengths, minFilter, maxFilter]);

  const filteredStats: FullStats | null = useMemo(
    () => computeFullStats(filteredLengths, percentiles),
    [filteredLengths, percentiles],
  );

  const compareDataset = useMemo(
    () => datasets.find((d) => d.id === compareDatasetId) ?? dataset,
    [datasets, compareDatasetId, dataset],
  );

  const compareStats = useMemo(
    () => computeFullStats(compareDataset.lengths, percentiles),
    [compareDataset.lengths, percentiles],
  );

  const activeRecords = dataset.records.length > 0 ? slicedRecords : dataset.records;

  const allOutlierRecords = useMemo(() => {
    if (!filteredStats || activeRecords.length === 0) return [];
    const { lowerFence, upperFence } = filteredStats.outliers;
    const q = outlierSearch.trim().toLowerCase();

    return activeRecords
      .filter((r) => {
        const isLow = r.length < lowerFence;
        const isHigh = r.length > upperFence;
        if (!isLow && !isHigh) return false;
        if (outlierSideFilter === 'low' && !isLow) return false;
        if (outlierSideFilter === 'high' && !isHigh) return false;
        if (q && !r.title.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.length - a.length);
  }, [filteredStats, activeRecords, outlierSideFilter, outlierSearch]);

  const trendAnalysis = useMemo(() => analyzeTrends(activeRecords), [activeRecords]);
  const heatmapResult = useMemo(
    () => analyzePublishingHeatmap(activeRecords),
    [activeRecords],
  );
  const availableOutcomeKeys = useMemo(
    () => Object.keys(dataset.availableOutcomeColumns ?? {}),
    [dataset.availableOutcomeColumns],
  );

  const outcomeLabel = dataset.quality.outcomeColumn || 'views';

  const outcomeCorrelation = useMemo(
    () => analyzeOutcomeCorrelation(activeRecords, outcomeLabel),
    [activeRecords, outcomeLabel],
  );

  const patternOutcomeStats = useMemo(() => {
    if (!outcomeCorrelation.hasOutcomes || activeRecords.length === 0) return [];
    return analyzeKeywordIntelligence(activeRecords, [], []).patterns;
  }, [activeRecords, outcomeCorrelation.hasOutcomes]);

  const normality = useMemo(
    () => computeNormalityAndQqPlot(filteredLengths),
    [filteredLengths],
  );

  const bootstrapCis = useMemo(
    () => computeBootstrapCIs(filteredLengths, 1000),
    [filteredLengths],
  );

  const regression = useMemo(
    () =>
      outcomeCorrelation.hasOutcomes
        ? runPatternOutcomeRegression(activeRecords, outcomeLabel)
        : null,
    [activeRecords, outcomeLabel, outcomeCorrelation.hasOutcomes],
  );

  const cohortComparison = useMemo(
    () =>
      outcomeCorrelation.hasOutcomes
        ? compareTopVsBottomPerformers(activeRecords, outcomeLabel)
        : null,
    [activeRecords, outcomeLabel, outcomeCorrelation.hasOutcomes],
  );

  const correlationMatrix = useMemo(
    () => computeFeatureCorrelationMatrix(activeRecords, outcomeLabel, corrMethod),
    [activeRecords, outcomeLabel, corrMethod],
  );

  const paretoResult = useMemo(
    () =>
      outcomeCorrelation.hasOutcomes
        ? computeOutcomePareto(activeRecords, outcomeLabel)
        : null,
    [activeRecords, outcomeLabel, outcomeCorrelation.hasOutcomes],
  );

  const contentPillars = useMemo(
    () => clusterTitlesIntoPillars(activeRecords, outcomeLabel),
    [activeRecords, outcomeLabel],
  );

  const optimalLengthCurve = useMemo(
    () =>
      outcomeCorrelation.hasOutcomes
        ? computeOptimalLengthCurve(activeRecords, outcomeLabel)
        : null,
    [activeRecords, outcomeLabel, outcomeCorrelation.hasOutcomes],
  );

  const hookArchetypes = useMemo(
    () => analyzeHookArchetypes(activeRecords, outcomeLabel),
    [activeRecords, outcomeLabel],
  );

  const isFiltered = minFilter.trim() !== '' || maxFilter.trim() !== '' || hasSubgroupSlice;

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const name = presetNameInput.trim();
    if (!name) return;
    const nextPreset: AnalyticsFilterPreset = {
      id: `ap-${Date.now()}`,
      name,
      minLen: minFilter,
      maxLen: maxFilter,
      keyword: sliceKeyword,
      patternId: slicePattern,
      dateFrom: sliceDateFrom,
      dateTo: sliceDateTo,
      createdAt: new Date().toISOString(),
    };
    const next = [nextPreset, ...presets].slice(0, 30);
    setPresets(next);
    saveAnalyticsPresets(next);
    setPresetNameInput('');
    setSavingPreset(false);
    onNotify('success', `Saved preset "${name}"`);
  };

  const applyPreset = (p: AnalyticsFilterPreset) => {
    setMinFilter(p.minLen);
    setMaxFilter(p.maxLen);
    setSliceKeyword(p.keyword);
    setSlicePattern(p.patternId);
    setSliceDateFrom(p.dateFrom);
    setSliceDateTo(p.dateTo);
    onNotify('info', `Applied preset "${p.name}"`);
  };

  const deletePreset = (id: string) => {
    const next = presets.filter((p) => p.id !== id);
    setPresets(next);
    saveAnalyticsPresets(next);
  };

  return (
    <div className="space-y-6">
      {/* Analytics Controls Bar */}
      <section className="surface-card rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Advanced Distribution Analytics
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Filter character ranges, inspect quartiles and Tukey outliers, analyze temporal
              trends, and compare datasets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>Dataset:</span>
              <select
                value={dataset.id}
                onChange={(e) => onSelectDataset(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {datasets.map((ds) => (
                  <option key={ds.id} value={ds.id}>
                    {ds.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-600 dark:text-slate-400">Range:</span>
              <input
                type="number"
                min={0}
                value={minFilter}
                onChange={(e) => setMinFilter(e.target.value)}
                placeholder="Min"
                aria-label="Minimum character length filter"
                className="w-16 px-2 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
              <span className="text-slate-400">–</span>
              <input
                type="number"
                min={0}
                value={maxFilter}
                onChange={(e) => setMaxFilter(e.target.value)}
                placeholder="Max"
                aria-label="Maximum character length filter"
                className="w-16 px-2 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
              {isFiltered && (
                <button
                  type="button"
                  onClick={() => {
                    setMinFilter('');
                    setMaxFilter('');
                    setSliceKeyword('');
                    setSlicePattern('');
                    setSliceDateFrom('');
                    setSliceDateTo('');
                  }}
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline ml-1 cursor-pointer"
                >
                  Clear all
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Subgroup Slicing Filter Bar */}
        {dataset.records.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-medium text-slate-600 dark:text-slate-400">Slice subgroup:</span>
            <input
              type="search"
              value={sliceKeyword}
              onChange={(e) => setSliceKeyword(e.target.value)}
              placeholder="Contains keyword..."
              aria-label="Slice titles containing keyword"
              className="w-44 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <select
              value={slicePattern}
              onChange={(e) => setSlicePattern(e.target.value)}
              aria-label="Slice titles by structural pattern"
              className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 cursor-pointer"
            >
              <option value="">All patterns</option>
              <option value="numbers">Has numbers</option>
              <option value="question">Question (?)</option>
              <option value="brackets">Brackets () / []</option>
              <option value="divider">Divider (: | —)</option>
              <option value="exclamation">Exclamation (!)</option>
              <option value="allcaps">ALL-CAPS word</option>
              <option value="year">Year (20xx)</option>
            </select>
            {hasAnyDates && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={sliceDateFrom}
                  onChange={(e) => setSliceDateFrom(e.target.value)}
                  aria-label="Slice start date"
                  className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
                <span className="text-slate-400">to</span>
                <input
                  type="date"
                  value={sliceDateTo}
                  onChange={(e) => setSliceDateTo(e.target.value)}
                  aria-label="Slice end date"
                  className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
            )}
          </div>
        )}

        {/* Saved Filter Presets */}
        {(presets.length > 0 || isFiltered || savingPreset) && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-400">
              <Bookmark className="w-3.5 h-3.5" />
              Presets:
            </span>
            {presets.map((p) => (
              <span
                key={p.id}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-2 pr-1 py-0.5 text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="font-medium text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                >
                  {p.name}
                </button>
                <button
                  type="button"
                  onClick={() => deletePreset(p.id)}
                  aria-label={`Delete preset ${p.name}`}
                  className="text-slate-400 hover:text-rose-500 p-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            {savingPreset ? (
              <form onSubmit={handleSavePreset} className="inline-flex items-center gap-1.5">
                <input
                  type="text"
                  value={presetNameInput}
                  onChange={(e) => setPresetNameInput(e.target.value)}
                  placeholder="Preset name..."
                  autoFocus
                  className="w-36 px-2 py-1 text-[11px] bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 rounded-md text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="px-2 py-1 text-[11px] font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-md cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSavingPreset(false);
                    setPresetNameInput('');
                  }}
                  className="px-1.5 py-1 text-[11px] text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
              </form>
            ) : (
              isFiltered && (
                <button
                  type="button"
                  onClick={() => setSavingPreset(true)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-dashed border-indigo-300 dark:border-indigo-700 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                >
                  + Save current filters
                </button>
              )
            )}
          </div>
        )}

        {isFiltered && (
          <p className="text-xs font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-3">
            Active filter: showing {filteredLengths.length.toLocaleString()} of{' '}
            {dataset.lengths.length.toLocaleString()} observations.
          </p>
        )}
      </section>

      {/* Sub-Tab Navigation Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {ANALYTICS_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = analyticsTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAnalyticsTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer transition-all ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Histogram + Describe Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8">
          <HistogramChart
            lengths={filteredLengths}
            mean={filteredStats?.mean ?? 0}
            median={filteredStats?.median ?? 0}
            binCount={binCount}
            onBinCountChange={onBinCountChange}
            showKde={showKde}
            onToggleKde={onToggleKde}
            showMarkers={showMarkers}
            onToggleMarkers={onToggleMarkers}
            showPercentileLines={showPercentileLines}
            onTogglePercentileLines={() => setShowPercentileLines((v) => !v)}
            percentiles={filteredStats?.percentiles ?? []}
            title="Histogram & Density Overlay"
            selectedBinIndex={selectedBin?.index ?? null}
            onSelectBin={(bin, isLast) =>
              setSelectedBin((prev) =>
                prev?.index === bin.index
                  ? null
                  : {
                      index: bin.index,
                      x0: bin.x0,
                      x1: bin.x1,
                      count: bin.count,
                      percentage: bin.percentage,
                      isLast,
                    },
              )
            }
          />
          {selectedBin && (
            <BinDrillDownPanel
              dataset={dataset}
              selectedBin={selectedBin}
              onClose={() => setSelectedBin(null)}
              onSendTitleToStudio={onSendTitleToStudio}
              onNavigate={onNavigate}
            />
          )}
        </div>

        <div className="xl:col-span-4">
          <DescribeTable
            stats={filteredStats}
            isNotebookBaseline={dataset.id === 'builtin-russia-baseline' && !isFiltered}
            percentiles={percentiles}
            onPercentilesChange={onPercentilesChange}
          />
        </div>
      </div>

      {/* Box Plot + ECDF */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <BoxPlotChart stats={filteredStats} />
        <EcdfChart stats={filteredStats} />
      </div>

      {/* Bootstrap 95% CIs + Normality Diagnostics & Q-Q Plot */}
      {(bootstrapCis || normality) && (
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Normality Tests & Q-Q Plot */}
          {normality && (
            <div className="xl:col-span-7 surface-card rounded-xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Normality Diagnostics &amp; Q-Q Plot
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Checks how closely title lengths follow a Gaussian distribution (n ={' '}
                    {normality.n.toLocaleString()}).
                  </p>
                </div>
                <span
                  className={`text-xs font-mono font-semibold px-2.5 py-1 rounded-md border self-start sm:self-auto ${
                    normality.isNormal05
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                  }`}
                >
                  {normality.isNormal05 ? 'Consistent w/ Normal' : 'Non-Normal (p < 0.05)'}
                </span>
              </div>

              <QqPlotChart result={normality} />

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400">Jarque-Bera</div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {normality.jarqueBeraStat.toFixed(2)}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    p = {formatPValue(normality.jarqueBeraP)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400">Anderson-Darling</div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {normality.andersonDarlingStat.toFixed(3)}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    p = {formatPValue(normality.andersonDarlingP)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400">Skewness</div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {normality.skewness >= 0 ? '+' : ''}
                    {normality.skewness.toFixed(3)}
                  </div>
                  <div className="text-[11px] text-slate-500">0 = symmetric</div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400">Excess Kurtosis</div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {normality.excessKurtosis >= 0 ? '+' : ''}
                    {normality.excessKurtosis.toFixed(3)}
                  </div>
                  <div className="text-[11px] text-slate-500">0 = normal tails</div>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {normality.verdict}
              </p>
            </div>
          )}

          {/* Bootstrap 95% Confidence Intervals */}
          {bootstrapCis && (
            <div className="xl:col-span-5 surface-card rounded-xl p-6 space-y-4">
              <div className="pb-3 border-b border-slate-100 dark:border-slate-800/80">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Bootstrap 95% Confidence Intervals
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Deterministic percentile bootstrap ({bootstrapCis.iterations.toLocaleString()}{' '}
                  resamples, n = {bootstrapCis.sampleSize.toLocaleString()}).
                </p>
              </div>

              {[
                { label: 'Mean Title Length', data: bootstrapCis.mean, color: 'bg-indigo-500' },
                { label: 'Median Title Length', data: bootstrapCis.median, color: 'bg-emerald-500' },
              ].map((item) => {
                const pad = Math.max(0.5, (item.data.ci95High - item.data.ci95Low) * 0.45);
                const axisMin = item.data.ci95Low - pad;
                const axisMax = item.data.ci95High + pad;
                const span = Math.max(0.1, axisMax - axisMin);
                const leftPct = ((item.data.ci95Low - axisMin) / span) * 100;
                const widthPct = Math.max(4, ((item.data.ci95High - item.data.ci95Low) / span) * 100);
                const midPct = ((item.data.estimate - axisMin) / span) * 100;

                return (
                  <div
                    key={item.label}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {item.label}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                        {item.data.estimate.toFixed(2)} chars
                      </span>
                    </div>

                    <div className="relative h-5 flex items-center">
                      <div className="w-full h-1 rounded-full bg-slate-200 dark:bg-slate-800" />
                      <div
                        className={`absolute h-2.5 rounded-full opacity-80 ${item.color}`}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      />
                      <div
                        className="absolute w-2.5 h-4 rounded-sm bg-slate-900 dark:bg-white -translate-x-1/2"
                        style={{ left: `${midPct}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        95% CI: [{item.data.ci95Low.toFixed(2)}, {item.data.ci95High.toFixed(2)}]
                      </span>
                      <span>SE = {item.data.seBootstrap.toFixed(3)}</span>
                    </div>
                  </div>
                );
              })}

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Non-parametric bootstrap intervals make no normality assumption and stay exact for
                skewed title distributions.
              </p>
            </div>
          )}
        </section>
      )}

      {/* Outlier Detection Details (Filterable + Exportable) */}
      {filteredStats && (
        <section className="surface-card rounded-xl p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Outlier Detection (Tukey 1.5×IQR Rule)
              </h2>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  Lower fence:{' '}
                  <span className="font-mono tabular-nums font-medium">
                    {filteredStats.outliers.lowerFence.toFixed(1)}
                  </span>
                </span>
                <span>·</span>
                <span>
                  Upper fence:{' '}
                  <span className="font-mono tabular-nums font-medium">
                    {filteredStats.outliers.upperFence.toFixed(1)}
                  </span>
                </span>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => jumpToOutliers('low')}
                  className={`font-mono tabular-nums underline-offset-2 hover:underline cursor-pointer ${
                    outlierSideFilter === 'low'
                      ? 'font-semibold text-amber-700 dark:text-amber-300 underline'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  Lower: {filteredStats.outliers.lowerOutlierCount.toLocaleString()}
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => jumpToOutliers('high')}
                  className={`font-mono tabular-nums underline-offset-2 hover:underline cursor-pointer ${
                    outlierSideFilter === 'high'
                      ? 'font-semibold text-rose-700 dark:text-rose-300 underline'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  Upper: {filteredStats.outliers.upperOutlierCount.toLocaleString()}
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => jumpToOutliers('all')}
                  className={`font-mono tabular-nums underline-offset-2 hover:underline cursor-pointer ${
                    outlierSideFilter === 'all'
                      ? 'font-semibold text-indigo-700 dark:text-indigo-300 underline'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Total: {filteredStats.outliers.totalOutlierCount.toLocaleString()} (
                  {filteredStats.outliers.outlierPercentage.toFixed(2)}%)
                </button>
              </div>
            </div>

            {dataset.records.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 text-xs">
                  {(['all', 'low', 'high'] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setOutlierSideFilter(side)}
                      className={`px-2.5 py-1 rounded-md capitalize font-medium cursor-pointer ${
                        outlierSideFilter === side
                          ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {side === 'all' ? 'All' : `${side} only`}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={allOutlierRecords.length === 0}
                  onClick={() => {
                    exportOutliersCsv(dataset, filteredStats, allOutlierRecords);
                    onNotify('success', 'Exported Outlier Titles CSV');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export ({allOutlierRecords.length})
                </button>
              </div>
            )}
          </div>

          {dataset.records.length > 0 ? (
            <>
              <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative max-w-sm flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={outlierSearch}
                    onChange={(e) => setOutlierSearch(e.target.value)}
                    placeholder="Filter outlier titles..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Showing {Math.min(allOutlierRecords.length, 30)} of{' '}
                  {allOutlierRecords.length.toLocaleString()} matching outliers
                </span>
              </div>

              {allOutlierRecords.length > 0 ? (
                <div
                  ref={outlierTableRef}
                  className="mt-3 overflow-x-auto max-h-80 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg"
                >
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0">
                      <tr className="text-slate-500 dark:text-slate-400">
                        <th className="py-2 px-3 text-left font-medium">Outlier Title</th>
                        <th className="py-2 px-3 text-right font-medium w-20">Length</th>
                        <th className="py-2 px-3 text-right font-medium w-24">Deviation</th>
                        <th className="py-2 px-3 text-right font-medium w-20">Side</th>
                        <th className="py-2 px-3 text-right font-medium w-20">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {allOutlierRecords.slice(0, 30).map((rec) => {
                        const isLow = rec.length < filteredStats.outliers.lowerFence;
                        const deviation = isLow
                          ? filteredStats.outliers.lowerFence - rec.length
                          : rec.length - filteredStats.outliers.upperFence;
                        return (
                          <tr key={rec.id} data-outlier-side={isLow ? 'low' : 'high'}>
                            <td className="py-2 px-3 text-slate-800 dark:text-slate-200 max-w-lg truncate">
                              {rec.title}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                              {rec.length}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              +{deviation.toFixed(1)}
                            </td>
                            <td
                              className={`py-2 px-3 text-right font-mono font-medium ${
                                isLow
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isLow ? 'Short' : 'Long'}
                            </td>
                            <td className="py-2 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  onSendTitleToStudio(rec.title);
                                  onNavigate?.('title-studio');
                                }}
                                className="inline-flex items-center gap-1 font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap"
                              >
                                <PenTool className="w-3 h-3" />
                                Test
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                  No statistical outliers match the active filter criteria.
                </p>
              )}
            </>
          ) : (
            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              This baseline dataset stores numeric lengths only; upload a CSV dataset to inspect,
              filter, and export individual outlier title strings.
            </p>
          )}
        </section>
      )}

      {/* Temporal Trend Analysis */}
      <section className="space-y-4">
        <div className="surface-card rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Temporal Trend Analysis
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Analyzes title length over time, 3-period moving averages, and period shifts when
                  dates are present.
                </p>
              </div>
            </div>
            {trendAnalysis.hasDates && (
              <span className="text-xs font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {trendAnalysis.datedCount.toLocaleString()} dated records ·{' '}
                {trendAnalysis.buckets.length} periods
              </span>
            )}
          </div>

          {!trendAnalysis.hasDates ? (
            <div className="py-8 flex flex-col items-center text-center gap-2">
              <Calendar className="w-6 h-6 text-slate-400" />
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                No valid date column detected in “{dataset.name}”
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg">
                Import a CSV with a date column (such as <code className="font-mono">publish_time</code>,{' '}
                <code className="font-mono">trending_date</code>, or <code className="font-mono">date</code>)
                in Dataset Explorer to unlock time-series trends and moving averages.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-5">
              {trendAnalysis.earlierPeriod && trendAnalysis.recentPeriod && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Earlier Half ({trendAnalysis.earlierPeriod.label})
                    </div>
                    <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {trendAnalysis.earlierPeriod.mean.toFixed(1)} avg chars
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      Median {trendAnalysis.earlierPeriod.median.toFixed(1)} ·{' '}
                      {trendAnalysis.earlierPeriod.count.toLocaleString()} titles
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Recent Half ({trendAnalysis.recentPeriod.label})
                    </div>
                    <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {trendAnalysis.recentPeriod.mean.toFixed(1)} avg chars
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      Median {trendAnalysis.recentPeriod.median.toFixed(1)} ·{' '}
                      {trendAnalysis.recentPeriod.count.toLocaleString()} titles
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Observed Period Shift
                    </div>
                    <div className="mt-1 text-lg font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                      {(trendAnalysis.meanShift ?? 0) >= 0 ? '+' : ''}
                      {(trendAnalysis.meanShift ?? 0).toFixed(1)} mean chars
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      Median shift: {(trendAnalysis.medianShift ?? 0) >= 0 ? '+' : ''}
                      {(trendAnalysis.medianShift ?? 0).toFixed(1)} chars
                    </div>
                  </div>
                </div>
              )}

              <TrendTimeSeriesChart
                buckets={trendAnalysis.buckets}
                granularity={trendAnalysis.granularity}
                outcomeLabel={dataset.quality.outcomeColumn || 'views'}
              />

              <PublishingHeatmapChart
                result={heatmapResult}
                outcomeLabel={dataset.quality.outcomeColumn || 'views'}
              />

              {trendAnalysis.patternShifts.length > 0 && (
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {trendAnalysis.patternShifts.map((note, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <SnapshotProjectionChart
          snapshots={metricSnapshots}
          activeDatasetId={dataset.id}
          activeDatasetName={dataset.name}
          canCaptureCurrent={Boolean(filteredStats)}
          onCaptureCurrent={() => {
            if (!filteredStats) return;
            const outVals = activeRecords
              .map((r) => r.views)
              .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0)
              .sort((a, b) => a - b);
            const now = new Date();
            const entry: MetricSnapshotEntry = {
              id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              datasetId: dataset.id,
              datasetName: dataset.name,
              label: `${now.toISOString().slice(0, 10)} (${dataset.name.slice(0, 20)})`,
              capturedAt: now.toISOString(),
              count: filteredStats.count,
              mean: filteredStats.mean,
              median: filteredStats.median,
              std: filteredStats.std,
              q1: filteredStats.q1,
              q3: filteredStats.q3,
              iqr: filteredStats.iqr,
              outlierPct: filteredStats.outliers.outlierPercentage,
              ...(outVals.length > 0
                ? {
                    outcomeLabel: dataset.quality.outcomeColumn || 'views',
                    medianOutcome: computeQuantileFromSorted(outVals, 0.5),
                    meanOutcome: outVals.reduce((a, b) => a + b, 0) / outVals.length,
                  }
                : {}),
            };
            const next = [entry, ...metricSnapshots].slice(0, 100);
            setMetricSnapshots(next);
            saveMetricSnapshots(next);
            onNotify('success', `Captured snapshot "${entry.label}"`);
          }}
        />
      </section>

      {/* Outcome Correlation & Scatter Analysis */}
      <section className="space-y-4">
        <div className="surface-card rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Length vs. Outcome Correlation Analysis
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pearson r, Spearman rho, OLS regression trendline, and bucketed averages using
                  mapped numeric metrics ({dataset.quality.outcomeColumn ?? 'views / likes'}).
                </p>
              </div>
            </div>

            {onUpdateDataset && !dataset.isBuiltIn && availableOutcomeKeys.length >= 2 && (
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 shrink-0">
                <span>Outcome metric:</span>
                <select
                  value={dataset.quality.outcomeColumn ?? availableOutcomeKeys[0]}
                  onChange={(e) => {
                    const col = e.target.value;
                    onUpdateDataset(switchDatasetOutcomeColumn(dataset, col));
                    onNotify('success', `Switched outcome metric to "${col}"`);
                  }}
                  aria-label="Switch active outcome metric column"
                  className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  {availableOutcomeKeys.map((key) => (
                    <option key={key} value={key}>
                      {key}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {!outcomeCorrelation.hasOutcomes ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-3">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No numeric outcome column mapped in {dataset.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
                {outcomeCorrelation.interpretation} This platform never invents view counts or
                likes. Import a CSV with a <code className="font-mono">views</code>,{' '}
                <code className="font-mono">likes</code>, or <code className="font-mono">score</code>{' '}
                column, or download our sample CSV with dates and views to explore correlation charts.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const filename = exportSampleYouTubeCsv();
                    onNotify('success', 'Downloaded Sample CSV', filename);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Sample CSV (Dates + Views)
                </button>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('dataset-explorer')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg cursor-pointer"
                  >
                    Open Dataset Explorer
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Correlation Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      Pearson r (Linear)
                    </span>
                    <span className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                      {outcomeCorrelation.pearson?.strength ?? 'N/A'}
                    </span>
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                    {outcomeCorrelation.pearson
                      ? `${outcomeCorrelation.pearson.coefficient >= 0 ? '+' : ''}${outcomeCorrelation.pearson.coefficient.toFixed(3)}`
                      : 'N/A'}
                  </div>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {outcomeCorrelation.pearson
                      ? `t = ${outcomeCorrelation.pearson.tStatistic.toFixed(2)}, p = ${formatPValue(outcomeCorrelation.pearson.pValue)} (df = ${outcomeCorrelation.pearson.df})`
                      : 'Zero variance'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      Spearman rho (Rank)
                    </span>
                    <span className="font-mono text-[11px] text-violet-600 dark:text-violet-400">
                      {outcomeCorrelation.spearman?.strength ?? 'N/A'}
                    </span>
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                    {outcomeCorrelation.spearman
                      ? `${outcomeCorrelation.spearman.coefficient >= 0 ? '+' : ''}${outcomeCorrelation.spearman.coefficient.toFixed(3)}`
                      : 'N/A'}
                  </div>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {outcomeCorrelation.spearman
                      ? `t = ${outcomeCorrelation.spearman.tStatistic.toFixed(2)}, p = ${formatPValue(outcomeCorrelation.spearman.pValue)} (robust to outliers)`
                      : 'Zero variance'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      Pearson r (Log10)
                    </span>
                    <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                      {outcomeCorrelation.pearsonLog?.strength ?? 'N/A'}
                    </span>
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                    {outcomeCorrelation.pearsonLog
                      ? `${outcomeCorrelation.pearsonLog.coefficient >= 0 ? '+' : ''}${outcomeCorrelation.pearsonLog.coefficient.toFixed(3)}`
                      : 'N/A'}
                  </div>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {outcomeCorrelation.pearsonLog && outcomeCorrelation.logRegression
                      ? `R² = ${outcomeCorrelation.logRegression.rSquared.toFixed(3)}, p = ${formatPValue(outcomeCorrelation.pearsonLog.pValue)}`
                      : 'Skew-adjusted'}
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {outcomeCorrelation.interpretation}
              </p>
            </>
          )}
        </div>

        {outcomeCorrelation.hasOutcomes && (
          <OutcomeScatterChart
            result={outcomeCorrelation}
            onSendTitleToStudio={(title) => {
              onSendTitleToStudio(title);
              onNavigate?.('title-studio');
            }}
          />
        )}

        {outcomeCorrelation.hasOutcomes && patternOutcomeStats.some((p) => p.withOutcomeCount > 0) && (
          <div className="surface-card rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Structural Pattern Outcome Impact (With vs. Without)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Median and mean {dataset.quality.outcomeColumn || 'views'} for titles containing
                  each structural feature vs. titles without it (Mann-Whitney U two-sided test;
                  descriptive only).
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
                    <th className="py-2.5 px-3 text-right font-medium">MWU p-value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                  {patternOutcomeStats.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-3 font-sans font-medium text-slate-900 dark:text-slate-100">
                        {p.label}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-600 dark:text-slate-300">
                        {p.withOutcomeCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                        {p.withMedianOutcome !== null
                          ? formatOutcomeCompact(p.withMedianOutcome)
                          : '—'}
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
          </div>
        )}

        {/* Multiple OLS Regression predicting log10(outcome + 1) */}
        {outcomeCorrelation.hasOutcomes && regression && (
          <div className="surface-card rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Multiple Regression: Length &amp; Patterns Predicting log10({regression.outcomeLabel} + 1)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Controls for all active features simultaneously (OLS, n ={' '}
                  {regression.n.toLocaleString()}). Observational association only, not causal.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[11px]">
                <span className="px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  R² = {regression.rSquared.toFixed(3)}
                </span>
                <span className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  Adj R² = {regression.adjustedRSquared.toFixed(3)}
                </span>
                <span className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  F = {regression.fStatistic.toFixed(2)} (p = {formatPValue(regression.fPValue)})
                </span>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 px-3 text-left font-medium">Predictor</th>
                    <th className="py-2.5 px-3 text-right font-medium">Coef (log10)</th>
                    <th className="py-2.5 px-3 text-right font-medium">Est. % Diff</th>
                    <th className="py-2.5 px-3 text-right font-medium">Std. Err</th>
                    <th className="py-2.5 px-3 text-right font-medium">t-Stat</th>
                    <th className="py-2.5 px-3 text-right font-medium">p-value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                  {regression.coefficients.map((coef) => (
                    <tr key={coef.id}>
                      <td className="py-2.5 px-3 font-sans font-medium text-slate-900 dark:text-slate-100">
                        {coef.label}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-800 dark:text-slate-200">
                        {coef.estimate >= 0 ? '+' : ''}
                        {coef.estimate.toFixed(4)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-semibold ${
                          coef.pctImpact === null
                            ? 'text-slate-400'
                            : coef.significant05
                              ? coef.pctImpact >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {coef.pctImpact !== null
                          ? `${coef.pctImpact >= 0 ? '+' : ''}${coef.pctImpact.toFixed(1)}%`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400">
                        {coef.stdError.toFixed(4)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                        {coef.tStatistic.toFixed(2)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right ${
                          coef.significant05
                            ? 'font-semibold text-indigo-600 dark:text-indigo-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatPValue(coef.pValue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {regression.interpretation}
              {regression.omittedPredictors.length > 0 && (
                <span className="text-slate-400 dark:text-slate-500">
                  {' '}
                  Omitted rare/constant predictors: {regression.omittedPredictors.join(', ')}.
                </span>
              )}
            </p>

            {regression.vifWarnings.length > 0 && (
              <div
                className={`p-3.5 rounded-lg border text-xs flex items-start gap-2.5 ${
                  regression.vifWarnings.some((w) => w.level === 'high')
                    ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
                    : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Multicollinearity Warning (VIF ≥ 5)
                  </p>
                  <p className="text-[11px] leading-relaxed">
                    Correlated predictors inflate standard errors and can make individual coefficients unstable:{' '}
                    {regression.vifWarnings
                      .map((w) => `${w.label} (VIF ${w.vif.toFixed(1)}, ${w.level})`)
                      .join(', ')}
                    .
                  </p>
                </div>
              </div>
            )}

            <ResidualPlotChart result={regression} />
          </div>
        )}
      </section>

      {/* Subgroup Cohort Comparison, Feature Correlation Matrix & Outcome Pareto */}
      {(cohortComparison || correlationMatrix || paretoResult) && (
        <section className="space-y-6">
          {cohortComparison && (
            <TopBottomCohortCard
              comparison={cohortComparison}
              onSendTitleToStudio={(title) => {
                onSendTitleToStudio(title);
                onNavigate?.('title-studio');
              }}
            />
          )}

          {correlationMatrix && (
            <FeatureCorrelationMatrix
              result={correlationMatrix}
              method={corrMethod}
              onMethodChange={setCorrMethod}
            />
          )}

          {paretoResult && <ParetoConcentrationChart result={paretoResult} />}
        </section>
      )}

      {/* Content Intelligence: Sweet-Spot Curve, Content Pillars & Hook Archetypes */}
      {(optimalLengthCurve || contentPillars.pillars.length > 0 || hookArchetypes.archetypes.some((a) => a.count > 0)) && (
        <section className="space-y-6">
          {optimalLengthCurve && (
            <OptimalLengthCurveChart result={optimalLengthCurve} />
          )}

          {contentPillars.pillars.length > 0 && (
            <ContentPillarsCard
              result={contentPillars}
              onFilterKeyword={(term) => {
                setSliceKeyword(term);
                onNotify('info', `Filtered Analytics to pillar "${term}"`);
              }}
              onSendTitleToStudio={(title) => {
                onSendTitleToStudio(title);
                onNavigate?.('title-studio');
              }}
            />
          )}

          {hookArchetypes.archetypes.some((a) => a.count > 0) && (
            <HookArchetypesCard
              result={hookArchetypes}
              onSendTitleToStudio={(title) => {
                onSendTitleToStudio(title);
                onNavigate?.('title-studio');
              }}
            />
          )}
        </section>
      )}

      {analyticsTab === 'studio-funnel' && (
        <div className="space-y-6">
          <YouTubeStudioFunnelCard
            records={dataset.records}
            onJumpToPipeline={() => onNavigate?.('title-studio')}
            onNotify={(title, desc) => onNotify('success', title, desc)}
          />

          {/* Quick Side-by-Side Comparison */}
          <section className="space-y-4">
            <div className="surface-card rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Quick Dataset Density Comparison
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Compare <span className="font-medium">{dataset.name}</span> against any other loaded
                  dataset.
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span>Compare with:</span>
                <select
                  value={compareDataset.id}
                  onChange={(e) => setCompareDatasetId(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  {datasets.map((ds) => (
                    <option key={ds.id} value={ds.id}>
                      {ds.name} ({ds.lengths.length.toLocaleString()})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <ComparisonOverlayChart
              primary={dataset}
              secondary={compareDataset}
              binCount={binCount}
            />

            {filteredStats && compareStats && (
              <div className="surface-card rounded-xl p-5 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 text-left font-medium">Metric</th>
                      <th className="py-2 text-right font-medium">{dataset.name}</th>
                      <th className="py-2 text-right font-medium">{compareDataset.name}</th>
                      <th className="py-2 text-right font-medium">Difference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                    <tr>
                      <td className="py-2 text-slate-600 dark:text-slate-400">Count</td>
                      <td className="py-2 text-right text-slate-900 dark:text-slate-100">
                        {filteredStats.count.toLocaleString()}
                      </td>
                      <td className="py-2 text-right text-slate-900 dark:text-slate-100">
                        {compareStats.count.toLocaleString()}
                      </td>
                      <td className="py-2 text-right text-slate-500">
                        {(filteredStats.count - compareStats.count).toLocaleString()}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 text-slate-600 dark:text-slate-400">Mean</td>
                      <td className="py-2 text-right text-slate-900 dark:text-slate-100">
                        {filteredStats.mean.toFixed(2)}
                      </td>
                      <td className="py-2 text-right text-slate-900 dark:text-slate-100">
                        {compareStats.mean.toFixed(2)}
                      </td>
                      <td className="py-2 text-right text-indigo-600 dark:text-indigo-400">
                        {filteredStats.mean - compareStats.mean >= 0 ? '+' : ''}
                        {(filteredStats.mean - compareStats.mean).toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 text-slate-600 dark:text-slate-400">Median (P50)</td>
                      <td className="py-2 text-right text-slate-900 dark:text-slate-100">
                        {filteredStats.median.toFixed(1)}
                      </td>
                      <td className="py-2 text-right text-slate-900 dark:text-slate-100">
                        {compareStats.median.toFixed(1)}
                      </td>
                      <td className="py-2 text-right text-indigo-600 dark:text-indigo-400">
                        {filteredStats.median - compareStats.median >= 0 ? '+' : ''}
                        {(filteredStats.median - compareStats.median).toFixed(1)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 text-slate-600 dark:text-slate-400">Std. Deviation</td>
                      <td className="py-2 text-right text-slate-900 dark:text-slate-100">
                        {filteredStats.std.toFixed(2)}
                      </td>
                      <td className="py-2 text-right text-slate-900 dark:text-slate-100">
                        {compareStats.std.toFixed(2)}
                      </td>
                      <td className="py-2 text-right text-indigo-600 dark:text-indigo-400">
                        {filteredStats.std - compareStats.std >= 0 ? '+' : ''}
                        {(filteredStats.std - compareStats.std).toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 text-slate-600 dark:text-slate-400">IQR</td>
                      <td className="py-2 text-right text-slate-900 dark:text-slate-100">
                        {filteredStats.iqr.toFixed(1)}
                      </td>
                      <td className="py-2 text-right text-slate-900 dark:text-slate-100">
                        {compareStats.iqr.toFixed(1)}
                      </td>
                      <td className="py-2 text-right text-indigo-600 dark:text-indigo-400">
                        {filteredStats.iqr - compareStats.iqr >= 0 ? '+' : ''}
                        {(filteredStats.iqr - compareStats.iqr).toFixed(1)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
