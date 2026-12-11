import React, { useId, useMemo } from 'react';
import { DatasetEntry } from '../../types/analysis';
import { computeGaussianKde, computeHistogram } from '../../lib/titleAnalysis';

interface ComparisonOverlayChartProps {
  primary: DatasetEntry;
  secondary: DatasetEntry;
  binCount: number;
}

export const ComparisonOverlayChart: React.FC<ComparisonOverlayChartProps> = ({
  primary,
  secondary,
  binCount,
}) => {
  const gradId = useId().replace(/:/g, '');

  const { domainMin, domainMax, primaryKde, secondaryKde, primaryBins, secondaryBins, maxDensity } =
    useMemo(() => {
      const allMin = Math.min(
        ...(primary.lengths.length ? primary.lengths : [0]),
        ...(secondary.lengths.length ? secondary.lengths : [0]),
      );
      const allMax = Math.max(
        ...(primary.lengths.length ? primary.lengths : [100]),
        ...(secondary.lengths.length ? secondary.lengths : [100]),
      );
      const dMin = Math.max(0, allMin);
      const dMax = allMax <= dMin ? dMin + 1 : allMax;

      const pBins = computeHistogram(primary.lengths, binCount);
      const sBins = computeHistogram(secondary.lengths, binCount);
      const pKde = computeGaussianKde(primary.lengths, dMin, dMax, 80);
      const sKde = computeGaussianKde(secondary.lengths, dMin, dMax, 80);

      const maxD = Math.max(
        ...pBins.map((b) => b.density),
        ...sBins.map((b) => b.density),
        ...pKde.map((k) => k.density),
        ...sKde.map((k) => k.density),
        0.001,
      );

      return {
        domainMin: dMin,
        domainMax: dMax,
        primaryKde: pKde,
        secondaryKde: sKde,
        primaryBins: pBins,
        secondaryBins: sBins,
        maxDensity: maxD * 1.1,
      };
    }, [primary.lengths, secondary.lengths, binCount]);

  const width = 760;
  const height = 290;
  const margin = { top: 20, right: 24, bottom: 44, left: 60 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;
  const span = domainMax - domainMin || 1;

  const xScale = (x: number) => margin.left + ((x - domainMin) / span) * plotW;
  const yScale = (d: number) => margin.top + plotH - (d / maxDensity) * plotH;

  const toPath = (pts: Array<{ x: number; density: number }>) =>
    pts
      .map(
        (pt, i) =>
          `${i === 0 ? 'M' : 'L'} ${xScale(pt.x).toFixed(2)} ${yScale(pt.density).toFixed(2)}`,
      )
      .join(' ');

  const toArea = (pts: Array<{ x: number; density: number }>) => {
    if (pts.length === 0) return '';
    return `${toPath(pts)} L ${xScale(pts[pts.length - 1].x).toFixed(2)} ${margin.top + plotH} L ${xScale(pts[0].x).toFixed(2)} ${margin.top + plotH} Z`;
  };

  return (
    <div className="surface-card rounded-xl p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            Normalized Density Comparison
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Compares probability density across datasets of different sizes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300 font-medium">
            <span className="w-3 h-0.5 bg-indigo-600 dark:bg-indigo-400 inline-block" />
            {primary.name}
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-medium">
            <span className="w-3 h-0.5 bg-emerald-600 dark:bg-emerald-400 inline-block" />
            {secondary.name}
          </span>
        </div>
      </div>

      <div className="mt-4 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[460px] select-none"
          role="img"
          aria-label="Normalized density comparison chart"
        >
          <defs>
            <linearGradient id={`${gradId}-p`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#6366f1" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id={`${gradId}-s`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
            const val = maxDensity * frac;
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
                  strokeWidth={1}
                />
                <text
                  x={margin.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {val.toFixed(4)}
                </text>
              </g>
            );
          })}

          {primaryBins.map((b) => (
            <rect
              key={`p-${b.index}`}
              x={xScale(b.x0)}
              y={yScale(b.density)}
              width={Math.max(1, xScale(b.x1) - xScale(b.x0))}
              height={Math.max(0, margin.top + plotH - yScale(b.density))}
              className="fill-indigo-500/14 dark:fill-indigo-400/14"
            />
          ))}

          {secondaryBins.map((b) => (
            <rect
              key={`s-${b.index}`}
              x={xScale(b.x0)}
              y={yScale(b.density)}
              width={Math.max(1, xScale(b.x1) - xScale(b.x0))}
              height={Math.max(0, margin.top + plotH - yScale(b.density))}
              className="fill-emerald-500/14 dark:fill-emerald-400/14"
            />
          ))}

          {primaryKde.length > 0 && (
            <>
              <path d={toArea(primaryKde)} fill={`url(#${gradId}-p)`} />
              <path
                d={toPath(primaryKde)}
                fill="none"
                className="stroke-indigo-600 dark:stroke-indigo-400"
                strokeWidth={2.5}
                strokeLinecap="round"
              />
            </>
          )}

          {secondaryKde.length > 0 && (
            <>
              <path d={toArea(secondaryKde)} fill={`url(#${gradId}-s)`} />
              <path
                d={toPath(secondaryKde)}
                fill="none"
                className="stroke-emerald-600 dark:stroke-emerald-400"
                strokeWidth={2.25}
                strokeDasharray="5 3"
                strokeLinecap="round"
              />
            </>
          )}

          <line
            x1={margin.left}
            y1={margin.top + plotH}
            x2={width - margin.right}
            y2={margin.top + plotH}
            className="stroke-slate-300 dark:stroke-slate-700"
            strokeWidth={1}
          />
          {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
            const xVal = domainMin + frac * span;
            return (
              <text
                key={idx}
                x={xScale(xVal)}
                y={margin.top + plotH + 18}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono tabular-nums"
              >
                {Math.round(xVal)}
              </text>
            );
          })}
          <text
            x={margin.left + plotW / 2}
            y={height - 6}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-xs font-medium"
          >
            Character Length
          </text>
        </svg>
      </div>
    </div>
  );
};
