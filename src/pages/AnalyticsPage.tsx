import React, { useMemo, useState } from 'react';
import { DatasetEntry, FullStats } from '../types/analysis';
import { computeFullStats } from '../lib/titleAnalysis';
import { HistogramChart } from '../components/charts/HistogramChart';
import { BoxPlotChart } from '../components/charts/BoxPlotChart';
import { EcdfChart } from '../components/charts/EcdfChart';
import { ComparisonOverlayChart } from '../components/charts/ComparisonOverlayChart';
import { DescribeTable } from '../components/DescribeTable';

interface AnalyticsPageProps {
  dataset: DatasetEntry;
  datasets: DatasetEntry[];
  onSelectDataset: (id: string) => void;
  percentiles: number[];
  onPercentilesChange: (next: number[]) => void;
  binCount: number;
  onBinCountChange: (bins: number) => void;
  showKde: boolean;
  onToggleKde: () => void;
  showMarkers: boolean;
  onToggleMarkers: () => void;
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({
  dataset,
  datasets,
  onSelectDataset,
  percentiles,
  onPercentilesChange,
  binCount,
  onBinCountChange,
  showKde,
  onToggleKde,
  showMarkers,
  onToggleMarkers,
}) => {
  const [showPercentileLines, setShowPercentileLines] = useState(true);
  const [minFilter, setMinFilter] = useState<string>('');
  const [maxFilter, setMaxFilter] = useState<string>('');
  const [compareDatasetId, setCompareDatasetId] = useState<string>(() => {
    const other = datasets.find((d) => d.id !== dataset.id);
    return other ? other.id : dataset.id;
  });

  const filteredLengths = useMemo(() => {
    const minVal = minFilter.trim() === '' ? -Infinity : Number(minFilter);
    const maxVal = maxFilter.trim() === '' ? Infinity : Number(maxFilter);
    if (!Number.isFinite(minVal) && minVal !== -Infinity) return dataset.lengths;
    if (!Number.isFinite(maxVal) && maxVal !== Infinity) return dataset.lengths;
    if (minVal === -Infinity && maxVal === Infinity) return dataset.lengths;
    return dataset.lengths.filter((len) => len >= minVal && len <= maxVal);
  }, [dataset.lengths, minFilter, maxFilter]);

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

  const outlierRecords = useMemo(() => {
    if (!filteredStats || dataset.records.length === 0) return [];
    const { lowerFence, upperFence } = filteredStats.outliers;
    return dataset.records
      .filter((r) => r.length < lowerFence || r.length > upperFence)
      .slice(0, 12);
  }, [filteredStats, dataset.records]);

  const isFiltered =
    minFilter.trim() !== '' || maxFilter.trim() !== '';

  return (
    <div className="space-y-6">
      {/* Analytics Controls Bar */}
      <section className="bg-white dark:bg-[#11172A] border border-slate-200 dark:border-slate-800/90 rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Advanced Distribution Analytics
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Filter character ranges, inspect quartiles and Tukey outliers, and
              compare datasets side by side.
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
                  }}
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline ml-1 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>

        {isFiltered && (
          <p className="text-xs font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-3">
            Active filter: showing {filteredLengths.length.toLocaleString()} of{' '}
            {dataset.lengths.length.toLocaleString()} observations.
          </p>
        )}
      </section>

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
            onTogglePercentileLines={() =>
              setShowPercentileLines((v) => !v)
            }
            percentiles={filteredStats?.percentiles ?? []}
            title="Histogram & Density Overlay"
          />
        </div>

        <div className="xl:col-span-4">
          <DescribeTable
            stats={filteredStats}
            isNotebookBaseline={
              dataset.id === 'builtin-russia-baseline' && !isFiltered
            }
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

      {/* Outlier Detection Details */}
      {filteredStats && (
        <section className="bg-white dark:bg-[#11172A] border border-slate-200 dark:border-slate-800/90 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Outlier Detection (Tukey 1.5×IQR Rule)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Values below{' '}
                <span className="font-mono tabular-nums">
                  {filteredStats.outliers.lowerFence.toFixed(1)}
                </span>{' '}
                or above{' '}
                <span className="font-mono tabular-nums">
                  {filteredStats.outliers.upperFence.toFixed(1)}
                </span>{' '}
                characters are flagged as statistical outliers.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
              <span>
                Lower: {filteredStats.outliers.lowerOutlierCount.toLocaleString()}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Upper: {filteredStats.outliers.upperOutlierCount.toLocaleString()}
              </span>
            </div>
          </div>

          {outlierRecords.length > 0 ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 text-left font-medium">Outlier Title</th>
                    <th className="py-2 text-right font-medium w-24">Length</th>
                    <th className="py-2 text-right font-medium w-24">Side</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {outlierRecords.map((rec) => (
                    <tr key={rec.id}>
                      <td className="py-2 text-slate-800 dark:text-slate-200 pr-4">
                        {rec.title}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {rec.length}
                      </td>
                      <td className="py-2 text-right font-mono text-rose-600 dark:text-rose-400">
                        {rec.length < filteredStats.outliers.lowerFence
                          ? 'Low'
                          : 'High'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              {dataset.records.length === 0
                ? 'This baseline dataset stores length observations only; upload a CSV dataset to inspect individual outlier title strings.'
                : 'No statistical outliers fall outside the 1.5×IQR fences in the current selection.'}
            </p>
          )}
        </section>
      )}

      {/* Side-by-Side Distribution Comparison */}
      <section className="space-y-4">
        <div className="bg-white dark:bg-[#11172A] border border-slate-200 dark:border-slate-800/90 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Dataset Distribution Comparison
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compare <span className="font-medium">{dataset.name}</span> against
              any other loaded dataset.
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
          <div className="bg-white dark:bg-[#11172A] border border-slate-200 dark:border-slate-800/90 rounded-xl p-5 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 text-left font-medium">Metric</th>
                  <th className="py-2 text-right font-medium">{dataset.name}</th>
                  <th className="py-2 text-right font-medium">
                    {compareDataset.name}
                  </th>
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
                  <td className="py-2 text-slate-600 dark:text-slate-400">
                    Median (P50)
                  </td>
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
                  <td className="py-2 text-slate-600 dark:text-slate-400">
                    Std. Deviation
                  </td>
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
  );
};
