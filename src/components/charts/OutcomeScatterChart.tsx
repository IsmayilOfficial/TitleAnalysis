import React, { useMemo, useState } from 'react';
import { PenTool, X } from 'lucide-react';
import {
  OutcomeCorrelationResult,
  OutcomePoint,
  formatOutcomeCompact,
} from '../../lib/outcomeCorrelation';

interface OutcomeScatterChartProps {
  result: OutcomeCorrelationResult;
  onSendTitleToStudio?: (title: string) => void;
}

export const OutcomeScatterChart: React.FC<OutcomeScatterChartProps> = ({
  result,
  onSendTitleToStudio,
}) => {
  const [scaleMode, setScaleMode] = useState<'linear' | 'log'>('log');
  const [hovered, setHovered] = useState<OutcomePoint | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<OutcomePoint | null>(null);

  const width = 760;
  const height = 320;
  const margin = { top: 24, right: 24, bottom: 48, left: 68 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  // Cap plotted SVG nodes to 1,200 deterministically for smooth 60fps interaction on massive CSVs
  const displayedPoints = useMemo(() => {
    const pts = result.points;
    if (pts.length <= 1200) return pts;
    const step = pts.length / 1200;
    const sampled: OutcomePoint[] = [];
    for (let i = 0; i < 1200; i++) {
      sampled.push(pts[Math.floor(i * step)]);
    }
    return sampled;
  }, [result.points]);

  const { minX, maxX, minY, maxY, regression, activeCorr } = useMemo(() => {
    let xLo = Infinity;
    let xHi = -Infinity;
    let yLo = Infinity;
    let yHi = -Infinity;

    for (const p of result.points) {
      const yVal = scaleMode === 'log' ? p.logOutcome : p.outcome;
      if (p.length < xLo) xLo = p.length;
      if (p.length > xHi) xHi = p.length;
      if (yVal < yLo) yLo = yVal;
      if (yVal > yHi) yHi = yVal;
    }

    if (!Number.isFinite(xLo)) {
      return {
        minX: 0,
        maxX: 100,
        minY: 0,
        maxY: 1,
        regression: null,
        activeCorr: null,
      };
    }

    const xPad = Math.max(2, (xHi - xLo) * 0.04);
    const yPad = Math.max(0.1, (yHi - yLo) * 0.08);
    return {
      minX: Math.max(0, xLo - xPad),
      maxX: xHi + xPad,
      minY: scaleMode === 'log' ? Math.max(0, yLo - yPad * 0.5) : 0,
      maxY: yHi + yPad,
      regression: scaleMode === 'log' ? result.logRegression : result.linearRegression,
      activeCorr: scaleMode === 'log' ? result.pearsonLog : result.pearson,
    };
  }, [result, scaleMode]);

  const xSpan = Math.max(1, maxX - minX);
  const ySpan = Math.max(0.0001, maxY - minY);

  const xScale = (x: number) => margin.left + ((x - minX) / xSpan) * plotW;
  const yScale = (y: number) => margin.top + plotH - ((y - minY) / ySpan) * plotH;

  const formatYTick = (val: number) => {
    if (scaleMode === 'log') {
      const actual = Math.max(0, Math.pow(10, val) - 1);
      return formatOutcomeCompact(actual);
    }
    return formatOutcomeCompact(val);
  };

  const maxBucketMean = useMemo(
    () =>
      result.buckets.reduce((m, b) => (b.meanOutcome > m ? b.meanOutcome : m), 1),
    [result.buckets],
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Scatter Plot + OLS Trendline */}
      <div className="xl:col-span-8 surface-card rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Title Length vs. {result.outcomeLabel}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {result.validCount.toLocaleString()} observations
              {displayedPoints.length < result.validCount
                ? ` (${displayedPoints.length.toLocaleString()} sampled for display; correlations use all rows)`
                : ''}
              {regression ? ` · R² = ${regression.rSquared.toFixed(3)}` : ''}
              {activeCorr
                ? ` · r = ${activeCorr.coefficient >= 0 ? '+' : ''}${activeCorr.coefficient.toFixed(3)}`
                : ''}
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 text-xs self-start sm:self-auto">
            {(
              [
                { id: 'linear', label: 'Linear' },
                { id: 'log', label: 'Log10 Scale' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScaleMode(opt.id)}
                className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  scaleMode === opt.id
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 w-full overflow-x-auto relative">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto min-w-[480px] select-none"
            role="img"
            aria-label="Title length versus outcome scatter plot"
            onMouseLeave={() => setHovered(null)}
          >
            {/* Horizontal grid & Y ticks */}
            {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
              const val = minY + frac * ySpan;
              const y = yScale(val);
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
                    {formatYTick(val)}
                  </text>
                </g>
              );
            })}

            {/* X ticks */}
            {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
              const val = minX + frac * xSpan;
              const x = xScale(val);
              return (
                <text
                  key={idx}
                  x={x}
                  y={margin.top + plotH + 18}
                  textAnchor="middle"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {Math.round(val)}
                </text>
              );
            })}

            {/* Axes labels */}
            <text
              x={margin.left + plotW / 2}
              y={height - 10}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 text-[11px] font-medium"
            >
              Title Length (characters)
            </text>
            <text
              transform={`translate(16, ${margin.top + plotH / 2}) rotate(-90)`}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 text-[11px] font-medium"
            >
              {scaleMode === 'log'
                ? `${result.outcomeLabel} (log10 scale)`
                : result.outcomeLabel}
            </text>

            {/* Scatter Points */}
            {displayedPoints.map((pt) => {
              const yVal = scaleMode === 'log' ? pt.logOutcome : pt.outcome;
              const isHov = hovered?.id === pt.id;
              const isSel = selectedPoint?.id === pt.id;
              return (
                <circle
                  key={pt.id}
                  cx={xScale(pt.length)}
                  cy={yScale(yVal)}
                  r={isSel ? 7 : isHov ? 6 : 3.8}
                  data-point-id={pt.id}
                  className={
                    isSel
                      ? 'fill-amber-500 stroke-slate-900 dark:stroke-white'
                      : isHov
                        ? 'fill-rose-500 stroke-white dark:stroke-slate-950'
                        : 'fill-indigo-500/65 dark:fill-indigo-400/65 hover:fill-indigo-600'
                  }
                  strokeWidth={isSel ? 2.5 : isHov ? 2 : 0}
                  onMouseEnter={() => setHovered(pt)}
                  onClick={() =>
                    setSelectedPoint((prev) => (prev?.id === pt.id ? null : pt))
                  }
                  style={{ cursor: 'pointer' }}
                />
              );
            })}

            {/* OLS Linear Trendline */}
            {regression && (
              <line
                x1={xScale(regression.xMin)}
                y1={yScale(
                  Math.max(
                    minY,
                    Math.min(maxY, regression.intercept + regression.slope * regression.xMin),
                  ),
                )}
                x2={xScale(regression.xMax)}
                y2={yScale(
                  Math.max(
                    minY,
                    Math.min(maxY, regression.intercept + regression.slope * regression.xMax),
                  ),
                )}
                className="stroke-violet-600 dark:stroke-violet-400"
                strokeWidth={2.2}
                strokeDasharray="6 4"
              />
            )}
          </svg>
        </div>

        {/* Fixed Hover Readout Strip / Persistent Selected Point Card */}
        {selectedPoint ? (
          <div
            data-testid="scatter-selected-card"
            className="mt-3 p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="text-slate-900 dark:text-slate-100 font-semibold break-words">
                {selectedPoint.title}
              </div>
              <div className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {selectedPoint.length} chars · {selectedPoint.outcome.toLocaleString()}{' '}
                {result.outcomeLabel}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onSendTitleToStudio && (
                <button
                  type="button"
                  onClick={() => onSendTitleToStudio(selectedPoint.title)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium cursor-pointer whitespace-nowrap"
                >
                  <PenTool className="w-3 h-3" />
                  Send to Title Studio
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedPoint(null)}
                aria-label="Clear selected scatter point"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 min-h-[28px] px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-xs flex flex-wrap items-center justify-between gap-2">
            {hovered ? (
              <>
                <span className="text-slate-800 dark:text-slate-200 font-medium truncate max-w-[440px]">
                  {hovered.title}
                </span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                  {hovered.length} chars · {hovered.outcome.toLocaleString()} {result.outcomeLabel}
                </span>
              </>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">
                Hover any point to preview, or click a point to inspect and send its title to Title Studio.
              </span>
            )}
          </div>
        )}
      </div>

      {/* Outcome Averages Grouped by Length Buckets */}
      <div className="xl:col-span-4 surface-card rounded-xl p-5 sm:p-6">
        <div className="pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            {result.outcomeLabel} by Length Bucket
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Mean &amp; median {result.outcomeLabel} grouped across title length ranges.
          </p>
        </div>

        <div className="mt-4 space-y-3.5 text-xs">
          {result.buckets.map((b) => {
            const widthPct = Math.max(4, (b.meanOutcome / maxBucketMean) * 100);
            return (
              <div key={b.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {b.label}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    n={b.count.toLocaleString()}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-500 dark:from-indigo-500 dark:to-violet-400"
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-400">
                  <span>Mean: {formatOutcomeCompact(b.meanOutcome)}</span>
                  <span>Median: {formatOutcomeCompact(b.medianOutcome)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
