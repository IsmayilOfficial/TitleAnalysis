import React, { useMemo, useState } from 'react';
import { computeFullStats } from '../../lib/titleAnalysis';
import { formatOutcomeCompact } from '../../lib/outcomeCorrelation';

export interface BoxPlotSeries {
  id: string;
  name: string;
  values: number[];
  color: string;
}

interface MultiDatasetBoxPlotChartProps {
  title: string;
  subtitle?: string;
  series: BoxPlotSeries[];
  valueLabel?: string;
  formatValue?: (val: number) => string;
  allowLogToggle?: boolean;
}

export const MultiDatasetBoxPlotChart: React.FC<MultiDatasetBoxPlotChartProps> = ({
  title,
  subtitle,
  series,
  valueLabel = 'characters',
  formatValue,
  allowLogToggle = false,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [logScale, setLogScale] = useState(allowLogToggle);

  const computed = useMemo(() => {
    return series
      .map((s) => {
        const transformed = logScale
          ? s.values.map((v) => Math.log10(Math.max(0, v) + 1))
          : s.values;
        const st = computeFullStats(transformed);
        const rawSt = computeFullStats(s.values);
        if (!st || !rawSt) return null;
        const lowerWhisker =
          st.sortedValues.find((v) => v >= st.outliers.lowerFence) ?? st.min;
        const upperWhisker =
          [...st.sortedValues].reverse().find((v) => v <= st.outliers.upperFence) ??
          st.max;
        return {
          ...s,
          stats: st,
          rawStats: rawSt,
          lowerWhisker,
          upperWhisker,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [series, logScale]);

  const width = 820;
  const height = Math.max(240, 88 + computed.length * 64);
  const margin = { top: 24, right: 32, bottom: 48, left: 175 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const { domMin, domMax } = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const c of computed) {
      if (c.lowerWhisker < lo) lo = c.lowerWhisker;
      if (c.upperWhisker > hi) hi = c.upperWhisker;
      if (c.stats.min < lo) lo = c.stats.min;
      if (c.stats.max > hi) hi = c.stats.max;
    }
    if (!Number.isFinite(lo)) return { domMin: 0, domMax: 100 };
    const pad = Math.max(logScale ? 0.1 : 2, (hi - lo) * 0.05);
    return {
      domMin: Math.max(0, lo - pad),
      domMax: hi + pad,
    };
  }, [computed, logScale]);

  const span = Math.max(1e-6, domMax - domMin);
  const xScale = (val: number) => margin.left + ((val - domMin) / span) * plotW;

  const displayTick = (val: number) => {
    if (logScale) {
      const actual = Math.max(0, Math.pow(10, val) - 1);
      return formatOutcomeCompact(actual);
    }
    if (formatValue) return formatValue(val);
    return Math.round(val).toString();
  };

  const fmtRaw = (val: number) => {
    if (formatValue) return formatValue(val);
    return val.toFixed(1);
  };

  if (computed.length === 0) return null;

  const rowHeight = plotH / computed.length;
  const boxH = Math.min(28, rowHeight * 0.52);

  return (
    <div className="surface-card rounded-xl p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            {title}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {subtitle ??
              'Boxes span Q1–Q3 (IQR) with solid median bar, Tukey 1.5×IQR whiskers, and diamond mean marker.'}
          </p>
        </div>

        {allowLogToggle && (
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 text-xs self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setLogScale(false)}
              className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                !logScale
                  ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Linear
            </button>
            <button
              type="button"
              onClick={() => setLogScale(true)}
              className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                logScale
                  ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Log10
            </button>
          </div>
        )}
      </div>

      <div className="mt-4 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[560px] select-none"
          role="img"
          aria-label={title}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {/* Vertical Gridlines & X ticks */}
          {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
            const val = domMin + frac * span;
            const tx = xScale(val);
            return (
              <g key={idx}>
                <line
                  x1={tx}
                  y1={margin.top}
                  x2={tx}
                  y2={margin.top + plotH}
                  className="stroke-slate-200/80 dark:stroke-slate-800/80"
                  strokeDasharray="2 3"
                />
                <text
                  x={tx}
                  y={margin.top + plotH + 18}
                  textAnchor="middle"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {displayTick(val)}
                </text>
              </g>
            );
          })}

          {/* Dataset Box Rows */}
          {computed.map((item, idx) => {
            const cy = margin.top + rowHeight * idx + rowHeight / 2;
            const isHovered = hoveredIdx === idx;
            const xW0 = xScale(item.lowerWhisker);
            const xW1 = xScale(item.upperWhisker);
            const xQ1 = xScale(item.stats.q1);
            const xMed = xScale(item.stats.median);
            const xQ3 = xScale(item.stats.q3);
            const xMean = xScale(item.stats.mean);
            const boxW = Math.max(2, xQ3 - xQ1);
            const shortName =
              item.name.length > 24 ? `${item.name.slice(0, 22)}…` : item.name;

            return (
              <g
                key={item.id}
                onMouseEnter={() => setHoveredIdx(idx)}
                style={{ cursor: 'pointer' }}
              >
                {isHovered && (
                  <rect
                    x={margin.left}
                    y={cy - rowHeight * 0.44}
                    width={plotW}
                    height={rowHeight * 0.88}
                    rx={6}
                    className="fill-slate-100/70 dark:fill-slate-800/40"
                  />
                )}

                <text
                  x={margin.left - 12}
                  y={cy + 4}
                  textAnchor="end"
                  className="fill-slate-700 dark:fill-slate-200 text-[11px] font-medium"
                >
                  {shortName}
                </text>

                {/* Whisker line */}
                <line
                  x1={xW0}
                  y1={cy}
                  x2={xW1}
                  y2={cy}
                  stroke={item.color}
                  strokeWidth={1.8}
                  strokeOpacity={0.85}
                />
                {/* Whisker caps */}
                <line
                  x1={xW0}
                  y1={cy - boxH * 0.32}
                  x2={xW0}
                  y2={cy + boxH * 0.32}
                  stroke={item.color}
                  strokeWidth={1.8}
                />
                <line
                  x1={xW1}
                  y1={cy - boxH * 0.32}
                  x2={xW1}
                  y2={cy + boxH * 0.32}
                  stroke={item.color}
                  strokeWidth={1.8}
                />

                {/* IQR Box */}
                <rect
                  x={xQ1}
                  y={cy - boxH / 2}
                  width={boxW}
                  height={boxH}
                  rx={4}
                  fill={item.color}
                  fillOpacity={isHovered ? 0.35 : 0.22}
                  stroke={item.color}
                  strokeWidth={isHovered ? 2.4 : 1.8}
                />

                {/* Median Bar */}
                <line
                  x1={xMed}
                  y1={cy - boxH / 2}
                  x2={xMed}
                  y2={cy + boxH / 2}
                  stroke={item.color}
                  strokeWidth={3}
                />

                {/* Mean Diamond */}
                <polygon
                  points={`${xMean},${cy - 5} ${xMean + 5},${cy} ${xMean},${cy + 5} ${xMean - 5},${cy}`}
                  className="fill-white dark:fill-slate-950"
                  stroke={item.color}
                  strokeWidth={2}
                />
              </g>
            );
          })}

          <text
            x={margin.left + plotW / 2}
            y={height - 10}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[11px] font-medium"
          >
            {logScale ? `${valueLabel} (log10 scale)` : valueLabel}
          </text>
        </svg>
      </div>

      {/* Fixed Hover Readout Strip */}
      <div className="mt-3 min-h-[28px] px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-xs flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
        {hoveredIdx !== null && computed[hoveredIdx] ? (
          <>
            <span className="font-sans font-semibold text-slate-900 dark:text-slate-100">
              {computed[hoveredIdx].name} (n={computed[hoveredIdx].rawStats.count.toLocaleString()})
            </span>
            <span className="text-slate-600 dark:text-slate-300">
              Med {fmtRaw(computed[hoveredIdx].rawStats.median)} · Mean{' '}
              {fmtRaw(computed[hoveredIdx].rawStats.mean)} · Q1–Q3 [{fmtRaw(computed[hoveredIdx].rawStats.q1)},{' '}
              {fmtRaw(computed[hoveredIdx].rawStats.q3)}] · IQR {fmtRaw(computed[hoveredIdx].rawStats.iqr)}
            </span>
          </>
        ) : (
          <span className="font-sans text-slate-500 dark:text-slate-400">
            Hover any box row to inspect exact median, mean (diamond), Q1–Q3, and IQR.
          </span>
        )}
      </div>
    </div>
  );
};
