import React, { useMemo, useState } from 'react';
import { CalendarClock, Info } from 'lucide-react';
import {
  PublishingHeatmapCell,
  PublishingHeatmapResult,
} from '../../lib/trendAnalysis';
import { formatOutcomeCompact } from '../../lib/outcomeCorrelation';

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface PublishingHeatmapChartProps {
  result: PublishingHeatmapResult;
  outcomeLabel?: string;
}

export const PublishingHeatmapChart: React.FC<PublishingHeatmapChartProps> = ({
  result,
  outcomeLabel = 'views',
}) => {
  const [metric, setMetric] = useState<'count' | 'length' | 'outcome'>('count');
  const [hoveredCell, setHoveredCell] = useState<PublishingHeatmapCell | null>(null);
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  const effectiveMetric =
    metric === 'outcome' && !result.hasOutcomes ? 'count' : metric;

  const { minMetric, maxMetric } = useMemo(() => {
    if (effectiveMetric === 'count') {
      return {
        minMetric: 0,
        maxMetric: Math.max(1, result.hasTimeOfDay ? result.maxCount : result.maxDayCount),
      };
    }
    const vals: number[] = [];
    if (result.hasTimeOfDay) {
      for (const row of result.matrix7x24) {
        for (const cell of row) {
          const v = effectiveMetric === 'length' ? cell.medianLength : cell.medianOutcome;
          if (v !== null && Number.isFinite(v)) vals.push(v);
        }
      }
    } else {
      for (const d of result.dayTotals7) {
        const v = effectiveMetric === 'length' ? d.medianLength : d.medianOutcome;
        if (v !== null && Number.isFinite(v)) vals.push(v);
      }
    }
    if (vals.length === 0) return { minMetric: 0, maxMetric: 1 };
    return { minMetric: Math.min(...vals), maxMetric: Math.max(...vals) };
  }, [result, effectiveMetric]);

  if (!result.hasDates) return null;

  const cellOpacity = (val: number | null, count: number): number => {
    if (count === 0 || val === null) return 0;
    const span = maxMetric - minMetric;
    if (span <= 1e-9) return 0.72;
    const norm = Math.max(0, Math.min(1, (val - minMetric) / span));
    return 0.18 + norm * 0.82;
  };

  const formatMetricValue = (val: number | null): string => {
    if (val === null) return '—';
    if (effectiveMetric === 'outcome') return formatOutcomeCompact(val);
    if (effectiveMetric === 'length') return `${val.toFixed(1)} ch`;
    return val.toLocaleString();
  };

  const rgbColor =
    effectiveMetric === 'outcome'
      ? '16, 185, 129'
      : effectiveMetric === 'length'
        ? '124, 58, 237'
        : '79, 70, 229';

  return (
    <div className="surface-card rounded-xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-start gap-2.5">
          <CalendarClock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              {result.hasTimeOfDay
                ? 'Publishing Cadence Heatmap (Day × Hour UTC)'
                : 'Publishing Cadence by Day of Week'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Distribution of {result.totalDated.toLocaleString()} dated titles across{' '}
              {result.hasTimeOfDay ? 'weekdays and UTC hours' : 'days of the week'}.
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 text-xs self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMetric('count')}
            className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
              effectiveMetric === 'count'
                ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Count
          </button>
          <button
            type="button"
            onClick={() => setMetric('length')}
            className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
              effectiveMetric === 'length'
                ? 'bg-white dark:bg-slate-800 text-violet-600 dark:text-violet-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Med Length
          </button>
          <button
            type="button"
            disabled={!result.hasOutcomes}
            onClick={() => setMetric('outcome')}
            title={
              result.hasOutcomes
                ? `Color by median ${outcomeLabel}`
                : 'Requires a mapped numeric outcome column'
            }
            className={`px-2.5 py-1 rounded-md font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
              effectiveMetric === 'outcome'
                ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Med {outcomeLabel}
          </button>
        </div>
      </div>

      {!result.hasTimeOfDay ? (
        <div className="space-y-4">
          <div className="grid grid-cols-7 gap-2.5 pt-2">
            {result.dayTotals7.map((d, idx) => {
              const value =
                effectiveMetric === 'count'
                  ? d.count
                  : effectiveMetric === 'length'
                    ? d.medianLength
                    : d.medianOutcome;
              const heightPct =
                d.count === 0
                  ? 0
                  : Math.max(
                      10,
                      maxMetric - minMetric > 1e-9
                        ? ((Math.max(0, (value ?? 0) - (effectiveMetric === 'count' ? 0 : minMetric * 0.85))) /
                            Math.max(1e-6, maxMetric - (effectiveMetric === 'count' ? 0 : minMetric * 0.85))) *
                          100
                        : 70,
                    );
              const barColor =
                effectiveMetric === 'outcome'
                  ? 'bg-emerald-500'
                  : effectiveMetric === 'length'
                    ? 'bg-violet-500'
                    : 'bg-indigo-500';

              return (
                <div
                  key={d.label}
                  onMouseEnter={() => setHoveredDayIdx(idx)}
                  onMouseLeave={() => setHoveredDayIdx(null)}
                  className="flex flex-col items-center gap-1.5"
                >
                  <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {effectiveMetric === 'count' ? d.count : formatMetricValue(value)}
                  </span>
                  <div className="w-full h-32 rounded-lg bg-slate-100 dark:bg-slate-800/70 flex items-end p-1">
                    {d.count > 0 && (
                      <div
                        className={`w-full rounded-md transition-all ${barColor} ${
                          hoveredDayIdx === idx ? 'opacity-100' : 'opacity-80'
                        }`}
                        style={{ height: `${Math.min(100, heightPct)}%` }}
                      />
                    )}
                  </div>
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {d.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="min-h-[28px] px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-xs flex flex-wrap items-center justify-between gap-2">
            {hoveredDayIdx !== null ? (
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                {result.dayTotals7[hoveredDayIdx].label}:{' '}
                {result.dayTotals7[hoveredDayIdx].count.toLocaleString()} titles
                {result.dayTotals7[hoveredDayIdx].medianLength !== null
                  ? ` · Med len ${result.dayTotals7[hoveredDayIdx].medianLength!.toFixed(1)} ch`
                  : ''}
                {result.dayTotals7[hoveredDayIdx].medianOutcome !== null
                  ? ` · Med ${outcomeLabel} ${formatOutcomeCompact(result.dayTotals7[hoveredDayIdx].medianOutcome!)}`
                  : ''}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <Info className="w-3.5 h-3.5 shrink-0" />
                Date-only timestamps detected (no time-of-day component); showing Day-of-Week distribution instead of an hour grid.
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto">
            <div className="min-w-[640px] space-y-1">
              <div className="grid grid-cols-[44px_repeat(24,minmax(0,1fr))] gap-1 text-[9px] font-mono text-slate-400">
                <div />
                {Array.from({ length: 24 }, (_, h) => (
                  <div key={h} className="text-center">
                    {h % 3 === 0 ? `${String(h).padStart(2, '0')}` : ''}
                  </div>
                ))}
              </div>
              {result.matrix7x24.map((row, dIdx) => (
                <div
                  key={DAY_LABELS[dIdx]}
                  className="grid grid-cols-[44px_repeat(24,minmax(0,1fr))] gap-1 items-center"
                >
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {DAY_LABELS[dIdx]}
                  </span>
                  {row.map((cell) => {
                    const metricVal =
                      effectiveMetric === 'count'
                        ? cell.count
                        : effectiveMetric === 'length'
                          ? cell.medianLength
                          : cell.medianOutcome;
                    const opacity = cellOpacity(metricVal, cell.count);
                    const isHovered =
                      hoveredCell?.day === cell.day && hoveredCell?.hour === cell.hour;

                    return (
                      <div
                        key={cell.hour}
                        onMouseEnter={() => setHoveredCell(cell)}
                        onMouseLeave={() => setHoveredCell(null)}
                        className={`h-6 rounded-xs transition-all border ${
                          isHovered
                            ? 'border-slate-900 dark:border-white scale-105'
                            : 'border-slate-200/60 dark:border-slate-800/80'
                        }`}
                        style={{
                          backgroundColor:
                            cell.count > 0
                              ? `rgba(${rgbColor}, ${opacity.toFixed(3)})`
                              : undefined,
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="min-h-[28px] px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-xs flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
            {hoveredCell ? (
              <>
                <span className="font-sans font-semibold text-slate-900 dark:text-slate-100">
                  {DAY_LABELS[hoveredCell.day]} {String(hoveredCell.hour).padStart(2, '0')}:00 UTC
                </span>
                <span className="text-slate-600 dark:text-slate-300">
                  {hoveredCell.count.toLocaleString()} titles
                  {hoveredCell.medianLength !== null
                    ? ` · Med len ${hoveredCell.medianLength.toFixed(1)} ch`
                    : ''}
                  {hoveredCell.medianOutcome !== null
                    ? ` · Med ${outcomeLabel} ${formatOutcomeCompact(hoveredCell.medianOutcome)}`
                    : ''}
                </span>
              </>
            ) : (
              <span className="font-sans text-slate-500 dark:text-slate-400">
                Hover any cell to inspect exact title count, median length, and median {outcomeLabel}.
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
