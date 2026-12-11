import React, { useState } from 'react';
import {
  FullStats,
} from '../types/analysis';
import {
  DEFAULT_PERCENTILES,
  NOTEBOOK_REFERENCE_VALUES,
} from '../lib/titleAnalysis';

interface DescribeTableProps {
  stats: FullStats | null;
  isNotebookBaseline: boolean;
  percentiles: number[];
  onPercentilesChange: (next: number[]) => void;
}

export const DescribeTable: React.FC<DescribeTableProps> = ({
  stats,
  isNotebookBaseline,
  percentiles,
  onPercentilesChange,
}) => {
  const [customInput, setCustomInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);

  const handleAddPercentile = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(customInput.trim());
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed >= 100) {
      setInputError('Enter a percentile between 1 and 99.');
      return;
    }
    const p = Math.round(parsed) / 100;
    if (percentiles.some((existing) => Math.abs(existing - p) < 0.005)) {
      setInputError('That percentile is already included.');
      return;
    }
    setInputError(null);
    setCustomInput('');
    onPercentilesChange([...percentiles, p].sort((a, b) => a - b));
  };

  const handleRemovePercentile = (p: number) => {
    if (percentiles.length <= 1) return;
    onPercentilesChange(percentiles.filter((item) => item !== p));
  };

  const handleResetPercentiles = () => {
    setInputError(null);
    onPercentilesChange(DEFAULT_PERCENTILES);
  };

  if (!stats) {
    return (
      <div className="bg-white dark:bg-[#11172A] border border-slate-200 dark:border-slate-800/90 rounded-xl p-6">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Descriptive Summary Table
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
          Load or select a dataset to compute descriptive statistics.
        </p>
      </div>
    );
  }

  const rows: Array<{
    metric: string;
    value: string;
    notebookRef?: string;
    isPercentile?: boolean;
    percentileVal?: number;
  }> = [
    {
      metric: 'count',
      value: stats.count.toLocaleString(),
      notebookRef: isNotebookBaseline
        ? NOTEBOOK_REFERENCE_VALUES.count.toLocaleString()
        : undefined,
    },
    {
      metric: 'mean',
      value: stats.mean.toFixed(6),
      notebookRef: isNotebookBaseline
        ? NOTEBOOK_REFERENCE_VALUES.mean.toFixed(6)
        : undefined,
    },
    {
      metric: 'std',
      value: stats.std.toFixed(6),
      notebookRef: isNotebookBaseline
        ? NOTEBOOK_REFERENCE_VALUES.std.toFixed(6)
        : undefined,
    },
    {
      metric: 'variance',
      value: stats.variance.toFixed(4),
    },
    {
      metric: 'min',
      value: stats.min.toFixed(6),
      notebookRef: isNotebookBaseline
        ? NOTEBOOK_REFERENCE_VALUES.min.toFixed(6)
        : undefined,
    },
    ...stats.percentiles.map((entry) => {
      const legacyKey = `${Math.round(entry.percentile * 100)}%`;
      const refVal = isNotebookBaseline
        ? NOTEBOOK_REFERENCE_VALUES[legacyKey]
        : undefined;
      return {
        metric: legacyKey,
        value: entry.value.toFixed(6),
        notebookRef: refVal !== undefined ? refVal.toFixed(6) : undefined,
        isPercentile: true,
        percentileVal: entry.percentile,
      };
    }),
    {
      metric: 'max',
      value: stats.max.toFixed(6),
      notebookRef: isNotebookBaseline
        ? NOTEBOOK_REFERENCE_VALUES.max.toFixed(6)
        : undefined,
    },
  ];

  return (
    <div className="bg-white dark:bg-[#11172A] border border-slate-200 dark:border-slate-800/90 rounded-xl p-5 sm:p-6 flex flex-col">
      <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Descriptive Statistics
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
            linear percentile interpolation · ddof=1
          </p>
        </div>
        <button
          type="button"
          onClick={handleResetPercentiles}
          className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap"
        >
          Reset
        </button>
      </div>

      <div className="overflow-x-auto mt-3">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <th className="py-2 text-left font-medium">Metric</th>
              <th className="py-2 text-right font-medium">Computed</th>
              {isNotebookBaseline && (
                <th className="py-2 text-right font-medium">Notebook</th>
              )}
              <th className="py-2 w-7" aria-label="Actions" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {rows.map((row) => (
              <tr
                key={row.metric}
                className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <td className="py-2 font-mono text-xs text-slate-700 dark:text-slate-300 font-medium">
                  {row.metric}
                </td>
                <td className="py-2 text-right font-mono tabular-nums text-xs text-slate-900 dark:text-slate-100">
                  {row.value}
                </td>
                {isNotebookBaseline && (
                  <td className="py-2 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                    {row.notebookRef ?? '—'}
                  </td>
                )}
                <td className="py-2 text-right">
                  {row.isPercentile &&
                    row.percentileVal !== undefined &&
                    percentiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          handleRemovePercentile(row.percentileVal!)
                        }
                        title={`Remove ${row.metric}`}
                        aria-label={`Remove ${row.metric}`}
                        className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 text-xs px-1.5 py-0.5 cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form
        onSubmit={handleAddPercentile}
        className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80"
      >
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={99}
            step={1}
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            placeholder="Add percentile (1–99)"
            aria-label="Add custom percentile"
            className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
          <button
            type="submit"
            className="px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Add
          </button>
        </div>
        {inputError && (
          <p className="text-xs text-rose-600 dark:text-rose-400 mt-1.5">
            {inputError}
          </p>
        )}
      </form>
    </div>
  );
};
