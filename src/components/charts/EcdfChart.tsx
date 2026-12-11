import React, { useMemo, useState } from 'react';
import { EcdfPoint, FullStats } from '../../types/analysis';
import { computeEcdf } from '../../lib/titleAnalysis';

interface EcdfChartProps {
  stats: FullStats | null;
}

export const EcdfChart: React.FC<EcdfChartProps> = ({ stats }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const points: EcdfPoint[] = useMemo(() => {
    if (!stats || stats.sortedValues.length === 0) return [];
    return computeEcdf(stats.sortedValues, 72);
  }, [stats]);

  if (!stats || points.length === 0) {
    return (
      <div className="bg-white dark:bg-[#11172A] border border-slate-200 dark:border-slate-800/90 rounded-xl p-6 text-sm text-slate-500 dark:text-slate-400">
        No observations available for cumulative distribution.
      </div>
    );
  }

  const width = 760;
  const height = 270;
  const margin = { top: 20, right: 24, bottom: 44, left: 56 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const minX = points[0].x;
  const maxX =
    points[points.length - 1].x === minX
      ? minX + 1
      : points[points.length - 1].x;

  const xScale = (x: number) =>
    margin.left + ((x - minX) / (maxX - minX)) * plotW;
  const yScale = (pct: number) => margin.top + plotH - (pct / 100) * plotH;

  const pathD = points
    .map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${xScale(pt.x).toFixed(2)} ${yScale(pt.cumulativePct).toFixed(2)}`,
    )
    .join(' ');

  const areaD = `${pathD} L ${xScale(points[points.length - 1].x).toFixed(2)} ${margin.top + plotH} L ${xScale(points[0].x).toFixed(2)} ${margin.top + plotH} Z`;

  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="bg-white dark:bg-[#11172A] border border-slate-200 dark:border-slate-800/90 rounded-xl p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Cumulative Distribution (ECDF)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Percentage of titles at or below each character length threshold.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
          {activePoint
            ? `≤ ${activePoint.x.toFixed(0)} chars: ${activePoint.cumulativePct.toFixed(1)}% of titles`
            : `Median (50%): ${stats.median.toFixed(1)} chars`}
        </div>
      </div>

      <div className="mt-4 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[460px] select-none"
          role="img"
          aria-label="Empirical cumulative distribution curve"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {[0, 25, 50, 75, 100].map((pct) => (
            <g key={pct}>
              <line
                x1={margin.left}
                y1={yScale(pct)}
                x2={width - margin.right}
                y2={yScale(pct)}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth={1}
              />
              <text
                x={margin.left - 8}
                y={yScale(pct) + 4}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono tabular-nums"
              >
                {pct}%
              </text>
            </g>
          ))}

          <path
            d={areaD}
            className="fill-indigo-600/10 dark:fill-indigo-400/10"
          />
          <path
            d={pathD}
            fill="none"
            className="stroke-indigo-600 dark:stroke-indigo-400"
            strokeWidth={2.25}
          />

          {/* Interactive hit bands */}
          {points.map((pt, i) => {
            const bandW = plotW / points.length;
            return (
              <rect
                key={i}
                x={xScale(pt.x) - bandW / 2}
                y={margin.top}
                width={bandW}
                height={plotH}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverIdx(i)}
              />
            );
          })}

          {activePoint && (
            <g className="pointer-events-none">
              <line
                x1={xScale(activePoint.x)}
                y1={margin.top}
                x2={xScale(activePoint.x)}
                y2={margin.top + plotH}
                className="stroke-violet-500 dark:stroke-violet-400"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <circle
                cx={xScale(activePoint.x)}
                cy={yScale(activePoint.cumulativePct)}
                r={4.5}
                className="fill-indigo-600 dark:fill-indigo-400 stroke-white dark:stroke-[#11172A]"
                strokeWidth={2}
              />
            </g>
          )}

          {/* X Axis ticks */}
          <line
            x1={margin.left}
            y1={margin.top + plotH}
            x2={width - margin.right}
            y2={margin.top + plotH}
            className="stroke-slate-300 dark:stroke-slate-700"
            strokeWidth={1}
          />
          {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
            const xVal = minX + frac * (maxX - minX);
            return (
              <text
                key={idx}
                x={xScale(xVal)}
                y={margin.top + plotH + 18}
                textAnchor="middle"
                className="fill-slate-600 dark:fill-slate-400 text-[11px] font-mono tabular-nums"
              >
                {Math.round(xVal)}
              </text>
            );
          })}

          <text
            x={margin.left + plotW / 2}
            y={height - 6}
            textAnchor="middle"
            className="fill-slate-600 dark:fill-slate-400 text-xs font-medium"
          >
            Character Length
          </text>
        </svg>
      </div>
    </div>
  );
};
