import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FileCode2,
  FileDown,
  FileSpreadsheet,
  GitCompare,
  Globe,
  Hash,
  Printer,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  DatasetEntry,
  FullStats,
  TitleScoringWeights,
  TitleVariation,
} from '../types/analysis';
import {
  analyzeSingleTitle,
  computeFullStats,
  computeHistogram,
} from '../lib/titleAnalysis';
import { analyzeKeywordIntelligence } from '../lib/keywordIntelligence';
import { analyzeOutcomeCorrelation, formatOutcomeCompact } from '../lib/outcomeCorrelation';
import { analyzePublishingHeatmap, analyzeTrends } from '../lib/trendAnalysis';
import {
  computeBootstrapCIs,
  computeNormalityAndQqPlot,
  runMultiGroupOmnibusTests,
  runPatternOutcomeRegression,
  runPostHocPairwiseTests,
} from '../lib/advancedStats';
import {
  compareTopVsBottomPerformers,
  computeFeatureCorrelationMatrix,
  computeOutcomePareto,
} from '../lib/cohortAnalysis';
import {
  analyzeHookArchetypes,
  clusterTitlesIntoPillars,
} from '../lib/contentIntelligence';
import { computeSnapshot30DayProjection } from '../lib/snapshotProjection';
import { loadAbExperiments, loadMetricSnapshots } from '../lib/storage';
import { analyzeReadability, scoreTitleWithConfig } from '../lib/titleScoring';
import {
  exportHistogramBinsCsv,
  exportJsonReport,
  exportKeywordsCsv,
  exportMultiDatasetComparisonCsv,
  exportOutliersCsv,
  exportPercentilesCsv,
  exportScoredVariationsCsv,
  exportSummaryAndPercentilesCsv,
  exportSummaryStatsCsv,
} from '../lib/exportUtils';
import {
  DEFAULT_PDF_SECTIONS,
  PdfSectionOptions,
  exportStatisticalPdfReport,
} from '../lib/pdfReport';
import { exportInteractiveHtmlReport } from '../lib/htmlReport';
import { HistogramChart } from '../components/charts/HistogramChart';

interface ReportsPageProps {
  dataset: DatasetEntry;
  datasets: DatasetEntry[];
  stats: FullStats | null;
  binCount: number;
  variations: TitleVariation[];
  scoringWeights: TitleScoringWeights;
  customStopWords: string[];
  disabledDefaultStopWords: string[];
  onNotify: (title: string, description?: string) => void;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  dataset,
  datasets,
  stats,
  binCount,
  variations,
  scoringWeights,
  customStopWords,
  disabledDefaultStopWords,
  onNotify,
}) => {
  const bins = useMemo(
    () => computeHistogram(dataset.lengths, binCount),
    [dataset.lengths, binCount],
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

  const scoredVariations = useMemo(
    () =>
      variations.map((v) => ({
        analysis: analyzeSingleTitle(v.title, stats),
        readability: analyzeReadability(v.title),
        score: scoreTitleWithConfig(
          v.title,
          stats,
          keywordIntel,
          dataset.records,
          scoringWeights,
        ),
      })),
    [variations, stats, keywordIntel, dataset.records, scoringWeights],
  );

  const outlierRecords = useMemo(() => {
    if (!stats || dataset.records.length === 0) return [];
    const { lowerFence, upperFence } = stats.outliers;
    return dataset.records.filter(
      (r) => r.length < lowerFence || r.length > upperFence,
    );
  }, [stats, dataset.records]);

  const comparisonEntries = useMemo(() => {
    return datasets
      .slice(0, 4)
      .map((ds) => ({
        dataset: ds,
        stats: computeFullStats(ds.lengths),
      }))
      .filter((x): x is { dataset: DatasetEntry; stats: FullStats } => x.stats !== null);
  }, [datasets]);

  const [pdfSections, setPdfSections] = useState<PdfSectionOptions>(
    () => ({ ...DEFAULT_PDF_SECTIONS }),
  );
  const [showPdfOptions, setShowPdfOptions] = useState(true);
  const [interactiveOpen, setInteractiveOpen] = useState(false);
  const [interactiveTab, setInteractiveTab] = useState<
    'all' | 'stats' | 'strategy' | 'hooks' | 'projection'
  >('all');
  const [interactiveSearch, setInteractiveSearch] = useState('');
  const [snapshots, setSnapshots] = useState(() => loadMetricSnapshots());

  useEffect(() => {
    const syncSnapshots = () => setSnapshots(loadMetricSnapshots());
    window.addEventListener('ta-snapshots-updated', syncSnapshots);
    return () => window.removeEventListener('ta-snapshots-updated', syncSnapshots);
  }, []);

  const outcomeCorrelation = useMemo(
    () =>
      analyzeOutcomeCorrelation(
        dataset.records,
        dataset.quality.outcomeColumn || 'views',
      ),
    [dataset.records, dataset.quality.outcomeColumn],
  );

  const trendAnalysis = useMemo(
    () => analyzeTrends(dataset.records),
    [dataset.records],
  );

  const heatmap = useMemo(
    () => analyzePublishingHeatmap(dataset.records),
    [dataset.records],
  );

  const normality = useMemo(
    () => computeNormalityAndQqPlot(dataset.lengths),
    [dataset.lengths],
  );

  const bootstrapCis = useMemo(
    () => computeBootstrapCIs(dataset.lengths, 1000),
    [dataset.lengths],
  );

  const regression = useMemo(
    () =>
      outcomeCorrelation.hasOutcomes
        ? runPatternOutcomeRegression(
            dataset.records,
            dataset.quality.outcomeColumn || 'views',
          )
        : null,
    [dataset.records, dataset.quality.outcomeColumn, outcomeCorrelation.hasOutcomes],
  );

  const omnibus = useMemo(
    () =>
      comparisonEntries.length >= 3
        ? runMultiGroupOmnibusTests(
            comparisonEntries.map((c) => ({
              name: c.dataset.name,
              values: c.dataset.lengths,
            })),
          )
        : null,
    [comparisonEntries],
  );

  const postHoc = useMemo(
    () =>
      comparisonEntries.length >= 3
        ? runPostHocPairwiseTests(
            comparisonEntries.map((c) => ({
              name: c.dataset.name,
              values: c.dataset.lengths,
            })),
          )
        : null,
    [comparisonEntries],
  );

  const outcomeLabel = dataset.quality.outcomeColumn || 'views';

  const pareto = useMemo(
    () =>
      outcomeCorrelation.hasOutcomes
        ? computeOutcomePareto(dataset.records, outcomeLabel)
        : null,
    [dataset.records, outcomeLabel, outcomeCorrelation.hasOutcomes],
  );

  const correlationMatrix = useMemo(
    () => computeFeatureCorrelationMatrix(dataset.records, outcomeLabel, 'spearman'),
    [dataset.records, outcomeLabel],
  );

  const cohortComparison = useMemo(
    () =>
      outcomeCorrelation.hasOutcomes
        ? compareTopVsBottomPerformers(dataset.records, outcomeLabel)
        : null,
    [dataset.records, outcomeLabel, outcomeCorrelation.hasOutcomes],
  );

  const abExperiments = useMemo(() => loadAbExperiments(), []);

  const contentPillars = useMemo(
    () =>
      dataset.records.length > 0
        ? clusterTitlesIntoPillars(
            dataset.records,
            outcomeLabel,
            customStopWords,
            disabledDefaultStopWords,
          )
        : null,
    [dataset.records, outcomeLabel, customStopWords, disabledDefaultStopWords],
  );

  const hookArchetypes = useMemo(
    () =>
      dataset.records.length > 0
        ? analyzeHookArchetypes(dataset.records, outcomeLabel)
        : null,
    [dataset.records, outcomeLabel],
  );

  const snapshotProjection = useMemo(() => {
    const forActive = snapshots.filter((s) => s.datasetId === dataset.id);
    const scopeId = forActive.length >= 2 ? dataset.id : 'all';
    return computeSnapshot30DayProjection(snapshots, { datasetId: scopeId });
  }, [snapshots, dataset.id]);

  const generatedTimestamp = useMemo(() => new Date().toLocaleString(), []);

  const togglePdfSection = (key: keyof PdfSectionOptions) => {
    setPdfSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const pdfSectionDefs: Array<{
    key: keyof PdfSectionOptions;
    label: string;
    available: boolean;
    hint?: string;
  }> = [
    { key: 'metadata', label: 'Dataset Metadata', available: true },
    { key: 'summaryStats', label: 'Descriptive Stats & Outliers', available: true },
    { key: 'histogramChart', label: 'Histogram & KDE Chart PNG', available: dataset.lengths.length > 0 },
    {
      key: 'normalityAndQq',
      label: 'Normal Q-Q Plot & Normality',
      available: normality !== null,
      hint: 'Requires at least 8 observations',
    },
    { key: 'percentiles', label: 'Percentile Table', available: true },
    { key: 'bins', label: 'Distribution Bins Table', available: bins.length > 0 },
    {
      key: 'trendChart',
      label: 'Temporal Trend Chart PNG',
      available: trendAnalysis.hasDates && trendAnalysis.buckets.length >= 2,
      hint: 'Requires date column',
    },
    {
      key: 'heatmapChart',
      label: 'Publishing Heatmap PNG',
      available: heatmap.hasDates,
      hint: 'Requires date column',
    },
    {
      key: 'outcomeScatterChart',
      label: 'Outcome Scatter Plot PNG',
      available: outcomeCorrelation.hasOutcomes,
      hint: 'Requires views/outcome column',
    },
    {
      key: 'outcomeCorrelation',
      label: 'Correlation & Bucket Summary',
      available: outcomeCorrelation.hasOutcomes,
      hint: 'Requires views/outcome column',
    },
    {
      key: 'patternOutcomeImpact',
      label: 'Pattern Outcome Impact Table',
      available: Boolean(
        outcomeCorrelation.hasOutcomes &&
          keywordIntel &&
          keywordIntel.patterns.some((p) => p.withOutcomeCount > 0),
      ),
      hint: 'Requires views/outcome column',
    },
    {
      key: 'bootstrapAndRegression',
      label: 'Bootstrap CIs & Regression',
      available: bootstrapCis !== null || regression !== null,
      hint: 'Requires numeric data',
    },
    {
      key: 'residualPlotChart',
      label: 'Regression Residual Plot PNG',
      available: Boolean(regression && regression.residuals.length >= 3),
      hint: 'Requires regression model',
    },
    {
      key: 'keywords',
      label: 'Keywords & Patterns',
      available: Boolean(keywordIntel && keywordIntel.unigrams.length > 0),
      hint: 'Requires text records',
    },
    {
      key: 'variations',
      label: 'Title Studio Variations',
      available: scoredVariations.length > 0,
      hint: 'No saved variations',
    },
    {
      key: 'comparisonMatrix',
      label: 'Comparison Matrix',
      available: comparisonEntries.length >= 2,
      hint: 'Requires 2+ datasets',
    },
    {
      key: 'multiBoxPlotChart',
      label: 'Multi-Dataset Box Plot PNG',
      available: comparisonEntries.length >= 2,
      hint: 'Requires 2+ datasets',
    },
    {
      key: 'hypothesisTests',
      label: 'Welch t & Mann-Whitney U',
      available: comparisonEntries.length >= 2,
      hint: 'Requires 2+ datasets',
    },
    {
      key: 'omnibusTests',
      label: 'ANOVA & Kruskal-Wallis H',
      available: omnibus !== null,
      hint: 'Requires 3+ datasets',
    },
    {
      key: 'postHocTests',
      label: 'Games-Howell & Holm Post-Hoc',
      available: postHoc !== null,
      hint: 'Requires 3+ datasets',
    },
    {
      key: 'paretoChart',
      label: 'Pareto Concentration PNG',
      available: pareto !== null,
      hint: 'Requires views/outcome column',
    },
    {
      key: 'correlationMatrixChart',
      label: 'Correlation Matrix PNG',
      available: correlationMatrix !== null,
      hint: 'Requires text records',
    },
    {
      key: 'cohortComparisonChart',
      label: 'Top vs Bottom 25% Cohort PNG',
      available: cohortComparison !== null,
      hint: 'Requires views/outcome column',
    },
    {
      key: 'datasetNotesAndTags',
      label: 'Dataset Notes & Tags',
      available: Boolean(dataset.notes?.trim() || (dataset.tags && dataset.tags.length > 0)),
      hint: 'No notes or tags saved',
    },
    {
      key: 'abExperimentLog',
      label: 'Live A/B Experiment Log',
      available: abExperiments.length > 0,
      hint: 'No A/B experiments logged',
    },
    {
      key: 'contentPillars',
      label: 'Content Pillars Table',
      available: Boolean(contentPillars && contentPillars.pillars.length > 0),
      hint: 'Requires text records',
    },
    {
      key: 'hookArchetypes',
      label: 'Hook Archetypes Table',
      available: Boolean(hookArchetypes && hookArchetypes.archetypes.length > 0),
      hint: 'Requires text records',
    },
    {
      key: 'snapshotProjectionChart',
      label: '30d Snapshot Projection PNG',
      available: snapshotProjection.hasEnoughForProjection,
      hint: 'Requires 2+ saved metric snapshots',
    },
  ];

  const enabledSectionCount = pdfSectionDefs.filter(
    (s) => s.available && pdfSections[s.key],
  ).length;

  if (!stats) {
    return (
      <div className="surface-card rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        No active dataset statistics available to generate a report.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Export Actions Bar (Hidden when printing PDF) */}
      <section className="surface-card rounded-xl p-6 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Report Center &amp; Data Exports
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Download formatted PDF reports (with embedded histogram &amp; KDE chart), combined
              stats &amp; percentile CSVs, comparison matrices, keyword reports, and outlier lists.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setShowPdfOptions((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              PDF Sections ({enabledSectionCount})
            </button>

            <button
              type="button"
              disabled={enabledSectionCount === 0}
              onClick={() => {
                const filename = exportStatisticalPdfReport({
                  dataset,
                  stats,
                  bins,
                  keywordIntel,
                  outcomeCorrelation,
                  trendAnalysis,
                  heatmap,
                  normality,
                  bootstrapCis,
                  regression,
                  omnibus,
                  postHoc,
                  pareto,
                  correlationMatrix,
                  cohortComparison,
                  abExperiments,
                  contentPillars,
                  hookArchetypes,
                  snapshotProjection,
                  scoredVariations,
                  comparisonEntries,
                  sections: pdfSections,
                });
                onNotify('Downloaded PDF Report', filename);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 disabled:opacity-40 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              Download PDF Report
            </button>

            <button
              type="button"
              onClick={() => {
                const filename = exportInteractiveHtmlReport({
                  dataset,
                  stats,
                  bins,
                  keywordIntel,
                  outcomeCorrelation,
                  contentPillars,
                  hookArchetypes,
                  snapshotProjection,
                  abExperiments,
                  scoredVariations,
                });
                onNotify('Exported Interactive HTML Report', filename);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              Export Interactive HTML
            </button>

            <button
              type="button"
              onClick={() => setInteractiveOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              Interactive View
            </button>

            <button
              type="button"
              onClick={() => {
                const filename = exportSummaryAndPercentilesCsv(dataset, stats);
                onNotify('Exported Stats & Percentiles CSV', filename);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              Stats &amp; Percentiles CSV
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print View
            </button>
          </div>
        </div>

        {/* Selectable PDF Section Toggles */}
        {showPdfOptions && (
          <div className="mt-4 p-4 rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Choose sections to include in exported PDF ({enabledSectionCount} active)
              </span>
              <div className="flex items-center gap-3 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setPdfSections({ ...DEFAULT_PDF_SECTIONS })}
                  className="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPdfSections({
                      metadata: true,
                      summaryStats: true,
                      histogramChart: true,
                      normalityAndQq: false,
                      percentiles: true,
                      bins: false,
                      trendChart: false,
                      heatmapChart: false,
                      outcomeCorrelation: false,
                      outcomeScatterChart: false,
                      patternOutcomeImpact: false,
                      bootstrapAndRegression: false,
                      residualPlotChart: false,
                      keywords: false,
                      variations: false,
                      comparisonMatrix: false,
                      multiBoxPlotChart: false,
                      hypothesisTests: false,
                      omnibusTests: false,
                      postHocTests: false,
                      paretoChart: false,
                      correlationMatrixChart: false,
                      cohortComparisonChart: false,
                      datasetNotesAndTags: false,
                      abExperimentLog: false,
                      contentPillars: false,
                      hookArchetypes: false,
                      snapshotProjectionChart: false,
                    })
                  }
                  className="text-slate-600 dark:text-slate-400 hover:underline cursor-pointer"
                >
                  Executive Summary Only
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 text-xs">
              {pdfSectionDefs.map((item) => {
                const checked = item.available && pdfSections[item.key];
                return (
                  <label
                    key={item.key}
                    title={!item.available ? item.hint : undefined}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border transition-colors ${
                      !item.available
                        ? 'opacity-50 border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed'
                        : checked
                          ? 'border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 cursor-pointer'
                          : 'border-slate-200 dark:border-slate-800 bg-transparent text-slate-600 dark:text-slate-400 cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!item.available}
                      onChange={() => togglePdfSection(item.key)}
                      className="rounded accent-indigo-600 w-3.5 h-3.5 shrink-0"
                    />
                    <span className="truncate">{item.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => {
              exportSummaryStatsCsv(dataset, stats);
              onNotify('Exported Summary CSV');
            }}
            className="flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Statistical Summary CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              exportPercentilesCsv(dataset, stats);
              onNotify('Exported Percentiles CSV');
            }}
            className="flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Percentiles CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              exportHistogramBinsCsv(dataset, bins);
              onNotify('Exported Distribution CSV');
            }}
            className="flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Distribution Bins CSV</span>
          </button>

          <button
            type="button"
            disabled={comparisonEntries.length < 2}
            onClick={() => {
              exportMultiDatasetComparisonCsv(comparisonEntries);
              onNotify('Exported Dataset Comparison CSV');
            }}
            className="flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg disabled:opacity-40 transition-colors cursor-pointer"
          >
            <GitCompare className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Dataset Comparison CSV</span>
          </button>

          <button
            type="button"
            disabled={!keywordIntel || keywordIntel.totalTitlesAnalyzed === 0}
            onClick={() => {
              if (keywordIntel) {
                exportKeywordsCsv(dataset, keywordIntel);
                onNotify('Exported Keyword Report CSV');
              }
            }}
            className="flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Hash className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Keyword Report CSV</span>
          </button>

          <button
            type="button"
            disabled={outlierRecords.length === 0}
            onClick={() => {
              exportOutliersCsv(dataset, stats, outlierRecords);
              onNotify('Exported Outlier Titles CSV');
            }}
            className="flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Outliers Report CSV</span>
          </button>

          <button
            type="button"
            disabled={scoredVariations.length === 0}
            onClick={() => {
              exportScoredVariationsCsv(dataset, scoredVariations);
              onNotify('Exported Title Analysis Report CSV');
            }}
            className="flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Title Analysis Report CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              exportJsonReport(
                dataset,
                stats,
                bins,
                scoredVariations.map((s) => s.analysis),
                keywordIntel,
              );
              onNotify('Exported Full JSON Report');
            }}
            className="flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <FileCode2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Full Bundle JSON</span>
          </button>
        </div>
      </section>

      {/* Printable Report Preview */}
      <article className="surface-card rounded-xl p-6 sm:p-8 space-y-6 print-only-full">
        <header className="pb-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              TitleAnalysis Studio · Intelligence Report
            </p>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50 mt-1">
              {dataset.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Provenance: {dataset.provenance} · Column: {dataset.quality.titleColumn ?? 'title'}
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Generated: {generatedTimestamp}
          </div>
        </header>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Observations</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.count.toLocaleString()}
            </div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Mean / Median</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.mean.toFixed(1)} / {stats.median.toFixed(1)}
            </div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Std Dev / IQR</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.std.toFixed(1)} / {stats.iqr.toFixed(1)}
            </div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Min / Max</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.min} / {stats.max}
            </div>
          </div>
        </section>

        <HistogramChart
          lengths={dataset.lengths}
          mean={stats.mean}
          median={stats.median}
          binCount={binCount}
          showKde={true}
          showMarkers={true}
          title="Distribution & Density Snapshot"
          compactControls={true}
        />

        {/* Active Dataset Metadata & Statistical Summary Tables */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
              Active Dataset Metadata &amp; Quality
            </h3>
            <table className="w-full text-xs border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                <tr>
                  <td className="py-1.5 px-3 font-medium text-slate-500">Dataset Name</td>
                  <td className="py-1.5 px-3 text-right font-medium text-slate-900 dark:text-slate-100">
                    {dataset.name}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-medium text-slate-500">Provenance</td>
                  <td className="py-1.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                    {dataset.provenance}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-medium text-slate-500">Valid / Unique Titles</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {dataset.quality.validCount.toLocaleString()} /{' '}
                    {dataset.quality.uniqueTitleCount.toLocaleString()}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-medium text-slate-500">Mapped Columns</td>
                  <td className="py-1.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                    {[
                      dataset.quality.titleColumn ?? 'title',
                      dataset.quality.dateColumn,
                      dataset.quality.outcomeColumn,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-medium text-slate-500">Duplicates / Invalid</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {dataset.quality.duplicateCount.toLocaleString()} dup ·{' '}
                    {dataset.quality.invalidRows.toLocaleString()} inv
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-medium text-slate-500">Encoding / Storage</td>
                  <td className="py-1.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                    {dataset.quality.encoding ?? 'utf-8'} ·{' '}
                    {dataset.storageBackend ?? (dataset.isBuiltIn ? 'builtin' : 'localstorage')}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
              Descriptive Statistics Summary
            </h3>
            <table className="w-full text-xs border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                <tr>
                  <td className="py-1.5 px-3 font-sans font-medium text-slate-500">
                    Mean / Median
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-900 dark:text-slate-100">
                    {stats.mean.toFixed(2)} / {stats.median.toFixed(1)} ch
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-sans font-medium text-slate-500">
                    Std Dev / Sample Variance
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-900 dark:text-slate-100">
                    {stats.std.toFixed(2)} / {stats.variance.toFixed(2)}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-sans font-medium text-slate-500">
                    Q1 / Q3 / IQR
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-900 dark:text-slate-100">
                    {stats.q1.toFixed(1)} / {stats.q3.toFixed(1)} / {stats.iqr.toFixed(1)}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-sans font-medium text-slate-500">
                    Mode(s) &amp; Skewness (G1)
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-900 dark:text-slate-100">
                    {stats.modes.length > 0 ? stats.modes.slice(0, 3).join(', ') : 'None'} ·{' '}
                    {stats.skewness !== null ? stats.skewness.toFixed(3) : 'N/A'}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-sans font-medium text-slate-500">
                    Tukey Fences (1.5×IQR)
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-900 dark:text-slate-100">
                    [{stats.outliers.lowerFence.toFixed(1)}, {stats.outliers.upperFence.toFixed(1)}]
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-sans font-medium text-slate-500">
                    Detected Outliers
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-900 dark:text-slate-100">
                    {stats.outliers.totalOutlierCount.toLocaleString()} (
                    {stats.outliers.outlierPercentage.toFixed(2)}%)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
              Percentile Breakdown
            </h3>
            <table className="w-full text-xs border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 px-3 text-left font-medium text-slate-500">Percentile</th>
                  <th className="py-2 px-3 text-right font-medium text-slate-500">
                    Character Length
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                {stats.percentiles.map((p) => (
                  <tr key={p.label}>
                    <td className="py-1.5 px-3 text-slate-700 dark:text-slate-300">{p.label}</td>
                    <td className="py-1.5 px-3 text-right text-slate-900 dark:text-slate-100">
                      {p.value.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
              Statistical Definitions &amp; Methodology
            </h3>
            <dl className="space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <div>
                <dt className="font-semibold text-slate-800 dark:text-slate-200">
                  Character Counting
                </dt>
                <dd>
                  Unicode code points (equivalent to Python 3{' '}
                  <code className="font-mono">len(title)</code>).
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-800 dark:text-slate-200">
                  Variance &amp; Standard Deviation
                </dt>
                <dd>
                  Sample variance and sample standard deviation using Bessel correction (
                  <code className="font-mono">ddof = 1</code>).
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-800 dark:text-slate-200">
                  Percentiles &amp; Quartiles
                </dt>
                <dd>
                  Linear interpolation across sorted values matching{' '}
                  <code className="font-mono">pandas.Series.describe()</code>.
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-800 dark:text-slate-200">
                  Outliers &amp; Skewness
                </dt>
                <dd>
                  Tukey 1.5×IQR fences; adjusted Fisher-Pearson sample skewness coefficient G1.
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {keywordIntel && keywordIntel.unigrams.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
              Top Recurring Keywords
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {keywordIntel.unigrams.slice(0, 8).map((u) => (
                <div
                  key={u.term}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                >
                  <span className="font-mono font-medium text-slate-800 dark:text-slate-200 truncate">
                    {u.term}
                  </span>
                  <span className="font-mono text-slate-500">
                    {u.count} ({u.documentPct.toFixed(0)}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {scoredVariations.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
              Title Studio Comparisons &amp; Scores
            </h3>
            <table className="w-full text-xs border border-slate-200 dark:border-slate-800">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 px-3 text-left font-medium text-slate-500">Title</th>
                  <th className="py-2 px-3 text-right font-medium text-slate-500">Chars</th>
                  <th className="py-2 px-3 text-right font-medium text-slate-500">Words</th>
                  <th className="py-2 px-3 text-right font-medium text-slate-500">Readability</th>
                  <th className="py-2 px-3 text-right font-medium text-slate-500">Score</th>
                  <th className="py-2 px-3 text-right font-medium text-slate-500">Percentile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {scoredVariations.map(({ analysis, readability, score }, idx) => (
                  <tr key={idx}>
                    <td className="py-2 px-3 text-slate-800 dark:text-slate-200">
                      {analysis.title}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {analysis.charCount}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {analysis.wordCount}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {readability.score}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-violet-600 dark:text-violet-400">
                      {score.overallScore}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                      {analysis.percentileRank !== null
                        ? `${analysis.percentileRank.toFixed(1)}%`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>

      {/* In-App Interactive Report Viewer Modal */}
      {interactiveOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Interactive Report Viewer"
        >
          <div className="bg-white dark:bg-[#0d1324] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                  Interactive Report Viewer · {dataset.name}
                </p>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Filterable Executive &amp; Strategy Brief
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const filename = exportInteractiveHtmlReport({
                      dataset,
                      stats,
                      bins,
                      keywordIntel,
                      outcomeCorrelation,
                      contentPillars,
                      hookArchetypes,
                      snapshotProjection,
                      abExperiments,
                      scoredVariations,
                    });
                    onNotify('Exported Interactive HTML Report', filename);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  Download .HTML
                </button>
                <button
                  type="button"
                  onClick={() => setInteractiveOpen(false)}
                  aria-label="Close Interactive Report Viewer"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800">
              <div className="inline-flex flex-wrap rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900 text-xs">
                {(
                  [
                    { id: 'all', label: 'All Sections' },
                    { id: 'stats', label: 'Stats & Notes' },
                    { id: 'strategy', label: 'Pillars & Keywords' },
                    { id: 'hooks', label: 'Hooks & Variations' },
                    { id: 'projection', label: '30d Projection' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setInteractiveTab(tab.id)}
                    className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                      interactiveTab === tab.id
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <label className="relative flex items-center text-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5" />
                <input
                  type="search"
                  value={interactiveSearch}
                  onChange={(e) => setInteractiveSearch(e.target.value)}
                  placeholder="Filter pillars, keywords, drafts..."
                  className="pl-8 pr-3 py-1.5 w-60 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 text-xs">
              {(interactiveTab === 'all' || interactiveTab === 'stats') && (
                <section className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Distribution Summary &amp; Metadata
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                      <div className="font-sans text-slate-500">Titles (N)</div>
                      <div className="text-base font-bold mt-0.5">{stats.count.toLocaleString()}</div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                      <div className="font-sans text-slate-500">Mean / Median</div>
                      <div className="text-base font-bold mt-0.5">
                        {stats.mean.toFixed(1)} / {stats.median.toFixed(1)}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                      <div className="font-sans text-slate-500">IQR (Q1–Q3)</div>
                      <div className="text-base font-bold mt-0.5">
                        {stats.q1.toFixed(0)}–{stats.q3.toFixed(0)} ch
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                      <div className="font-sans text-slate-500">Outliers</div>
                      <div className="text-base font-bold mt-0.5">
                        {stats.outliers.totalOutlierCount.toLocaleString()}
                      </div>
                    </div>
                  </div>
                  {(dataset.notes?.trim() || (dataset.tags && dataset.tags.length > 0)) && (
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
                      {dataset.tags && dataset.tags.length > 0 && (
                        <div className="font-mono text-indigo-600 dark:text-indigo-400">
                          Tags: {dataset.tags.join(' · ')}
                        </div>
                      )}
                      {dataset.notes?.trim() && <p>{dataset.notes.trim()}</p>}
                    </div>
                  )}
                </section>
              )}

              {(interactiveTab === 'all' || interactiveTab === 'strategy') &&
                contentPillars &&
                contentPillars.pillars.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Content Pillars ({contentPillars.clusteredCount}/{contentPillars.totalTitles} clustered)
                    </h3>
                    <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                          <tr>
                            <th className="py-2 px-3 text-left">Pillar</th>
                            <th className="py-2 px-3 text-right">Titles</th>
                            <th className="py-2 px-3 text-right">Share</th>
                            <th className="py-2 px-3 text-right">Mean Len</th>
                            <th className="py-2 px-3 text-right">Med Outcome</th>
                            <th className="py-2 px-3 text-left">Top Keywords</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {contentPillars.pillars
                            .filter((p) => {
                              const q = interactiveSearch.trim().toLowerCase();
                              return (
                                !q ||
                                p.label.toLowerCase().includes(q) ||
                                p.topKeywords.some((k) => k.toLowerCase().includes(q))
                              );
                            })
                            .map((p) => (
                              <tr key={p.id}>
                                <td className="py-2 px-3 font-medium">{p.label}</td>
                                <td className="py-2 px-3 text-right font-mono">{p.count}</td>
                                <td className="py-2 px-3 text-right font-mono">
                                  {p.sharePct.toFixed(1)}%
                                </td>
                                <td className="py-2 px-3 text-right font-mono">
                                  {p.meanLength.toFixed(1)} ch
                                </td>
                                <td className="py-2 px-3 text-right font-mono">
                                  {p.medianOutcome !== null
                                    ? formatOutcomeCompact(p.medianOutcome)
                                    : '—'}
                                </td>
                                <td className="py-2 px-3 font-mono text-slate-500">
                                  {p.topKeywords.slice(0, 4).join(', ')}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

              {(interactiveTab === 'all' || interactiveTab === 'strategy') &&
                keywordIntel &&
                keywordIntel.unigrams.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Top Keywords
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {keywordIntel.unigrams
                        .slice(0, 24)
                        .filter((u) => {
                          const q = interactiveSearch.trim().toLowerCase();
                          return !q || u.term.toLowerCase().includes(q);
                        })
                        .map((u) => (
                          <div
                            key={u.term}
                            className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                          >
                            <span className="font-mono font-semibold">{u.term}</span>
                            <span className="font-mono text-slate-500 tabular-nums">
                              {u.documentPct.toFixed(1)}%
                              {u.medianOutcome !== null
                                ? ` · ${formatOutcomeCompact(u.medianOutcome)}`
                                : ''}
                            </span>
                          </div>
                        ))}
                    </div>
                  </section>
                )}

              {(interactiveTab === 'all' || interactiveTab === 'hooks') &&
                hookArchetypes &&
                hookArchetypes.archetypes.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Hook Archetypes
                    </h3>
                    <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                          <tr>
                            <th className="py-2 px-3 text-left">Archetype</th>
                            <th className="py-2 px-3 text-right">Matches</th>
                            <th className="py-2 px-3 text-right">Share</th>
                            <th className="py-2 px-3 text-right">Med Outcome</th>
                            <th className="py-2 px-3 text-right">Lift vs Rest</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {hookArchetypes.archetypes
                            .filter((a) => {
                              const q = interactiveSearch.trim().toLowerCase();
                              return !q || a.label.toLowerCase().includes(q);
                            })
                            .map((a) => (
                              <tr key={a.id}>
                                <td className="py-2 px-3 font-medium">{a.label}</td>
                                <td className="py-2 px-3 text-right font-mono">{a.count}</td>
                                <td className="py-2 px-3 text-right font-mono">
                                  {a.sharePct.toFixed(1)}%
                                </td>
                                <td className="py-2 px-3 text-right font-mono">
                                  {a.medianOutcome !== null
                                    ? formatOutcomeCompact(a.medianOutcome)
                                    : '—'}
                                </td>
                                <td className="py-2 px-3 text-right font-mono">
                                  {a.liftVsRestPct !== null
                                    ? `${a.liftVsRestPct >= 0 ? '+' : ''}${a.liftVsRestPct.toFixed(1)}%`
                                    : '—'}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

              {(interactiveTab === 'all' || interactiveTab === 'hooks') &&
                scoredVariations.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Scored Title Studio Variations
                    </h3>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                      {scoredVariations
                        .filter((v) => {
                          const q = interactiveSearch.trim().toLowerCase();
                          return !q || v.analysis.title.toLowerCase().includes(q);
                        })
                        .map((v, idx) => (
                          <div key={idx} className="p-2.5 flex items-center justify-between gap-3">
                            <span className="font-medium truncate">{v.analysis.title}</span>
                            <span className="font-mono shrink-0 text-indigo-600 dark:text-indigo-400">
                              {v.score.overallScore}/100 · {v.analysis.charCount}ch
                            </span>
                          </div>
                        ))}
                    </div>
                  </section>
                )}

              {(interactiveTab === 'all' || interactiveTab === 'projection') && (
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    30-Day Snapshot Trend Projection
                  </h3>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {snapshotProjection.summaryText}
                  </p>
                  {snapshotProjection.lengthSeries && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono tabular-nums">
                      <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                        <div className="font-sans text-slate-500">Latest Length</div>
                        <div className="font-bold mt-0.5">
                          {snapshotProjection.lengthSeries.latestValue.toFixed(1)} ch
                        </div>
                      </div>
                      <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                        <div className="font-sans text-slate-500">Projected +30d</div>
                        <div className="font-bold mt-0.5">
                          {snapshotProjection.lengthSeries.projectedDay30Value.toFixed(1)} ch
                        </div>
                      </div>
                      <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                        <div className="font-sans text-slate-500">30d Slope</div>
                        <div className="font-bold mt-0.5">
                          {snapshotProjection.lengthSeries.projectedDelta30 >= 0 ? '+' : ''}
                          {snapshotProjection.lengthSeries.projectedDelta30.toFixed(1)} ch
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
