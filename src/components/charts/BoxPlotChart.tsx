import React, { useId } from 'react';
import { FullStats } from '../../types/analysis';

interface BoxPlotChartProps {
  stats: FullStats | null;
}

export const BoxPlotChart: React.FC<BoxPlotChartProps> = ({ stats }) => {
  const gradId = useId().replace(/:/g, '');

  if (!stats || stats.count === 0) {
    return (
      <div className="surface-card rounded-xl p-6 text-sm text-slate-500 dark:text-slate-400">
        No observations available for box plot analysis.
      </div>
    );
  }

  const width = 760;
  const height = 216;
  const margin = { top: 30, right: 28, bottom: 44, left: 28 };
  const plotW = width - margin.left - margin.right;

  const domainMin = stats.min;
  const domainMax = stats.max === stats.min ? stats.min + 1 : stats.max;
  const span = domainMax - domainMin;

  const xScale = (val: number) =>
    margin.left + ((val - domainMin) / span) * plotW;

  const whiskerLow = Math.max(stats.min, stats.outliers.lowerFence);
  const whiskerHigh = Math.min(stats.max, stats.outliers.upperFence);

  const centerY = 96;
  const boxHeight = 48;

  const xTicks = Array.from({ length: 6 }, (_, i) => {
    const val = domainMin + (span * i) / 5;
    return Math.round(val);
  });

  return (
    <div className="surface-card rounded-xl p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            Box &amp; Whisker Plot (1.5×IQR Fences)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Visualizes quartiles (Q1–Q3), median, mean, Tukey fences, and outlier
            observations.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
          IQR: {stats.iqr.toFixed(1)} · Outliers:{' '}
          {stats.outliers.totalOutlierCount.toLocaleString()} (
          {stats.outliers.outlierPercentage.toFixed(2)}%)
        </div>
      </div>

      <div className="mt-4 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[460px] select-none"
          role="img"
          aria-label="Box plot of title character lengths"
        >
          <defs>
            <linearGradient id={`${gradId}-iqr`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.18" />
              <stop offset="50%" stopColor="#8b5cf6" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#6366f1" stopOpacity="0.18" />
            </linearGradient>
          </defs>

          <line
            x1={xScale(whiskerLow)}
            y1={centerY}
            x2={xScale(whiskerHigh)}
            y2={centerY}
            className="stroke-slate-300 dark:stroke-slate-600"
            strokeWidth={2}
          />

          <line
            x1={xScale(whiskerLow)}
            y1={centerY - 14}
            x2={xScale(whiskerLow)}
            y2={centerY + 14}
            className="stroke-slate-400 dark:stroke-slate-500"
            strokeWidth={2}
            strokeLinecap="round"
          />
          <line
            x1={xScale(whiskerHigh)}
            y1={centerY - 14}
            x2={xScale(whiskerHigh)}
            y2={centerY + 14}
            className="stroke-slate-400 dark:stroke-slate-500"
            strokeWidth={2}
            strokeLinecap="round"
          />

          <rect
            x={xScale(stats.q1)}
            y={centerY - boxHeight / 2}
            width={Math.max(2, xScale(stats.q3) - xScale(stats.q1))}
            height={boxHeight}
            rx={6}
            fill={`url(#${gradId}-iqr)`}
            className="stroke-indigo-600 dark:stroke-indigo-400"
            strokeWidth={2}
          />

          <line
            x1={xScale(stats.median)}
            y1={centerY - boxHeight / 2}
            x2={xScale(stats.median)}
            y2={centerY + boxHeight / 2}
            className="stroke-indigo-700 dark:stroke-indigo-300"
            strokeWidth={3}
          />

          <polygon
            points={`${xScale(stats.mean)},${centerY - 6.5} ${xScale(stats.mean) + 6.5},${centerY} ${xScale(stats.mean)},${centerY + 6.5} ${xScale(stats.mean) - 6.5},${centerY}`}
            className="fill-amber-500 dark:fill-amber-400 stroke-white dark:stroke-[#0D1324]"
            strokeWidth={1.5}
          />

          {stats.outliers.sampleOutliers.map((val, idx) => (
            <circle
              key={`${val}-${idx}`}
              cx={xScale(val)}
              cy={centerY + ((idx % 3) - 1) * 5}
              r={3.5}
              className="fill-rose-500/80 dark:fill-rose-400/80"
            />
          ))}

          <text
            x={xScale(stats.q1)}
            y={centerY - boxHeight / 2 - 10}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
          >
            Q1 {stats.q1.toFixed(0)}
          </text>
          <text
            x={xScale(stats.median)}
            y={centerY - boxHeight / 2 - 23}
            textAnchor="middle"
            className="fill-indigo-700 dark:fill-indigo-300 text-[11px] font-mono tabular-nums font-semibold"
          >
            Med {stats.median.toFixed(0)}
          </text>
          <text
            x={xScale(stats.q3)}
            y={centerY - boxHeight / 2 - 10}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
          >
            Q3 {stats.q3.toFixed(0)}
          </text>

          <line
            x1={margin.left}
            y1={height - margin.bottom}
            x2={width - margin.right}
            y2={height - margin.bottom}
            className="stroke-slate-300 dark:stroke-slate-700"
            strokeWidth={1}
          />
          {xTicks.map((tick, idx) => (
            <g key={`${tick}-${idx}`}>
              <line
                x1={xScale(tick)}
                y1={height - margin.bottom}
                x2={xScale(tick)}
                y2={height - margin.bottom + 5}
                className="stroke-slate-300 dark:stroke-slate-700"
                strokeWidth={1}
              />
              <text
                x={xScale(tick)}
                y={height - margin.bottom + 18}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono tabular-nums"
              >
                {tick}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div className="mt-2 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
        <span className="font-mono tabular-nums">
          Lower fence: {stats.outliers.lowerFence.toFixed(1)}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">
          Upper fence: {stats.outliers.upperFence.toFixed(1)}
        </span>
        <span aria-hidden="true">·</span>
        <span className="text-amber-600 dark:text-amber-400 font-mono tabular-nums">
          Mean diamond: {stats.mean.toFixed(1)}
        </span>
      </div>
    </div>
  );
};
