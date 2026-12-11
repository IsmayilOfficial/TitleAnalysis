import React, { useState } from 'react';
import {
  DescribeStats,
  NOTEBOOK_REFERENCE_STATS,
} from '../lib/titleAnalysis';

interface DescribeTableProps {
  stats: DescribeStats | null;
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
    onPercentilesChange([0.15, 0.30, 0.50, 0.65, 0.80, 0.95]);
  };

  if (!stats) {
    return (
      <section
        id="statistics"
        className="bg-white border border-slate-200 rounded-lg p-6"
      >
        <h2 className="text-lg font-semibold text-slate-900">
          Descriptive Statistics
        </h2>
        <p className="text-sm text-slate-500 mt-2">
          Load a dataset to view pandas-compatible summary statistics.
        </p>
      </section>
    );
  }

  const rows: Array<{
    metric: string;
    value: number;
    notebookRef?: number;
    isPercentile?: boolean;
    percentileVal?: number;
  }> = [
    {
      metric: 'count',
      value: stats.count,
      notebookRef: isNotebookBaseline ? NOTEBOOK_REFERENCE_STATS.count : undefined,
    },
    {
      metric: 'mean',
      value: stats.mean,
      notebookRef: isNotebookBaseline ? NOTEBOOK_REFERENCE_STATS.mean : undefined,
    },
    {
      metric: 'std',
      value: stats.std,
      notebookRef: isNotebookBaseline ? NOTEBOOK_REFERENCE_STATS.std : undefined,
    },
    {
      metric: 'min',
      value: stats.min,
      notebookRef: isNotebookBaseline ? NOTEBOOK_REFERENCE_STATS.min : undefined,
    },
    ...stats.percentiles.map((entry) => {
      const refMatch = isNotebookBaseline
        ? NOTEBOOK_REFERENCE_STATS.percentiles.find(
            (r) => Math.abs(r.percentile - entry.percentile) < 0.001,
          )
        : undefined;
      return {
        metric: entry.label,
        value: entry.value,
        notebookRef: refMatch?.value,
        isPercentile: true,
        percentileVal: entry.percentile,
      };
    }),
    {
      metric: 'max',
      value: stats.max,
      notebookRef: isNotebookBaseline ? NOTEBOOK_REFERENCE_STATS.max : undefined,
    },
  ];

  return (
    <section
      id="statistics"
      className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col"
    >
      <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Descriptive Statistics
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 font-mono">
            title_length.describe()
          </p>
        </div>
        <button
          type="button"
          onClick={handleResetPercentiles}
          className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2 cursor-pointer whitespace-nowrap"
        >
          Reset percentiles
        </button>
      </div>

      <div className="overflow-x-auto mt-3">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-500">
              <th className="py-2 text-left font-medium">Metric</th>
              <th className="py-2 text-right font-medium">Computed</th>
              {isNotebookBaseline && (
                <th className="py-2 text-right font-medium">Notebook</th>
              )}
              <th className="py-2 w-8" aria-label="Actions" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr
                key={row.metric}
                className="hover:bg-slate-50 transition-colors"
              >
                <td className="py-2 font-mono text-xs text-slate-700 font-medium">
                  {row.metric}
                </td>
                <td className="py-2 text-right font-mono tabular-nums text-slate-900">
                  {row.metric === 'count'
                    ? row.value.toLocaleString()
                    : row.value.toFixed(6)}
                </td>
                {isNotebookBaseline && (
                  <td className="py-2 text-right font-mono tabular-nums text-slate-500">
                    {row.notebookRef !== undefined
                      ? row.metric === 'count'
                        ? row.notebookRef.toLocaleString()
                        : row.notebookRef.toFixed(6)
                      : '—'}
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
                        title={`Remove ${row.metric} percentile`}
                        aria-label={`Remove ${row.metric} percentile`}
                        className="text-slate-400 hover:text-red-600 text-xs px-1.5 py-0.5 cursor-pointer"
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

      <form onSubmit={handleAddPercentile} className="mt-4 pt-4 border-t border-slate-100">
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
            className="flex-1 min-w-0 px-3 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#191970]/25 focus:border-[#191970]"
          />
          <button
            type="submit"
            className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Add
          </button>
        </div>
        {inputError && (
          <p className="text-xs text-red-600 mt-1.5">{inputError}</p>
        )}
      </form>
    </section>
  );
};
