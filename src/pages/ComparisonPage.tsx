import React, { useMemo, useState } from 'react';
import { Check, Download, FileCode, FileText, FlaskConical, GitCompare, Info } from 'lucide-react';
import { DatasetEntry, FullStats, PageId } from '../types/analysis';
import { computeFullStats } from '../lib/titleAnalysis';
import {
  exportMultiDatasetComparisonCsv,
  exportPostHocComparisonCsv,
} from '../lib/exportUtils';
import { compareTwoSamples, formatPValue } from '../lib/twoSampleTests';
import {
  runMultiGroupOmnibusTests,
  runPostHocPairwiseTests,
} from '../lib/advancedStats';
import { formatOutcomeCompact } from '../lib/outcomeCorrelation';
import { analyzeCompetitorBenchmark } from '../lib/competitorIntelligence';
import {
  exportCompetitorAuditHtml,
  exportCompetitorAuditPdf,
} from '../lib/competitorReport';
import { MultiDatasetOverlayChart } from '../components/charts/MultiDatasetOverlayChart';
import { MultiDatasetBoxPlotChart } from '../components/charts/MultiDatasetBoxPlotChart';
import { TrackedChannelsCard } from '../components/comparison/TrackedChannelsCard';
import { CompetitorIntelligencePanels } from '../components/comparison/CompetitorIntelligencePanels';

const COMPARISON_PALETTE = [
  { stroke: '#6366f1', text: 'text-indigo-600 dark:text-indigo-400', dot: 'bg-indigo-500' },
  { stroke: '#10b981', text: 'text-emerald-600 dark:text-emerald-400', dot: 'bg-emerald-500' },
  { stroke: '#f59e0b', text: 'text-amber-600 dark:text-amber-400', dot: 'bg-amber-500' },
  { stroke: '#f43f5e', text: 'text-rose-600 dark:text-rose-400', dot: 'bg-rose-500' },
];

interface ComparisonPageProps {
  datasets: DatasetEntry[];
  activeDatasetId: string;
  percentiles: number[];
  customStopWords?: string[];
  disabledDefaultStopWords?: string[];
  onAddDataset?: (dataset: DatasetEntry) => void;
  onUpdateDataset?: (dataset: DatasetEntry) => void;
  onSendTopicToStudio?: (term: string) => void;
  onNavigate?: (page: PageId) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const ComparisonPage: React.FC<ComparisonPageProps> = ({
  datasets,
  activeDatasetId,
  percentiles,
  customStopWords = [],
  disabledDefaultStopWords = [],
  onAddDataset,
  onUpdateDataset,
  onSendTopicToStudio,
  onNavigate,
  onNotify,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    const initial = [activeDatasetId];
    for (const ds of datasets) {
      if (!initial.includes(ds.id) && initial.length < 2) {
        initial.push(ds.id);
      }
    }
    return initial;
  });

  const validSelectedIds = useMemo(() => {
    const existing = selectedIds.filter((id) => datasets.some((d) => d.id === id));
    if (existing.length > 0) return existing;
    return datasets.slice(0, Math.min(2, datasets.length)).map((d) => d.id);
  }, [selectedIds, datasets]);

  const toggleDataset = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 4) {
        onNotify('info', 'Maximum 4 datasets', 'Unselect one dataset before adding another.');
        return prev;
      }
      return [...prev, id];
    });
  };

  const comparedEntries = useMemo(() => {
    return validSelectedIds
      .map((id) => datasets.find((d) => d.id === id))
      .filter((d): d is DatasetEntry => Boolean(d))
      .map((dataset) => ({
        dataset,
        stats: computeFullStats(dataset.lengths, percentiles),
      }))
      .filter((item): item is { dataset: DatasetEntry; stats: FullStats } => item.stats !== null);
  }, [validSelectedIds, datasets, percentiles]);

  const primary = comparedEntries[0] ?? null;

  const twoSampleTests = useMemo(() => {
    if (comparedEntries.length < 2 || !primary) return [];
    return comparedEntries.slice(1).map((entry) =>
      compareTwoSamples(
        primary.dataset.name,
        primary.dataset.lengths,
        entry.dataset.name,
        entry.dataset.lengths,
      ),
    );
  }, [comparedEntries, primary]);

  const omnibusResult = useMemo(() => {
    if (comparedEntries.length < 3) return null;
    return runMultiGroupOmnibusTests(
      comparedEntries.map((entry) => ({
        name: entry.dataset.name,
        values: entry.dataset.lengths,
      })),
    );
  }, [comparedEntries]);

  const postHocResult = useMemo(() => {
    if (comparedEntries.length < 3) return null;
    return runPostHocPairwiseTests(
      comparedEntries.map((entry) => ({
        name: entry.dataset.name,
        values: entry.dataset.lengths,
      })),
    );
  }, [comparedEntries]);

  const outcomeDatasets = useMemo(() => {
    return comparedEntries
      .map((entry, idx) => {
        const values = entry.dataset.records
          .map((r) => r.views)
          .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0);
        if (values.length < 2) return null;
        const stats = computeFullStats(values, percentiles);
        if (!stats) return null;
        return {
          dataset: entry.dataset,
          values,
          stats,
          outcomeLabel: entry.dataset.quality.outcomeColumn || 'views',
          color: COMPARISON_PALETTE[idx % COMPARISON_PALETTE.length].stroke,
          dot: COMPARISON_PALETTE[idx % COMPARISON_PALETTE.length].dot,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [comparedEntries, percentiles]);

  const outcomeOmnibus = useMemo(() => {
    if (outcomeDatasets.length < 3) return null;
    return runMultiGroupOmnibusTests(
      outcomeDatasets.map((od) => ({ name: od.dataset.name, values: od.values })),
    );
  }, [outcomeDatasets]);

  const summaryObservations = useMemo(() => {
    if (comparedEntries.length < 2 || !primary) return [];
    const lines: string[] = [];
    for (let i = 1; i < comparedEntries.length; i++) {
      const other = comparedEntries[i];
      const meanDiff = other.stats.mean - primary.stats.mean;
      const medianDiff = other.stats.median - primary.stats.median;
      const iqrDiff = other.stats.iqr - primary.stats.iqr;
      lines.push(
        `${other.dataset.name} vs ${primary.dataset.name}: mean is ${meanDiff >= 0 ? '+' : ''}${meanDiff.toFixed(1)} chars (${other.stats.mean.toFixed(1)} vs ${primary.stats.mean.toFixed(1)}), median is ${medianDiff >= 0 ? '+' : ''}${medianDiff.toFixed(1)} chars, and IQR spread is ${iqrDiff >= 0 ? '+' : ''}${iqrDiff.toFixed(1)} chars.`,
      );
    }
    return lines;
  }, [comparedEntries, primary]);

  const benchmark = useMemo(
    () =>
      analyzeCompetitorBenchmark(
        comparedEntries.map((e) => e.dataset),
        customStopWords,
        disabledDefaultStopWords,
      ),
    [comparedEntries, customStopWords, disabledDefaultStopWords],
  );

  const channelDotClasses = useMemo(() => {
    const map: Record<string, string> = {};
    comparedEntries.forEach((entry, idx) => {
      map[entry.dataset.id] = COMPARISON_PALETTE[idx % COMPARISON_PALETTE.length].dot;
    });
    return map;
  }, [comparedEntries]);

  const handleAutoSelectDataset = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev;
      if (prev.length < 4) return [...prev, id];
      return [prev[0], ...prev.slice(1, 3), id];
    });
  };

  const keyPercentiles = ['P10', 'P25', 'P50', 'P75', 'P90', 'P95'];

  return (
    <div className="space-y-6">
      {/* Header & Multi-Dataset Selector */}
      <section className="surface-card rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div>
            <div className="flex items-center gap-2">
              <GitCompare className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                Dataset Comparison Engine
              </h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Select 2 to 4 datasets to overlay probability density curves and compare full descriptive statistics.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
            <button
              type="button"
              disabled={comparedEntries.length < 1}
              onClick={() => {
                const file = exportCompetitorAuditHtml({
                  comparedEntries,
                  twoSampleTests,
                  benchmark,
                  observations: summaryObservations,
                });
                onNotify('success', 'Exported Competitor Audit HTML', file);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <FileCode className="w-3.5 h-3.5" />
              Audit HTML
            </button>

            <button
              type="button"
              disabled={comparedEntries.length < 1}
              onClick={() => {
                const file = exportCompetitorAuditPdf({
                  comparedEntries,
                  twoSampleTests,
                  benchmark,
                  observations: summaryObservations,
                });
                onNotify('success', 'Exported Competitor Audit PDF', file);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              Audit PDF
            </button>

            <button
              type="button"
              disabled={comparedEntries.length < 1}
              onClick={() => {
                exportMultiDatasetComparisonCsv(comparedEntries);
                onNotify('success', 'Exported Comparison CSV');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export Comparison CSV
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {datasets.map((ds) => {
            const idx = validSelectedIds.indexOf(ds.id);
            const selected = idx !== -1;
            const palette = selected
              ? COMPARISON_PALETTE[idx % COMPARISON_PALETTE.length]
              : null;

            return (
              <button
                key={ds.id}
                type="button"
                onClick={() => toggleDataset(ds.id)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start justify-between gap-3 ${
                  selected
                    ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/25'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {palette && (
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${palette.dot}`} />
                    )}
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {ds.name}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                    {ds.lengths.length.toLocaleString()} rows · {ds.provenance}
                    {idx === 0 ? ' · Reference' : ''}
                  </p>
                </div>

                <span
                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                    selected
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {selected && <Check className="w-3.5 h-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Tracked Competitor YouTube RSS Feeds */}
      <TrackedChannelsCard
        datasets={datasets}
        selectedIds={validSelectedIds}
        onToggleSelectDataset={toggleDataset}
        onAutoSelectDataset={handleAutoSelectDataset}
        onAddDataset={onAddDataset}
        onUpdateDataset={onUpdateDataset}
        onNotify={onNotify}
      />

      {/* Competitor Strategy & Benchmarking Panels */}
      <CompetitorIntelligencePanels
        benchmark={benchmark}
        channelDotClasses={channelDotClasses}
        onSendTopicToStudio={onSendTopicToStudio}
        onNavigate={onNavigate}
      />

      {/* Multi-Dataset Overlay Chart */}
      {comparedEntries.length > 0 && (
        <MultiDatasetOverlayChart datasets={comparedEntries.map((e) => e.dataset)} />
      )}

      {/* Side-by-Side Multi-Dataset Box Plot (Title Lengths) */}
      {comparedEntries.length >= 2 && (
        <MultiDatasetBoxPlotChart
          title="Side-by-Side Title Length Box Plot"
          subtitle="Compare medians, middle 50% (Q1–Q3), Tukey whiskers, and means (diamond) across selected datasets."
          valueLabel="Title length (characters)"
          series={comparedEntries.map((entry, idx) => ({
            id: entry.dataset.id,
            name: entry.dataset.name,
            values: entry.dataset.lengths,
            color: COMPARISON_PALETTE[idx % COMPARISON_PALETTE.length].stroke,
          }))}
        />
      )}

      {/* Multi-Dataset Outcome Comparison (Views / Likes) */}
      {outcomeDatasets.length >= 2 && (
        <section className="space-y-4">
          <div className="surface-card rounded-xl p-6 overflow-x-auto">
            <div className="pb-4 border-b border-slate-100 dark:border-slate-800/80">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Outcome Comparison ({outcomeDatasets.map((d) => d.outcomeLabel).filter((v, i, a) => a.indexOf(v) === i).join(' / ')})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Compares observed numeric outcome distributions across datasets with mapped views or likes.
              </p>
            </div>

            <table className="w-full text-xs mt-4">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 text-left font-medium">Dataset</th>
                  <th className="py-2 text-left font-medium">Metric</th>
                  <th className="py-2 text-right font-medium">Valid (n)</th>
                  <th className="py-2 text-right font-medium">Median</th>
                  <th className="py-2 text-right font-medium">Mean</th>
                  <th className="py-2 text-right font-medium">IQR (Q1–Q3)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                {outcomeDatasets.map((od) => (
                  <tr key={od.dataset.id}>
                    <td className="py-2.5 font-sans font-medium text-slate-900 dark:text-slate-100">
                      <span className="inline-flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${od.dot}`} />
                        {od.dataset.name}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-500">{od.outcomeLabel}</td>
                    <td className="py-2.5 text-right text-slate-700 dark:text-slate-300">
                      {od.values.length.toLocaleString()}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatOutcomeCompact(od.stats.median)}
                    </td>
                    <td className="py-2.5 text-right text-slate-800 dark:text-slate-200">
                      {formatOutcomeCompact(od.stats.mean)}
                    </td>
                    <td className="py-2.5 text-right text-slate-500 dark:text-slate-400">
                      {formatOutcomeCompact(od.stats.q1)} – {formatOutcomeCompact(od.stats.q3)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {outcomeOmnibus && outcomeOmnibus.anova && outcomeOmnibus.kruskalWallis && (
              <p className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  Outcome Omnibus ({outcomeDatasets.length} datasets):
                </span>{' '}
                Kruskal-Wallis H = {outcomeOmnibus.kruskalWallis.hStatistic.toFixed(2)} (p ={' '}
                {formatPValue(outcomeOmnibus.kruskalWallis.pValue)}, ε² ={' '}
                {outcomeOmnibus.kruskalWallis.epsilonSquared.toFixed(3)}) · One-Way ANOVA F ={' '}
                {outcomeOmnibus.anova.fStatistic.toFixed(2)} (p ={' '}
                {formatPValue(outcomeOmnibus.anova.pValue)}).
              </p>
            )}
          </div>

          <MultiDatasetBoxPlotChart
            title="Side-by-Side Outcome Box Plot"
            subtitle="Skewed outcomes default to Log10 scaling; toggle Linear/Log10 to inspect raw magnitude."
            valueLabel="Outcome value"
            formatValue={formatOutcomeCompact}
            allowLogToggle={true}
            series={outcomeDatasets.map((od) => ({
              id: od.dataset.id,
              name: od.dataset.name,
              values: od.values,
              color: od.color,
            }))}
          />
        </section>
      )}

      {/* Statistical Comparison Matrix */}
      {comparedEntries.length > 0 && primary && (
        <section className="surface-card rounded-xl p-6 overflow-x-auto">
          <div className="pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Statistical Difference Matrix
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Deltas are computed relative to the first selected dataset ({primary.dataset.name}).
            </p>
          </div>

          <table className="w-full text-xs mt-4">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 text-left font-medium">Metric</th>
                {comparedEntries.map((entry, idx) => (
                  <th key={entry.dataset.id} className="py-2.5 text-right font-medium pl-4">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full ${COMPARISON_PALETTE[idx % COMPARISON_PALETTE.length].dot}`}
                      />
                      <span className="max-w-[160px] truncate">{entry.dataset.name}</span>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
              {[
                {
                  label: 'Count (N)',
                  get: (s: FullStats) => s.count,
                  fmt: (v: number) => v.toLocaleString(),
                  deltaFmt: (d: number) => `${d >= 0 ? '+' : ''}${d.toLocaleString()}`,
                },
                {
                  label: 'Mean Length',
                  get: (s: FullStats) => s.mean,
                  fmt: (v: number) => v.toFixed(2),
                  deltaFmt: (d: number) => `${d >= 0 ? '+' : ''}${d.toFixed(2)}`,
                },
                {
                  label: 'Median (P50)',
                  get: (s: FullStats) => s.median,
                  fmt: (v: number) => v.toFixed(1),
                  deltaFmt: (d: number) => `${d >= 0 ? '+' : ''}${d.toFixed(1)}`,
                },
                {
                  label: 'Std. Deviation',
                  get: (s: FullStats) => s.std,
                  fmt: (v: number) => v.toFixed(2),
                  deltaFmt: (d: number) => `${d >= 0 ? '+' : ''}${d.toFixed(2)}`,
                },
                {
                  label: 'Variance',
                  get: (s: FullStats) => s.variance,
                  fmt: (v: number) => v.toFixed(1),
                  deltaFmt: (d: number) => `${d >= 0 ? '+' : ''}${d.toFixed(1)}`,
                },
                {
                  label: 'IQR (Q3 - Q1)',
                  get: (s: FullStats) => s.iqr,
                  fmt: (v: number) => v.toFixed(1),
                  deltaFmt: (d: number) => `${d >= 0 ? '+' : ''}${d.toFixed(1)}`,
                },
                {
                  label: 'Min / Max',
                  get: (s: FullStats) => s.max - s.min,
                  fmt: (_: number, s?: FullStats) => (s ? `${s.min} – ${s.max}` : ''),
                  deltaFmt: () => '',
                  rawCustom: true,
                },
                {
                  label: 'Skewness (G1)',
                  get: (s: FullStats) => s.skewness ?? 0,
                  fmt: (_: number, s?: FullStats) =>
                    s && s.skewness !== null ? s.skewness.toFixed(3) : 'N/A',
                  deltaFmt: (d: number) => `${d >= 0 ? '+' : ''}${d.toFixed(3)}`,
                },
                ...keyPercentiles.map((pLabel) => ({
                  label: `Percentile ${pLabel}`,
                  get: (s: FullStats) =>
                    s.percentiles.find((p) => p.label === pLabel)?.value ?? 0,
                  fmt: (v: number) => v.toFixed(1),
                  deltaFmt: (d: number) => `${d >= 0 ? '+' : ''}${d.toFixed(1)}`,
                })),
              ].map((row) => {
                const baseVal = row.get(primary.stats);
                return (
                  <tr key={row.label}>
                    <td className="py-2.5 font-sans text-slate-700 dark:text-slate-300 font-medium">
                      {row.label}
                    </td>
                    {comparedEntries.map((entry, idx) => {
                      const val = row.get(entry.stats);
                      const delta = val - baseVal;
                      return (
                        <td key={entry.dataset.id} className="py-2.5 text-right pl-4">
                          <span className="text-slate-900 dark:text-slate-100">
                            {row.fmt(val, entry.stats)}
                          </span>
                          {idx > 0 && !('rawCustom' in row && row.rawCustom) && (
                            <span
                              className={`ml-2 text-[11px] ${
                                Math.abs(delta) < 0.01
                                  ? 'text-slate-400'
                                  : delta > 0
                                    ? 'text-indigo-600 dark:text-indigo-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              ({row.deltaFmt(delta)})
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* Hypothesis Testing & Effect Sizes (Welch t-test & Mann-Whitney U) */}
      {twoSampleTests.length > 0 && primary && (
        <section className="surface-card rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Hypothesis Testing &amp; Effect Sizes
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Two-tailed parametric (Welch&apos;s t-test) and non-parametric (tie-corrected
                  Mann-Whitney U) tests versus {primary.dataset.name}.
                </p>
              </div>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              α = 0.05 (two-tailed)
            </span>
          </div>

          <div className="space-y-4">
            {twoSampleTests.map((res, idx) => {
              const color = COMPARISON_PALETTE[(idx + 1) % COMPARISON_PALETTE.length];
              return (
                <div
                  key={`${res.referenceName}-${res.targetName}`}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-4 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${color.dot}`} />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {res.targetName}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          {' '}
                          vs {res.referenceName}
                        </span>
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      n = {res.nTarget.toLocaleString()} vs {res.nRef.toLocaleString()}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
                    {/* Welch's t-test */}
                    <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0d1324] p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          Welch&apos;s t-test
                        </span>
                        {res.welch && (
                          <span
                            className={`text-[11px] font-mono font-medium ${
                              res.welch.significant05
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {res.welch.significant05 ? 'p < 0.05' : 'Not sig.'}
                          </span>
                        )}
                      </div>
                      {res.welch ? (
                        <dl className="space-y-1 font-mono tabular-nums text-[11px]">
                          <div className="flex justify-between">
                            <dt className="font-sans text-slate-500">t statistic</dt>
                            <dd className="text-slate-900 dark:text-slate-100">
                              {Number.isFinite(res.welch.tStatistic)
                                ? res.welch.tStatistic.toFixed(3)
                                : '∞'}
                            </dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="font-sans text-slate-500">Degrees of freedom</dt>
                            <dd className="text-slate-900 dark:text-slate-100">
                              {res.welch.df.toFixed(1)}
                            </dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="font-sans text-slate-500">p-value</dt>
                            <dd className="font-semibold text-slate-900 dark:text-slate-100">
                              {formatPValue(res.welch.pValue)}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt className="font-sans text-slate-500 shrink-0">95% CI (Δ mean)</dt>
                            <dd className="text-slate-700 dark:text-slate-300 text-right">
                              [{res.welch.ci95Low.toFixed(2)}, {res.welch.ci95High.toFixed(2)}]
                            </dd>
                          </div>
                        </dl>
                      ) : (
                        <p className="text-[11px] text-slate-500">Need ≥ 2 values per dataset.</p>
                      )}
                    </div>

                    {/* Mann-Whitney U */}
                    <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0d1324] p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          Mann-Whitney U
                        </span>
                        {res.mannWhitney && (
                          <span
                            className={`text-[11px] font-mono font-medium ${
                              res.mannWhitney.significant05
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {res.mannWhitney.significant05 ? 'p < 0.05' : 'Not sig.'}
                          </span>
                        )}
                      </div>
                      {res.mannWhitney ? (
                        <dl className="space-y-1 font-mono tabular-nums text-[11px]">
                          <div className="flex justify-between">
                            <dt className="font-sans text-slate-500">U statistic</dt>
                            <dd className="text-slate-900 dark:text-slate-100">
                              {Math.round(res.mannWhitney.uStatistic).toLocaleString()}
                            </dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="font-sans text-slate-500">z score</dt>
                            <dd className="text-slate-900 dark:text-slate-100">
                              {res.mannWhitney.zScore.toFixed(3)}
                            </dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="font-sans text-slate-500">p-value</dt>
                            <dd className="font-semibold text-slate-900 dark:text-slate-100">
                              {formatPValue(res.mannWhitney.pValue)}
                            </dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="font-sans text-slate-500">Tie correction</dt>
                            <dd className="font-sans text-slate-700 dark:text-slate-300">
                              {res.mannWhitney.tieCorrected ? 'Applied' : 'No ties'}
                            </dd>
                          </div>
                        </dl>
                      ) : (
                        <p className="text-[11px] text-slate-500">Insufficient observations.</p>
                      )}
                    </div>

                    {/* Effect Sizes */}
                    <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0d1324] p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          Effect Size
                        </span>
                        {res.welch && (
                          <span className="text-[11px] font-medium text-violet-600 dark:text-violet-400">
                            {res.welch.magnitude}
                          </span>
                        )}
                      </div>
                      {res.welch && res.mannWhitney ? (
                        <dl className="space-y-1 font-mono tabular-nums text-[11px]">
                          <div className="flex justify-between">
                            <dt className="font-sans text-slate-500">Cohen&apos;s d</dt>
                            <dd className="text-slate-900 dark:text-slate-100">
                              {res.welch.cohensD >= 0 ? '+' : ''}
                              {res.welch.cohensD.toFixed(3)}
                            </dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="font-sans text-slate-500">Hedges&apos; g</dt>
                            <dd className="font-semibold text-slate-900 dark:text-slate-100">
                              {res.welch.hedgesG >= 0 ? '+' : ''}
                              {res.welch.hedgesG.toFixed(3)}
                            </dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="font-sans text-slate-500">Rank-biserial r</dt>
                            <dd className="text-slate-900 dark:text-slate-100">
                              {res.mannWhitney.rankBiserialR >= 0 ? '+' : ''}
                              {res.mannWhitney.rankBiserialR.toFixed(3)}
                            </dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="font-sans text-slate-500">Non-parametric size</dt>
                            <dd className="font-sans text-slate-700 dark:text-slate-300">
                              {res.mannWhitney.magnitude}
                            </dd>
                          </div>
                        </dl>
                      ) : (
                        <p className="text-[11px] text-slate-500">Insufficient observations.</p>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {res.interpretation}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Multi-Group Omnibus Tests (3+ Datasets): One-Way ANOVA & Kruskal-Wallis H */}
      {omnibusResult && omnibusResult.anova && omnibusResult.kruskalWallis && (
        <section className="surface-card rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Multi-Group Omnibus Tests ({omnibusResult.anova.kGroups} Datasets)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Simultaneous check for any difference across all selected datasets before reading
                pairwise tests (N = {omnibusResult.anova.totalN.toLocaleString()}).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  One-Way ANOVA (Parametric)
                </span>
                <span
                  className={`font-mono text-[11px] font-semibold ${
                    omnibusResult.anova.significant05
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-500'
                  }`}
                >
                  {omnibusResult.anova.significant05 ? 'p < 0.05' : 'Not sig.'}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-y-1.5 font-mono tabular-nums text-[11px]">
                <dt className="font-sans text-slate-500">F statistic</dt>
                <dd className="text-right font-semibold text-slate-900 dark:text-slate-100">
                  {omnibusResult.anova.fStatistic.toFixed(3)}
                </dd>
                <dt className="font-sans text-slate-500">Degrees of freedom</dt>
                <dd className="text-right text-slate-800 dark:text-slate-200">
                  ({omnibusResult.anova.dfBetween}, {omnibusResult.anova.dfWithin.toLocaleString()})
                </dd>
                <dt className="font-sans text-slate-500">p-value</dt>
                <dd className="text-right font-semibold text-slate-900 dark:text-slate-100">
                  {formatPValue(omnibusResult.anova.pValue)}
                </dd>
                <dt className="font-sans text-slate-500">Effect size (η² / ω²)</dt>
                <dd className="text-right text-slate-800 dark:text-slate-200">
                  {omnibusResult.anova.etaSquared.toFixed(3)} /{' '}
                  {omnibusResult.anova.omegaSquared.toFixed(3)}
                </dd>
              </dl>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Kruskal-Wallis H (Non-Parametric)
                </span>
                <span
                  className={`font-mono text-[11px] font-semibold ${
                    omnibusResult.kruskalWallis.significant05
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-500'
                  }`}
                >
                  {omnibusResult.kruskalWallis.significant05 ? 'p < 0.05' : 'Not sig.'}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-y-1.5 font-mono tabular-nums text-[11px]">
                <dt className="font-sans text-slate-500">H statistic</dt>
                <dd className="text-right font-semibold text-slate-900 dark:text-slate-100">
                  {omnibusResult.kruskalWallis.hStatistic.toFixed(3)}
                </dd>
                <dt className="font-sans text-slate-500">Degrees of freedom</dt>
                <dd className="text-right text-slate-800 dark:text-slate-200">
                  {omnibusResult.kruskalWallis.df}
                </dd>
                <dt className="font-sans text-slate-500">p-value</dt>
                <dd className="text-right font-semibold text-slate-900 dark:text-slate-100">
                  {formatPValue(omnibusResult.kruskalWallis.pValue)}
                </dd>
                <dt className="font-sans text-slate-500">Effect size (ε²)</dt>
                <dd className="text-right text-slate-800 dark:text-slate-200">
                  {omnibusResult.kruskalWallis.epsilonSquared.toFixed(3)}
                  {omnibusResult.kruskalWallis.tieCorrected ? ' (tie-corr.)' : ''}
                </dd>
              </dl>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {omnibusResult.interpretation}
          </p>
        </section>
      )}

      {/* Post-Hoc Pairwise Tests (Games-Howell & Holm-Bonferroni) */}
      {postHocResult && postHocResult.pairs.length > 0 && (
        <section className="surface-card rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Post-Hoc Pairwise Tests (Games-Howell &amp; Holm-Bonferroni)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                All {postHocResult.pairCount} pairwise comparisons controlling family-wise error
                rate (α = 0.05) without assuming equal variances or sample sizes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const filename = exportPostHocComparisonCsv(postHocResult, omnibusResult);
                onNotify('success', 'Exported Post-Hoc CSV', filename);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer self-start sm:self-auto shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export Post-Hoc CSV
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-3 text-left font-medium">Pair (B vs A)</th>
                  <th className="py-2.5 px-3 text-right font-medium">Δ Mean</th>
                  <th className="py-2.5 px-3 text-right font-medium">GH q</th>
                  <th className="py-2.5 px-3 text-right font-medium">GH 95% CI</th>
                  <th className="py-2.5 px-3 text-right font-medium">GH p</th>
                  <th className="py-2.5 px-3 text-right font-medium">Welch Raw p</th>
                  <th className="py-2.5 px-3 text-right font-medium">Holm Adj p</th>
                  <th className="py-2.5 px-3 text-right font-medium">Sig.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                {postHocResult.pairs.map((pair) => {
                  const sigLabel =
                    pair.gamesHowellSig05 && pair.holmSig05
                      ? 'Both'
                      : pair.gamesHowellSig05
                        ? 'GH'
                        : pair.holmSig05
                          ? 'Holm'
                          : 'No';
                  return (
                    <tr key={`${pair.groupA}__${pair.groupB}`}>
                      <td className="py-2.5 px-3 font-sans font-medium text-slate-900 dark:text-slate-100">
                        {pair.groupB} <span className="text-slate-400 font-normal">vs</span>{' '}
                        {pair.groupA}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-800 dark:text-slate-200">
                        {pair.meanDiff >= 0 ? '+' : ''}
                        {pair.meanDiff.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                        {pair.qStatistic.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400">
                        [{pair.gamesHowellCiLow.toFixed(1)}, {pair.gamesHowellCiHigh.toFixed(1)}]
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right ${
                          pair.gamesHowellSig05
                            ? 'font-semibold text-indigo-600 dark:text-indigo-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatPValue(pair.gamesHowellP)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400">
                        {formatPValue(pair.welchRawP)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right ${
                          pair.holmSig05
                            ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatPValue(pair.holmAdjustedP)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-sans font-semibold ${
                          sigLabel !== 'No'
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {sigLabel}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {postHocResult.interpretation}
          </p>
        </section>
      )}

      {/* Automated Comparison Summaries */}
      {summaryObservations.length > 0 && (
        <section className="surface-card rounded-xl p-6">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
            <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Statistical Comparison Summary
            </h2>
          </div>
          <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {summaryObservations.map((line, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
