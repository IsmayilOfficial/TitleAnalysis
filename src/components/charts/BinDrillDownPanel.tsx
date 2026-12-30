import React, { useMemo } from 'react';
import { PenTool, X } from 'lucide-react';
import { DatasetEntry, PageId } from '../../types/analysis';
import { formatOutcomeCompact } from '../../lib/outcomeCorrelation';

export interface SelectedHistogramBin {
  index: number;
  x0: number;
  x1: number;
  count: number;
  percentage: number;
  isLast: boolean;
}

interface BinDrillDownPanelProps {
  dataset: DatasetEntry;
  selectedBin: SelectedHistogramBin;
  onClose: () => void;
  onSendTitleToStudio: (title: string) => void;
  onNavigate?: (page: PageId) => void;
}

export const BinDrillDownPanel: React.FC<BinDrillDownPanelProps> = ({
  dataset,
  selectedBin,
  onClose,
  onSendTitleToStudio,
  onNavigate,
}) => {
  const hasOutcomes = Boolean(
    dataset.quality.outcomeColumn &&
      dataset.records.some((r) => typeof r.views === 'number' && Number.isFinite(r.views)),
  );

  const matchingRecords = useMemo(() => {
    if (dataset.records.length === 0) return [];
    const filtered = dataset.records.filter((rec) =>
      selectedBin.isLast
        ? rec.length >= selectedBin.x0 && rec.length <= selectedBin.x1
        : rec.length >= selectedBin.x0 && rec.length < selectedBin.x1,
    );
    if (hasOutcomes) {
      return [...filtered].sort((a, b) => (b.views ?? -1) - (a.views ?? -1));
    }
    return [...filtered].sort((a, b) => b.length - a.length);
  }, [dataset.records, selectedBin, hasOutcomes]);

  const outcomeLabel = dataset.quality.outcomeColumn || 'views';
  const rangeLabel = selectedBin.isLast
    ? `[${selectedBin.x0.toFixed(1)}, ${selectedBin.x1.toFixed(1)}]`
    : `[${selectedBin.x0.toFixed(1)}, ${selectedBin.x1.toFixed(1)})`;

  return (
    <div
      data-testid="bin-drilldown-panel"
      className="mt-4 rounded-xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/40 dark:bg-indigo-950/25 p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Titles in Bin {rangeLabel} chars
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            {selectedBin.count.toLocaleString()} titles ({selectedBin.percentage.toFixed(2)}% share)
            {dataset.records.length > 0 && (
              <>
                {' '}
                · Showing top {Math.min(matchingRecords.length, 15)} of{' '}
                {matchingRecords.length.toLocaleString()}
                {hasOutcomes ? ` sorted by ${outcomeLabel}` : ' sorted by length'}
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close bin drill-down"
          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-white/70 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {dataset.records.length === 0 ? (
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          This synthetic baseline dataset stores numeric character lengths only ({selectedBin.count.toLocaleString()} observations in this bin). Import a CSV dataset or switch to the Curated Sample to inspect and test individual titles.
        </p>
      ) : matchingRecords.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No individual title records fall within this character range.
        </p>
      ) : (
        <div className="overflow-x-auto max-h-64 overflow-y-auto rounded-lg border border-indigo-200/70 dark:border-slate-800 bg-white dark:bg-slate-900/80">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2 px-3 text-left font-medium">Title</th>
                <th className="py-2 px-3 text-right font-medium w-16">Chars</th>
                {hasOutcomes && (
                  <th className="py-2 px-3 text-right font-medium w-24">{outcomeLabel}</th>
                )}
                <th className="py-2 px-3 text-right font-medium w-24">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {matchingRecords.slice(0, 15).map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                  <td className="py-2 px-3 text-slate-800 dark:text-slate-200 max-w-md truncate">
                    {rec.title}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {rec.length}
                  </td>
                  {hasOutcomes && (
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-indigo-600 dark:text-indigo-400 font-medium">
                      {typeof rec.views === 'number' && Number.isFinite(rec.views)
                        ? formatOutcomeCompact(rec.views)
                        : '—'}
                    </td>
                  )}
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
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
