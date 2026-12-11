import React, { useId, useMemo, useState } from 'react';
import { DatasetEntry } from '../../types/analysis';
import { computeGaussianKde } from '../../lib/titleAnalysis';

const COMPARISON_PALETTE = [
  { stroke: '#6366f1', text: 'text-indigo-600 dark:text-indigo-400', dot: 'bg-indigo-500' },
  { stroke: '#10b981', text: 'text-emerald-600 dark:text-emerald-400', dot: 'bg-emerald-500' },
  { stroke: '#f59e0b', text: 'text-amber-600 dark:text-amber-400', dot: 'bg-amber-500' },
  { stroke: '#f43f5e', text: 'text-rose-600 dark:text-rose-400', dot: 'bg-rose-500' },
];

interface MultiDatasetOverlayChartProps {
  datasets: DatasetEntry[];
}

export const MultiDatasetOverlayChart: React.FC<MultiDatasetOverlayChartProps> = ({
  datasets,
}) => {
  const gradId = useId().replace(/:/g, '');
  const [hoverX, setHoverX] = useState<number | null>(null);

  const { domainMin, domainMax, series, maxDensity } = useMemo(() => {
    const validSets = datasets.filter((d) => d.lengths.length > 0).slice(0, 4);
    if (validSets.length === 0) {
      return { domainMin: 0, domainMax: 100, series: [], maxDensity: 0.02 };
    }

    let dMin = Infinity;
    let dMax = -Infinity;
    for (const ds of validSets) {
      for (let i = 0; i < ds.lengths.length; i++) {
        if (ds.lengths[i] < dMin) dMin = ds.lengths[i];
        if (ds.lengths[i] > dMax) dMax = ds.lengths[i];
      }
    }
    dMin = Math.max(0, dMin);
    if (dMax <= dMin) dMax = dMin + 1;

    let topD = 0.002;
    const computedSeries = validSets.map((ds, idx) => {
      const kde = computeGaussianKde(ds.lengths, dMin, dMax, 96);
      for (const pt of kde) {
        if (pt.density > topD) topD = pt.density;
      }
      return {
        dataset: ds,
        kde,
        color: COMPARISON_PALETTE[idx % COMPARISON_PALETTE.length],
      };
    });

    return {
      domainMin: dMin,
      domainMax: dMax,
      series: computedSeries,
      maxDensity: topD * 1.12,
    };
  }, [datasets]);

  const width = 820;
  const height = 310;
  const margin = { top: 22, right: 24, bottom: 44, left: 62 };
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            Multi-Dataset Density Overlay (KDE)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Normalized Gaussian probability density curves across {series.length} selected datasets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {series.map((s) => (
            <span
              key={s.dataset.id}
              className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300"
            >
              <span className={`w-2.5 h-2.5 rounded-full ${s.color.dot}`} />
              <span className="max-w-[160px] truncate">{s.dataset.name}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[480px] select-none"
          role="img"
          aria-label="Multi-dataset density overlay chart"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const svgX = ((e.clientX - rect.left) / rect.width) * width;
            if (svgX >= margin.left && svgX <= width - margin.right) {
              const charLen = domainMin + ((svgX - margin.left) / plotW) * span;
              setHoverX(Math.round(charLen));
            } else {
              setHoverX(null);
            }
          }}
          onMouseLeave={() => setHoverX(null)}
        >
          <defs>
            {series.map((s, idx) => (
              <linearGradient key={s.dataset.id} id={`${gradId}-${idx}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color.stroke} stopOpacity="0.16" />
                <stop offset="100%" stopColor={s.color.stroke} stopOpacity="0.0" />
              </linearGradient>
            ))}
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

          {series.map((s, idx) =>
            s.kde.length > 0 ? (
              <g key={s.dataset.id}>
                <path d={toArea(s.kde)} fill={`url(#${gradId}-${idx})`} />
                <path
                  d={toPath(s.kde)}
                  fill="none"
                  stroke={s.color.stroke}
                  strokeWidth={idx === 0 ? 2.6 : 2.1}
                  strokeDasharray={idx >= 2 ? '5 3' : undefined}
                  strokeLinecap="round"
                />
              </g>
            ) : null,
          )}

          {hoverX !== null && (
            <g>
              <line
                x1={xScale(hoverX)}
                y1={margin.top}
                x2={xScale(hoverX)}
                y2={margin.top + plotH}
                className="stroke-slate-400 dark:stroke-slate-500"
                strokeDasharray="3 3"
                strokeWidth={1}
              />
              <text
                x={Math.min(width - margin.right - 40, Math.max(margin.left + 40, xScale(hoverX)))}
                y={margin.top + 12}
                textAnchor="middle"
                className="fill-slate-700 dark:fill-slate-200 text-[11px] font-mono font-semibold"
              >
                {hoverX} chars
              </text>
            </g>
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
