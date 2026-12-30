import React, { useMemo, useState } from 'react';
import {
  MultipleRegressionResult,
  RegressionResidualPoint,
} from '../../lib/advancedStats';

interface ResidualPlotChartProps {
  result: MultipleRegressionResult;
}

export const ResidualPlotChart: React.FC<ResidualPlotChartProps> = ({ result }) => {
  const [hovered, setHovered] = useState<RegressionResidualPoint | null>(null);

  const bounds = useMemo(() => {
    const pts = result.residuals;
    if (pts.length === 0) {
      return { minX: 0, maxX: 1, maxAbsY: 1 };
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let maxAbsY = 0;
    for (const pt of pts) {
      if (pt.fitted < minX) minX = pt.fitted;
      if (pt.fitted > maxX) maxX = pt.fitted;
      const ay = Math.abs(pt.residual);
      if (ay > maxAbsY) maxAbsY = ay;
    }
    const xPad = Math.max(0.05, (maxX - minX) * 0.08);
    return {
      minX: minX - xPad,
      maxX: maxX + xPad,
      maxAbsY: Math.max(0.1, maxAbsY * 1.12),
    };
  }, [result.residuals]);

  if (result.residuals.length === 0) return null;

  const width = 760;
  const height = 240;
  const margin = { top: 20, right: 24, bottom: 42, left: 56 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const xSpan = Math.max(1e-6, bounds.maxX - bounds.minX);
  const xScale = (val: number) => margin.left + ((val - bounds.minX) / xSpan) * plotW;
  const yScale = (val: number) =>
    margin.top + plotH / 2 - (val / bounds.maxAbsY) * (plotH / 2);

  const zeroY = yScale(0);
  const yTicks = [-bounds.maxAbsY, -bounds.maxAbsY / 2, 0, bounds.maxAbsY / 2, bounds.maxAbsY];
  const xTicks = Array.from({ length: 5 }, (_, i) => bounds.minX + (i / 4) * xSpan);

  return (
    <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Residuals vs. Fitted Plot (log10 {result.outcomeLabel})
          </h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Points should scatter randomly around 0. Curves or funnels suggest non-linearity or unequal variance.
          </p>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {result.residuals.length.toLocaleString()} points · RSE = {result.residualStdErr.toFixed(3)}
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[440px] select-none"
          role="img"
          aria-label="Multiple regression residuals vs fitted scatter plot"
          onMouseLeave={() => setHovered(null)}
        >
          {yTicks.map((val, idx) => {
            const y = yScale(val);
            const isZero = Math.abs(val) < 1e-9;
            return (
              <g key={idx}>
                <line
                  x1={margin.left}
                  y1={y}
                  x2={width - margin.right}
                  y2={y}
                  className={
                    isZero
                      ? 'stroke-rose-400 dark:stroke-rose-500'
                      : 'stroke-slate-200/80 dark:stroke-slate-800/80'
                  }
                  strokeDasharray={isZero ? '5 4' : '2 3'}
                  strokeWidth={isZero ? 1.5 : 1}
                />
                <text
                  x={margin.left - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {val >= 0 && !isZero ? '+' : ''}
                  {val.toFixed(2)}
                </text>
              </g>
            );
          })}

          {xTicks.map((val, idx) => {
            const x = xScale(val);
            return (
              <g key={idx}>
                <line
                  x1={x}
                  y1={margin.top + plotH}
                  x2={x}
                  y2={margin.top + plotH + 4}
                  className="stroke-slate-300 dark:stroke-slate-700"
                />
                <text
                  x={x}
                  y={margin.top + plotH + 17}
                  textAnchor="middle"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {val.toFixed(2)}
                </text>
              </g>
            );
          })}

          <text
            x={margin.left + plotW / 2}
            y={height - 6}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[10px]"
          >
            Fitted log10({result.outcomeLabel} + 1)
          </text>

          <line
            x1={margin.left}
            y1={zeroY}
            x2={width - margin.right}
            y2={zeroY}
            stroke="transparent"
          />

          {result.residuals.map((pt, idx) => {
            const isHovered = hovered === pt;
            const cx = xScale(pt.fitted);
            const cy = yScale(pt.residual);
            return (
              <circle
                key={idx}
                cx={cx}
                cy={cy}
                r={isHovered ? 5.2 : 3.1}
                fillOpacity={isHovered ? 1 : 0.62}
                className={
                  isHovered
                    ? 'fill-rose-500 stroke-white dark:stroke-slate-950 cursor-pointer'
                    : pt.residual >= 0
                      ? 'fill-indigo-500 dark:fill-indigo-400 cursor-pointer'
                      : 'fill-violet-500 dark:fill-violet-400 cursor-pointer'
                }
                strokeWidth={isHovered ? 1.5 : 0}
                onMouseEnter={() => setHovered(pt)}
              />
            );
          })}
        </svg>
      </div>

      <div className="min-h-[28px] px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-xs flex flex-wrap items-center justify-between gap-2">
        {hovered ? (
          <>
            <span className="text-slate-800 dark:text-slate-200 font-medium truncate max-w-md">
              {hovered.title}
            </span>
            <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
              {hovered.length} ch · Fitted {hovered.fitted.toFixed(3)} · Resid{' '}
              {hovered.residual >= 0 ? '+' : ''}
              {hovered.residual.toFixed(3)}
            </span>
          </>
        ) : (
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Hover any point to inspect its title, length, fitted prediction, and residual error.
          </span>
        )}
      </div>
    </div>
  );
};
