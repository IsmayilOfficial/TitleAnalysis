import React, { useEffect, useMemo, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { DatasetEntry, FullStats, MetricSnapshotEntry } from '../../types/analysis';
import { computeQuantileFromSorted } from '../../lib/titleAnalysis';
import { formatOutcomeCompact } from '../../lib/outcomeCorrelation';
import { loadMetricSnapshots, saveMetricSnapshots } from '../../lib/storage';
import { SnapshotProjectionChart } from '../charts/SnapshotProjectionChart';

interface MetricSnapshotsCardProps {
  dataset: DatasetEntry;
  stats: FullStats | null;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const MetricSnapshotsCard: React.FC<MetricSnapshotsCardProps> = ({
  dataset,
  stats,
  onNotify,
}) => {
  const [snapshots, setSnapshots] = useState<MetricSnapshotEntry[]>(() => loadMetricSnapshots());
  const [labelInput, setLabelInput] = useState('');
  const [snapshotDate, setSnapshotDate] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    const sync = () => setSnapshots(loadMetricSnapshots());
    window.addEventListener('ta-snapshots-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('ta-snapshots-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const activeOutcomeStats = useMemo(() => {
    const vals = dataset.records
      .map((r) => r.views)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0)
      .sort((a, b) => a - b);
    if (vals.length === 0) return null;
    return {
      outcomeLabel: dataset.quality.outcomeColumn || 'views',
      medianOutcome: computeQuantileFromSorted(vals, 0.5),
      meanOutcome: vals.reduce((a, b) => a + b, 0) / vals.length,
    };
  }, [dataset.records, dataset.quality.outcomeColumn]);

  const handleCapture = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stats) return;
    const todayIso = new Date().toISOString().slice(0, 10);
    const chosenDate = snapshotDate || todayIso;
    const capturedAt =
      chosenDate === todayIso ? new Date().toISOString() : `${chosenDate}T12:00:00.000Z`;
    const label =
      labelInput.trim() ||
      `${chosenDate} (${dataset.name.slice(0, 20)})`;
    const entry: MetricSnapshotEntry = {
      id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      datasetId: dataset.id,
      datasetName: dataset.name,
      label,
      capturedAt,
      count: stats.count,
      mean: stats.mean,
      median: stats.median,
      std: stats.std,
      q1: stats.q1,
      q3: stats.q3,
      iqr: stats.iqr,
      outlierPct: stats.outliers.outlierPercentage,
      ...(activeOutcomeStats
        ? {
            outcomeLabel: activeOutcomeStats.outcomeLabel,
            medianOutcome: activeOutcomeStats.medianOutcome,
            meanOutcome: activeOutcomeStats.meanOutcome,
          }
        : {}),
    };
    const next = [entry, ...snapshots]
      .sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt))
      .slice(0, 100);
    setSnapshots(next);
    saveMetricSnapshots(next);
    setLabelInput('');
    onNotify('success', `Captured snapshot "${label}"`);
  };

  const handleDelete = (id: string) => {
    const next = snapshots.filter((s) => s.id !== id);
    setSnapshots(next);
    saveMetricSnapshots(next);
  };

  const fmtDelta = (curr: number, prev: number, suffix = '') => {
    const d = curr - prev;
    if (Math.abs(d) < 0.05) return '0.0' + suffix;
    return `${d > 0 ? '+' : ''}${d.toFixed(1)}${suffix}`;
  };

  return (
    <div className="space-y-6">
      <section className="surface-card rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Dataset Metric Snapshots (Change Tracking)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Save point-in-time summaries of <span className="font-medium">{dataset.name}</span> to
                compare how your title lengths and outcomes shift over time.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleCapture} className="flex flex-col sm:flex-row gap-2.5 text-xs">
          <input
            type="text"
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            placeholder={`Snapshot label (e.g., Q4 2026 baseline — ${dataset.name.slice(0, 24)})`}
            aria-label="Snapshot label"
            className="flex-1 px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
          />
          <input
            type="date"
            value={snapshotDate}
            onChange={(e) => setSnapshotDate(e.target.value)}
            aria-label="Snapshot date"
            title="Snapshot date (defaults to today; adjust to log historical checkpoints)"
            className="px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={!stats}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-40 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" />
            Capture Snapshot
          </button>
        </form>

        {snapshots.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
            No snapshots saved yet. Capture a baseline now to track changes after cleaning rows or
            importing newer uploads.
          </p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 px-3 text-left font-medium">Snapshot</th>
                  <th className="py-2 px-3 text-left font-medium">Dataset</th>
                  <th className="py-2 px-3 text-right font-medium">N</th>
                  <th className="py-2 px-3 text-right font-medium">Mean</th>
                  <th className="py-2 px-3 text-right font-medium">Median</th>
                  <th className="py-2 px-3 text-right font-medium">Outliers</th>
                  <th className="py-2 px-3 text-right font-medium">Med Outcome</th>
                  <th className="py-2 px-3 text-right font-medium">Δ vs Active</th>
                  <th className="py-2 px-3 text-right font-medium w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                {snapshots.map((snap) => (
                  <tr key={snap.id}>
                    <td className="py-2 px-3 font-sans">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {snap.label}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {snap.capturedAt.slice(0, 10)}
                      </div>
                    </td>
                    <td className="py-2 px-3 font-sans text-slate-600 dark:text-slate-300 max-w-[160px] truncate">
                      {snap.datasetName}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300">
                      {snap.count.toLocaleString()}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-900 dark:text-slate-100">
                      {snap.mean.toFixed(1)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-900 dark:text-slate-100">
                      {snap.median.toFixed(1)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-400">
                      {snap.outlierPct.toFixed(1)}%
                    </td>
                    <td className="py-2 px-3 text-right text-emerald-600 dark:text-emerald-400">
                      {snap.medianOutcome !== undefined
                        ? formatOutcomeCompact(snap.medianOutcome)
                        : '—'}
                    </td>
                    <td className="py-2 px-3 text-right text-[11px] whitespace-nowrap">
                      {stats ? (
                        <span className="text-indigo-600 dark:text-indigo-400">
                          μ {fmtDelta(stats.mean, snap.mean)} · M {fmtDelta(stats.median, snap.median)}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(snap.id)}
                        aria-label={`Delete snapshot ${snap.label}`}
                        className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <SnapshotProjectionChart
        snapshots={snapshots}
        activeDatasetId={dataset.id}
        activeDatasetName={dataset.name}
      />
    </div>
  );
};

