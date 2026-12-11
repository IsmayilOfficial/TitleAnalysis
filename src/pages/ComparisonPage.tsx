import React, { useMemo, useState } from 'react';
import { Check, Download, GitCompare, Info } from 'lucide-react';
import { DatasetEntry, FullStats } from '../types/analysis';
import { computeFullStats } from '../lib/titleAnalysis';
import { exportMultiDatasetComparisonCsv } from '../lib/exportUtils';
import { MultiDatasetOverlayChart } from '../components/charts/MultiDatasetOverlayChart';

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
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const ComparisonPage: React.FC<ComparisonPageProps> = ({
  datasets,
  activeDatasetId,
  percentiles,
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

          <button
            type="button"
            disabled={comparedEntries.length < 1}
            onClick={() => {
              exportMultiDatasetComparisonCsv(comparedEntries);
              onNotify('success', 'Exported Comparison CSV');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg disabled:opacity-40 cursor-pointer self-start lg:self-auto"
          >
            <Download className="w-3.5 h-3.5" />
            Export Comparison CSV
          </button>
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

      {/* Multi-Dataset Overlay Chart */}
      {comparedEntries.length > 0 && (
        <MultiDatasetOverlayChart datasets={comparedEntries.map((e) => e.dataset)} />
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
