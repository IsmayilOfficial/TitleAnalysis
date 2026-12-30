import React, { useMemo, useState } from 'react';
import { TrendPeriodBucket } from '../../types/analysis';
import { formatOutcomeCompact } from '../../lib/outcomeCorrelation';

interface TrendTimeSeriesChartProps {
  buckets: TrendPeriodBucket[];
  granularity: 'day' | 'month';
  outcomeLabel?: string;
}

export const TrendTimeSeriesChart: React.FC<TrendTimeSeriesChartProps> = ({
  buckets,
  granularity,
  outcomeLabel = 'views',
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [outcomeMode, setOutcomeMode] = useState<'off' | 'median' | 'mean'>('median');

  const hasOutcomes = useMemo(
    () => buckets.some((b) => b.meanOutcome !== null || b.medianOutcome !== null),
    [buckets],
  );
  const activeOutcomeMode = hasOutcomes ? outcomeMode : 'off';

  const { minY, maxY, minOut, maxOut } = useMemo(() => {
    if (buckets.length === 0) return { minY: 0, maxY: 100, minOut: 0, maxOut: 1 };
    let lo = Infinity;
    let hi = -Infinity;
    let oLo = Infinity;
    let oHi = -Infinity;
    for (const b of buckets) {
      lo = Math.min(lo, b.meanLength, b.medianLength);
      hi = Math.max(hi, b.meanLength, b.medianLength);
      const ov = activeOutcomeMode === 'mean' ? b.meanOutcome : b.medianOutcome;
      if (ov !== null && Number.isFinite(ov)) {
        oLo = Math.min(oLo, ov);
        oHi = Math.max(oHi, ov);
      }
    }
    const pad = Math.max(4, (hi - lo) * 0.18);
    const outPad = Number.isFinite(oLo) ? Math.max(1, (oHi - oLo) * 0.18) : 1;
    return {
      minY: Math.max(0, Math.floor(lo - pad)),
      maxY: Math.ceil(hi + pad),
      minOut: Number.isFinite(oLo) ? Math.max(0, oLo - outPad) : 0,
      maxOut: Number.isFinite(oHi) ? oHi + outPad : 1,
    };
  }, [buckets, activeOutcomeMode]);

  if (buckets.length === 0) return null;

  const width = 820;
  const height = 280;
  const margin = {
    top: 22,
    right: activeOutcomeMode !== 'off' ? 68 : 24,
    bottom: 48,
    left: 54,
  };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const xScale = (idx: number) =>
    buckets.length <= 1
      ? margin.left + plotW / 2
      : margin.left + (idx / (buckets.length - 1)) * plotW;

  const yRange = maxY - minY || 1;
  const yScale = (val: number) => margin.top + plotH - ((val - minY) / yRange) * plotH;

  const outRange = maxOut - minOut || 1;
  const yOutScale = (val: number) =>
    margin.top + plotH - ((val - minOut) / outRange) * plotH;

  const meanPath = buckets
    .map((b, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(2)} ${yScale(b.meanLength).toFixed(2)}`)
    .join(' ');

  const medianPath = buckets
    .map((b, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(2)} ${yScale(b.medianLength).toFixed(2)}`)
    .join(' ');

  const maPoints = buckets
    .map((b, i) => (b.movingAverageMean !== null ? { i, val: b.movingAverageMean } : null))
    .filter((pt): pt is { i: number; val: number } => pt !== null);

  const maPath = maPoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${xScale(pt.i).toFixed(2)} ${yScale(pt.val).toFixed(2)}`)
    .join(' ');

  const outcomePoints =
    activeOutcomeMode === 'off'
      ? []
      : buckets
          .map((b, i) => {
            const val = activeOutcomeMode === 'mean' ? b.meanOutcome : b.medianOutcome;
            return val !== null && Number.isFinite(val) ? { i, val } : null;
          })
          .filter((pt): pt is { i: number; val: number } => pt !== null);

  const outcomePath = outcomePoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${xScale(pt.i).toFixed(2)} ${yOutScale(pt.val).toFixed(2)}`)
    .join(' ');

  const hovered = hoverIdx !== null ? buckets[hoverIdx] : null;

  return (
    <div className="surface-card rounded-xl p-5 sm:p-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            Title Length Trend Over Time ({granularity === 'day' ? 'Daily' : 'Monthly'})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tracks period mean, median, and 3-period moving average
            {hasOutcomes ? ` alongside ${outcomeLabel} over time` : ' across dated records'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
              <span className="w-3 h-0.5 bg-indigo-500 inline-block" />
              Mean Len
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
              <span className="w-3 h-0.5 bg-emerald-500 inline-block" />
              Median Len
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
              <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-500 inline-block" />
              3-Period MA
            </span>
            {activeOutcomeMode !== 'off' && (
              <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                <span className="w-3 h-0.5 border-t-2 border-dotted border-rose-500 inline-block" />
                {activeOutcomeMode === 'mean' ? 'Mean' : 'Med'} {outcomeLabel}
              </span>
            )}
          </div>

          {hasOutcomes && (
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 text-[11px]">
              {(['off', 'median', 'mean'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setOutcomeMode(mode)}
                  className={`px-2 py-0.5 rounded-md font-medium capitalize cursor-pointer ${
                    outcomeMode === mode
                      ? 'bg-white dark:bg-slate-800 text-rose-600 dark:text-rose-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {mode === 'off' ? 'No Overlay' : mode === 'median' ? `Med ${outcomeLabel}` : `Avg ${outcomeLabel}`}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[460px] select-none"
          role="img"
          aria-label="Title length time series chart"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
            const val = minY + frac * yRange;
            const y = yScale(val);
            const outVal = minOut + frac * outRange;
            return (
              <g key={idx}>
                <line
                  x1={margin.left}
                  y1={y}
                  x2={width - margin.right}
                  y2={y}
                  className="stroke-slate-200/80 dark:stroke-slate-800/80"
                  strokeDasharray={idx === 0 ? undefined : '2 3'}
                />
                <text
                  x={margin.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {Math.round(val)}
                </text>
                {activeOutcomeMode !== 'off' && (
                  <text
                    x={width - margin.right + 8}
                    y={y + 4}
                    textAnchor="start"
                    className="fill-rose-500/80 dark:fill-rose-400/80 text-[10px] font-mono tabular-nums"
                  >
                    {formatOutcomeCompact(outVal)}
                  </text>
                )}
              </g>
            );
          })}

          <path
            d={meanPath}
            fill="none"
            className="stroke-indigo-500"
            strokeWidth={2.2}
            strokeLinecap="round"
          />
          <path
            d={medianPath}
            fill="none"
            className="stroke-emerald-500"
            strokeWidth={2}
            strokeLinecap="round"
          />
          {maPath && (
            <path
              d={maPath}
              fill="none"
              className="stroke-amber-500"
              strokeWidth={2}
              strokeDasharray="5 3"
              strokeLinecap="round"
            />
          )}
          {outcomePath && (
            <path
              d={outcomePath}
              fill="none"
              className="stroke-rose-500"
              strokeWidth={2}
              strokeDasharray="3 3"
              strokeLinecap="round"
            />
          )}

          {outcomePoints.map((pt) => (
            <circle
              key={`out-${pt.i}`}
              cx={xScale(pt.i)}
              cy={yOutScale(pt.val)}
              r={hoverIdx === pt.i ? 4.5 : 2.5}
              className="fill-rose-500 stroke-white dark:stroke-[#0d1324]"
              strokeWidth={1.2}
            />
          ))}

          {buckets.map((b, idx) => {
            const cx = xScale(idx);
            const showLabel =
              buckets.length <= 8 ||
              idx === 0 ||
              idx === buckets.length - 1 ||
              idx % Math.ceil(buckets.length / 6) === 0;

            return (
              <g key={b.periodKey}>
                <rect
                  x={cx - plotW / Math.max(2, buckets.length * 2)}
                  y={margin.top}
                  width={plotW / Math.max(1, buckets.length)}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(idx)}
                />
                <circle
                  cx={cx}
                  cy={yScale(b.meanLength)}
                  r={hoverIdx === idx ? 5 : 3}
                  className="fill-indigo-500 stroke-white dark:stroke-[#0d1324]"
                  strokeWidth={1.5}
                />
                {showLabel && (
                  <text
                    x={cx}
                    y={margin.top + plotH + 18}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                  >
                    {b.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {hovered && (
        <div className="mt-2 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Period: {hovered.label} ({hovered.count.toLocaleString()} titles)
          </span>
          <span>
            Mean: {hovered.meanLength.toFixed(1)} · Median: {hovered.medianLength.toFixed(1)}
            {hovered.movingAverageMean !== null
              ? ` · 3-MA: ${hovered.movingAverageMean.toFixed(1)}`
              : ''}
            {hovered.medianOutcome !== null
              ? ` · Med ${outcomeLabel}: ${formatOutcomeCompact(hovered.medianOutcome)}`
              : ''}
            {hovered.meanOutcome !== null
              ? ` · Avg ${outcomeLabel}: ${formatOutcomeCompact(hovered.meanOutcome)}`
              : ''}
          </span>
        </div>
      )}
    </div>
  );
};

