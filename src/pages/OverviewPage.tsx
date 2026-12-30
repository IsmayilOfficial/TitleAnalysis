import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  BarChart2,
  CheckCircle2,
  Compass,
  Hash,
  Minimize2,
  Scale,
  Sparkles,
  Upload,
} from 'lucide-react';
import { DatasetEntry, FullStats, PageId } from '../types/analysis';
import { CORE_PERCENTILES, computeQuantileFromSorted } from '../lib/titleAnalysis';
import { HistogramChart } from '../components/charts/HistogramChart';
import {
  BinDrillDownPanel,
  SelectedHistogramBin,
} from '../components/charts/BinDrillDownPanel';
import { PackagingAndAbCommandHub } from '../components/overview/PackagingAndAbCommandHub';

interface OverviewPageProps {
  dataset: DatasetEntry;
  datasets: DatasetEntry[];
  baselineStats: FullStats | null;
  stats: FullStats | null;
  binCount: number;
  onBinCountChange: (bins: number) => void;
  showKde: boolean;
  onToggleKde: () => void;
  showMarkers: boolean;
  onToggleMarkers: () => void;
  onSelectDataset: (id: string) => void;
  onTriggerCsvUpload: () => void;
  onSendTitleToStudio: (title: string) => void;
  onNavigate: (page: PageId) => void;
  onNavigateToStudioTab?: (
    tab: 'editor' | 'visual-lab' | 'readiness' | 'generators' | 'pipeline' | 'lab',
  ) => void;
  onOpenTour?: () => void;
}

const PROVENANCE_LABELS: Record<DatasetEntry['provenance'], string> = {
  'synthetic-baseline': 'Synthetic Baseline (Reconstructed from Notebook Summary)',
  'curated-sample': 'Curated Sample (20 Reference Titles)',
  'imported-csv': 'Real Imported Observations (CSV)',
  'manual-text': 'Real Imported Observations (Manual Input)',
};

export const OverviewPage: React.FC<OverviewPageProps> = ({
  dataset,
  datasets,
  baselineStats,
  stats,
  binCount,
  onBinCountChange,
  showKde,
  onToggleKde,
  showMarkers,
  onToggleMarkers,
  onSelectDataset,
  onTriggerCsvUpload,
  onSendTitleToStudio,
  onNavigate,
  onNavigateToStudioTab,
  onOpenTour,
}) => {
  const [selectedBin, setSelectedBin] = useState<SelectedHistogramBin | null>(null);

  useEffect(() => {
    setSelectedBin(null);
  }, [dataset.id, binCount]);

  const isBaseline = dataset.id === 'builtin-russia-baseline';
  const showBaselineDelta = !isBaseline && baselineStats !== null && stats !== null;

  const corePercentiles = useMemo(() => {
    if (!stats) return [];
    return CORE_PERCENTILES.map((p) => ({
      p,
      label: `P${Math.round(p * 100)}`,
      value: computeQuantileFromSorted(stats.sortedValues, p),
      explanation:
        p === 0.1
          ? '10% of titles are at or below this length'
          : p === 0.25
            ? 'First quartile (Q1) boundary'
            : p === 0.5
              ? 'Median midpoint of the dataset'
              : p === 0.75
                ? 'Third quartile (Q3) boundary'
                : p === 0.9
                  ? 'Top 10% longest title threshold'
                  : 'Top 5% longest title threshold',
    }));
  }, [stats]);

  const skewnessObservation = useMemo(() => {
    if (!stats) return 'No data available to evaluate distribution shape.';
    if (stats.skewness === null) {
      return 'Skewness is undefined (requires at least 3 observations with non-zero variance).';
    }
    if (stats.skewness > 0.5) {
      return `Right-skewed distribution (G1 = ${stats.skewness.toFixed(2)}): most titles cluster below the mean (${stats.mean.toFixed(1)}), with a longer tail of extended titles.`;
    }
    if (stats.skewness < -0.5) {
      return `Left-skewed distribution (G1 = ${stats.skewness.toFixed(2)}): titles concentrate toward higher lengths with a tail of shorter titles.`;
    }
    return `Approximately symmetric distribution (G1 = ${stats.skewness.toFixed(2)}), with mean (${stats.mean.toFixed(1)}) close to median (${stats.median.toFixed(1)}).`;
  }, [stats]);

  const summaryCards = useMemo(() => {
    if (!stats) return [];
    const iqrDelta = showBaselineDelta
      ? `${stats.iqr - baselineStats!.iqr >= 0 ? '+' : ''}${(stats.iqr - baselineStats!.iqr).toFixed(1)} vs baseline`
      : null;
    const meanDelta = showBaselineDelta
      ? `${stats.mean - baselineStats!.mean >= 0 ? '+' : ''}${(stats.mean - baselineStats!.mean).toFixed(1)} vs baseline`
      : null;
    const span = stats.max - stats.min;
    const q1Pct = span > 0 ? ((stats.q1 - stats.min) / span) * 100 : 0;
    const iqrPct = span > 0 ? ((stats.q3 - stats.q1) / span) * 100 : 100;

    return [
      {
        id: 'total-titles',
        label: 'Total Title Count',
        value: stats.count.toLocaleString(),
        unit: 'titles',
        subtext:
          dataset.quality.uniqueTitleCount > 0
            ? `${dataset.quality.uniqueTitleCount.toLocaleString()} unique · ${dataset.quality.duplicateCount.toLocaleString()} duplicates`
            : 'Synthetic length observations',
        icon: Hash,
        delta: null as string | null,
        rangeBar: null as { leftPct: number; widthPct: number; minLabel: string; maxLabel: string } | null,
      },
      {
        id: 'avg-length',
        label: 'Average Length',
        value: `${stats.mean.toFixed(2)}`,
        unit: 'chars',
        subtext: `Median ${stats.median.toFixed(1)} chars · SD ${stats.std.toFixed(1)}`,
        icon: Scale,
        delta: meanDelta,
        rangeBar: null as { leftPct: number; widthPct: number; minLabel: string; maxLabel: string } | null,
      },
      {
        id: 'iqr-range',
        label: 'IQR Range',
        value: `${stats.q1.toFixed(1)} – ${stats.q3.toFixed(1)}`,
        unit: 'chars',
        subtext: `Spread: ${stats.iqr.toFixed(1)} chars (middle 50%)`,
        icon: Minimize2,
        delta: iqrDelta,
        rangeBar: {
          leftPct: Math.max(0, Math.min(100, q1Pct)),
          widthPct: Math.max(2, Math.min(100 - q1Pct, iqrPct)),
          minLabel: `${stats.min}`,
          maxLabel: `${stats.max}`,
        },
      },
    ];
  }, [stats, dataset.quality.uniqueTitleCount, dataset.quality.duplicateCount, showBaselineDelta, baselineStats]);

  const secondaryKpiCards = useMemo(() => {
    if (!stats) return [];
    return [
      {
        label: 'Median Title Length',
        value: `${stats.median.toFixed(1)}`,
        unit: 'chars',
        subtext: '50th percentile midpoint',
        icon: BarChart2,
        delta: showBaselineDelta
          ? `${stats.median - baselineStats!.median >= 0 ? '+' : ''}${(stats.median - baselineStats!.median).toFixed(1)} vs baseline`
          : null,
      },
      {
        label: 'Standard Deviation',
        value: `${stats.std.toFixed(2)}`,
        unit: 'chars',
        subtext: 'Sample dispersion (ddof=1)',
        icon: Activity,
        delta: showBaselineDelta
          ? `${stats.std - baselineStats!.std >= 0 ? '+' : ''}${(stats.std - baselineStats!.std).toFixed(1)} vs baseline`
          : null,
      },
      {
        label: 'Minimum Length',
        value: `${stats.min}`,
        unit: 'chars',
        subtext: 'Shortest observed title',
        icon: ArrowDownToLine,
        delta: null,
      },
      {
        label: 'Maximum Length',
        value: `${stats.max}`,
        unit: 'chars',
        subtext: `Span range: ${stats.range} chars`,
        icon: ArrowUpFromLine,
        delta: null,
      },
    ];
  }, [stats, showBaselineDelta, baselineStats]);

  const actionableAlerts = useMemo(() => {
    if (!stats) return [];
    const alerts: Array<{
      id: string;
      severity: 'warn' | 'info' | 'good';
      title: string;
      detail: string;
      actionLabel: string;
      targetPage: PageId;
    }> = [];

    if (stats.outliers.outlierPercentage >= 8) {
      alerts.push({
        id: 'high-outliers',
        severity: 'warn',
        title: `${stats.outliers.outlierPercentage.toFixed(1)}% Tukey Outliers Detected`,
        detail: `${stats.outliers.totalOutlierCount.toLocaleString()} titles sit outside [${stats.outliers.lowerFence.toFixed(0)}, ${stats.outliers.upperFence.toFixed(0)}] chars, pulling mean dispersion.`,
        actionLabel: 'Inspect Outliers',
        targetPage: 'analytics',
      });
    }

    if (stats.q3 > 60) {
      alerts.push({
        id: 'mobile-cutoff',
        severity: 'warn',
        title: '75th Percentile Exceeds Mobile Cutoff (60 ch)',
        detail: `Q3 is ${stats.q3.toFixed(0)} chars — front-load core hooks inside the first 50 chars to prevent feed clipping.`,
        actionLabel: 'Test in Title Studio',
        targetPage: 'title-studio',
      });
    }

    if (dataset.quality.duplicateCount > 0) {
      alerts.push({
        id: 'duplicates',
        severity: 'info',
        title: `${dataset.quality.duplicateCount.toLocaleString()} Duplicate Titles Found`,
        detail: 'Deduplicate exact repeats in Explorer so keyword shares and outcome averages stay unbiased.',
        actionLabel: 'Clean in Explorer',
        targetPage: 'dataset-explorer',
      });
    }

    if ((dataset.quality.datedRowCount ?? 0) === 0 || (dataset.quality.outcomeRowCount ?? 0) === 0) {
      alerts.push({
        id: 'missing-outcomes-dates',
        severity: 'info',
        title:
          dataset.records.length === 0
            ? 'Numeric-Only Baseline Active'
            : 'Add Dates or Views for Deeper Signals',
        detail:
          dataset.records.length === 0
            ? 'Load a text CSV or import a YouTube RSS feed to unlock keywords, hook audits, and publishing heatmaps.'
            : 'Map a date or outcome column (or import a YouTube RSS feed) to unlock heatmaps and sweet-spot curves.',
        actionLabel: 'Import / Map Data',
        targetPage: 'dataset-explorer',
      });
    }

    if (alerts.length === 0) {
      alerts.push({
        id: 'healthy-dataset',
        severity: 'good',
        title: 'Dataset Ready for Strategy & Drafting',
        detail: `Core IQR (${stats.q1.toFixed(0)}–${stats.q3.toFixed(0)} chars) fits cleanly within YouTube mobile & desktop safe zones.`,
        actionLabel: 'Explore Keywords',
        targetPage: 'keywords',
      });
    }

    return alerts.slice(0, 4);
  }, [stats, dataset]);

  return (
    <div className="space-y-6">
      {/* Top Welcome & Dataset Banner */}
      <section className="surface-card rounded-xl p-6 sm:p-7 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-indigo-600 dark:text-indigo-400">
                {PROVENANCE_LABELS[dataset.provenance]}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Updated {new Date(dataset.updatedAt).toLocaleDateString()}
              </span>
            </div>
            <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance leading-tight">
              {dataset.name}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {dataset.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <select
              value={dataset.id}
              onChange={(e) => onSelectDataset(e.target.value)}
              aria-label="Select dataset"
              className="px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer"
            >
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.name} ({ds.lengths.length.toLocaleString()})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onTriggerCsvUpload}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-gradient-to-b from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 dark:from-indigo-500 dark:to-indigo-600 dark:hover:from-indigo-400 dark:hover:to-indigo-500 rounded-lg shadow-sm shadow-indigo-600/20 transition-all whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Dataset
            </button>

            <button
              type="button"
              onClick={() => onNavigate('title-studio')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Open Title Studio</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            {onOpenTour && (
              <button
                type="button"
                onClick={onOpenTour}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Guided Tour</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Dataset Summary Statistics Cards (Total Title Count, Average Length, IQR Range) */}
      {stats ? (
        <div className="space-y-4">
          <section
            aria-label="Dataset summary statistics"
            className="grid grid-cols-1 md:grid-cols-3 gap-4"
          >
            {summaryCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.id}
                  className="surface-card rounded-xl p-5 sm:p-6 hover:-translate-y-0.5 transition-all duration-150 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {card.label}
                    </span>
                    <span className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/12 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-slate-50">
                      {card.value}
                    </span>
                    <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                      {card.unit}
                    </span>
                  </div>
                  {card.rangeBar && (
                    <div className="mt-3 flex items-center gap-2 text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                      <span>{card.rangeBar.minLabel}</span>
                      <div className="relative flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden">
                        <div
                          className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-indigo-600 to-violet-500 dark:from-indigo-500 dark:to-violet-400"
                          style={{
                            left: `${card.rangeBar.leftPct}%`,
                            width: `${card.rangeBar.widthPct}%`,
                          }}
                        />
                      </div>
                      <span>{card.rangeBar.maxLabel}</span>
                    </div>
                  )}
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">{card.subtext}</span>
                    {card.delta && (
                      <span className="font-mono tabular-nums text-[11px] font-medium text-indigo-600 dark:text-indigo-400 shrink-0">
                        {card.delta}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </section>

          {/* Secondary Key Statistical Indicators */}
          <section
            aria-label="Key statistical indicators"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            {secondaryKpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="surface-card rounded-xl p-5 hover:-translate-y-0.5 transition-all duration-150"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {card.label}
                    </span>
                    <span className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/12 flex items-center justify-center shrink-0">
                      <Icon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-1.5">
                    <span className="text-2xl font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-slate-50">
                      {card.value}
                    </span>
                    {card.unit && (
                      <span className="text-xs text-slate-400 dark:text-slate-500">
                        {card.unit}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 truncate">
                    {card.delta ?? card.subtext}
                  </p>
                </div>
              );
            })}
          </section>

          {/* Actionable KPI Alerts & Recommended Next Steps */}
          {actionableAlerts.length > 0 && (
            <section
              aria-label="Actionable dataset alerts"
              className="surface-card rounded-xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Actionable Insights &amp; Next Steps
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  {actionableAlerts.length} signal{actionableAlerts.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {actionableAlerts.map((alert) => {
                  const boxClass =
                    alert.severity === 'warn'
                      ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-900/60'
                      : alert.severity === 'good'
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-900/60'
                        : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800';

                  return (
                    <div
                      key={alert.id}
                      className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${boxClass}`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {alert.severity === 'warn' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        ) : alert.severity === 'good' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        ) : (
                          <Sparkles className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {alert.title}
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                            {alert.detail}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate(alert.targetPage)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-indigo-700 dark:text-indigo-300 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 shrink-0 cursor-pointer self-start sm:self-auto"
                      >
                        {alert.actionLabel}
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="surface-card rounded-xl p-8 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            The selected dataset has no valid title records. Import a CSV or switch
            datasets to compute KPIs.
          </p>
        </div>
      )}

      {/* Packaging & Live Experiments Command Hub */}
      <PackagingAndAbCommandHub
        onNavigateToStudioTab={(tab) => {
          if (onNavigateToStudioTab) {
            onNavigateToStudioTab(tab);
          } else {
            onNavigate('title-studio');
          }
        }}
        onSendTitleToStudio={onSendTitleToStudio}
        onNavigate={onNavigate}
      />

      {/* Main Chart: Title Length Distribution + KDE */}
      <div>
        <HistogramChart
          lengths={dataset.lengths}
          mean={stats?.mean ?? 0}
          median={stats?.median ?? 0}
          binCount={binCount}
          onBinCountChange={onBinCountChange}
          showKde={showKde}
          onToggleKde={onToggleKde}
          showMarkers={showMarkers}
          onToggleMarkers={onToggleMarkers}
          percentiles={stats?.percentiles ?? []}
          title="Title Length Distribution & Density"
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

      {/* Percentile Insights + Statistical Summary */}
      {stats && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 surface-card rounded-xl p-6">
            <div className="pb-4 border-b border-slate-100 dark:border-slate-800/80">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Percentile Insights
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Key length thresholds computed via linear interpolation across{' '}
                {stats.count.toLocaleString()} sorted values.
              </p>
            </div>

            <div className="mt-5 space-y-4">
              {corePercentiles.map((item) => {
                const widthPct =
                  stats.max > stats.min
                    ? Math.max(
                        4,
                        ((item.value - stats.min) / (stats.max - stats.min)) *
                          100,
                      )
                    : 100;
                return (
                  <div key={item.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 w-9 shrink-0">
                          {item.label}
                        </span>
                        <span className="text-slate-600 dark:text-slate-400 truncate">
                          {item.explanation}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 ml-3 shrink-0">
                        {item.value.toFixed(1)} chars
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 dark:bg-slate-800/90 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-600 to-violet-500 dark:from-indigo-500 dark:to-violet-400 rounded-full transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="lg:col-span-5 surface-card rounded-xl p-6">
            <div className="pb-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  Statistical Summary
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Central tendency, spread, quartiles, and shape.
                </p>
              </div>
              <Minimize2 className="w-4 h-4 text-slate-400" />
            </div>

            <dl className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600 dark:text-slate-400">Mean</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {stats.mean.toFixed(4)} chars
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600 dark:text-slate-400">Median (P50)</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {stats.median.toFixed(2)} chars
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-600 dark:text-slate-400">Mode</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 text-right">
                  {stats.modes.length === 0
                    ? 'No repeated values'
                    : stats.modes.length <= 3
                      ? `${stats.modes.join(', ')} chars (${stats.modeFrequency}×)`
                      : `${stats.modes.length} tied modes (${stats.modeFrequency}×)`}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600 dark:text-slate-400">
                  Sample Variance (s²)
                </dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {stats.variance.toFixed(2)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600 dark:text-slate-400">
                  Std. Deviation (s)
                </dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {stats.std.toFixed(4)} chars
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600 dark:text-slate-400">
                  Quartiles (Q1 / Q3)
                </dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {stats.q1.toFixed(1)} / {stats.q3.toFixed(1)} chars
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600 dark:text-slate-400">
                  Interquartile Range (IQR)
                </dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {stats.iqr.toFixed(1)} chars
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600 dark:text-slate-400">
                  Skewness (Fisher-Pearson G1)
                </dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {stats.skewness !== null ? stats.skewness.toFixed(4) : 'N/A'}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      )}

      {/* E. Dataset Insights & Provenance */}
      {stats && (
        <section className="surface-card rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Dataset Insights &amp; Quality Audit
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                All observations are derived directly from the active dataset.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline self-start sm:self-auto cursor-pointer"
            >
              Deep dive in Analytics →
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Distribution Shape
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                {skewnessObservation}
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Outlier Summary (1.5×IQR)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                Tukey fences lie at{' '}
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200">
                  [{stats.outliers.lowerFence.toFixed(1)},{' '}
                  {stats.outliers.upperFence.toFixed(1)}]
                </span>
                . Detected{' '}
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200">
                  {stats.outliers.totalOutlierCount.toLocaleString()}
                </span>{' '}
                outlier observations (
                {stats.outliers.outlierPercentage.toFixed(2)}% of total).
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Data Quality &amp; Provenance
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                Source: {PROVENANCE_LABELS[dataset.provenance]}. Validated{' '}
                <span className="font-mono tabular-nums">
                  {dataset.quality.validCount.toLocaleString()}
                </span>{' '}
                observations;{' '}
                <span className="font-mono tabular-nums">
                  {dataset.quality.invalidRows}
                </span>{' '}
                invalid/blank cells;{' '}
                <span className="font-mono tabular-nums">
                  {dataset.quality.duplicateCount.toLocaleString()}
                </span>{' '}
                duplicate title strings.
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
