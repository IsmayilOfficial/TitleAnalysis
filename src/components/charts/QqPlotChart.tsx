import React, { useMemo, useState } from 'react';
import { NormalityTestResult, QqPlotPoint } from '../../lib/advancedStats';

interface QqPlotChartProps {
  result: NormalityTestResult;
}

export const QqPlotChart: React.FC<QqPlotChartProps> = ({ result }) => {
  const [hovered, setHovered] = useState<{ pt: QqPlotPoint; x: number; y: number } | null>(null);

  const layout = useMemo(() => {
    const width = 560;
    const height = 280;
    const margin = { top: 20, right: 24, bottom: 44, left: 52 };
    const plotW = width - margin.left - margin.right;
    const plotH = height - margin.top - margin.bottom;

    const zs = result.qqPoints.map((p) => p.theoreticalZ);
    const ys = result.qqPoints.flatMap((p) => [p.observed, p.expectedNormal]);

    const zMin = Math.min(...zs, -2.5);
    const zMax = Math.max(...zs, 2.5);
    const yMinRaw = Math.min(...ys);
    const yMaxRaw = Math.max(...ys);
    const yPad = Math.max(1, (yMaxRaw - yMinRaw) * 0.08);
    const yMin = yMinRaw - yPad;
    const yMax = yMaxRaw + yPad;

    const xScale = (z: number) => margin.left + ((z - zMin) / Math.max(1e-6, zMax - zMin)) * plotW;
    const yScale = (v: number) =>
      margin.top + plotH - ((v - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;

    const lineStart = {
      x: xScale(zMin),
      y: yScale(result.mean + result.std * zMin),
    };
    const lineEnd = {
      x: xScale(zMax),
      y: yScale(result.mean + result.std * zMax),
    };

    const xTicks = [-3, -2, -1, 0, 1, 2, 3].filter((t) => t >= zMin - 0.1 && t <= zMax + 0.1);
    const yTicks = Array.from({ length: 5 }, (_, i) => yMin + ((yMax - yMin) * i) / 4);

    return { width, height, margin, plotW, plotH, xScale, yScale, lineStart, lineEnd, xTicks, yTicks };
  }, [result]);

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Normal Q-Q Plot comparing sample quantiles to theoretical normal quantiles"
      >
        {/* Grid lines */}
        {layout.yTicks.map((tick) => {
          const py = layout.yScale(tick);
          return (
            <g key={`y-${tick.toFixed(2)}`}>
              <line
                x1={layout.margin.left}
                x2={layout.width - layout.margin.right}
                y1={py}
                y2={py}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeDasharray="3 3"
              />
              <text
                x={layout.margin.left - 8}
                y={py + 3}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
              >
                {tick.toFixed(0)}
              </text>
            </g>
          );
        })}

        {layout.xTicks.map((tick) => {
          const px = layout.xScale(tick);
          return (
            <g key={`x-${tick}`}>
              <line
                x1={px}
                x2={px}
                y1={layout.margin.top}
                y2={layout.margin.top + layout.plotH}
                className="stroke-slate-100 dark:stroke-slate-800/60"
              />
              <text
                x={px}
                y={layout.margin.top + layout.plotH + 16}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
              >
                {tick > 0 ? `+${tick}` : tick}
              </text>
            </g>
          );
        })}

        {/* Axes border */}
        <line
          x1={layout.margin.left}
          x2={layout.width - layout.margin.right}
          y1={layout.margin.top + layout.plotH}
          y2={layout.margin.top + layout.plotH}
          className="stroke-slate-300 dark:stroke-slate-700"
        />
        <line
          x1={layout.margin.left}
          x2={layout.margin.left}
          y1={layout.margin.top}
          y2={layout.margin.top + layout.plotH}
          className="stroke-slate-300 dark:stroke-slate-700"
        />

        {/* Reference Normal Line */}
        <line
          x1={layout.lineStart.x}
          y1={Math.max(layout.margin.top, Math.min(layout.margin.top + layout.plotH, layout.lineStart.y))}
          x2={layout.lineEnd.x}
          y2={Math.max(layout.margin.top, Math.min(layout.margin.top + layout.plotH, layout.lineEnd.y))}
          className="stroke-rose-500 dark:stroke-rose-400"
          strokeWidth={1.75}
          strokeDasharray="5 4"
        />

        {/* Q-Q Sample Points */}
        {result.qqPoints.map((pt, idx) => {
          const cx = layout.xScale(pt.theoreticalZ);
          const cy = layout.yScale(pt.observed);
          const isHovered = hovered?.pt === pt;
          return (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={isHovered ? 5 : 2.8}
              className={
                isHovered
                  ? 'fill-indigo-600 stroke-white dark:stroke-slate-900'
                  : 'fill-indigo-500/75 dark:fill-indigo-400/75 hover:fill-indigo-600'
              }
              strokeWidth={isHovered ? 1.5 : 0}
              onMouseEnter={() => setHovered({ pt, x: cx, y: cy })}
              onMouseLeave={() => setHovered(null)}
            />
          );
        })}

        {/* Axis Titles */}
        <text
          x={layout.margin.left + layout.plotW / 2}
          y={layout.height - 6}
          textAnchor="middle"
          className="fill-slate-600 dark:fill-slate-300 text-[11px] font-medium"
        >
          Theoretical Normal Quantile (z-score)
        </text>
        <text
          x={14}
          y={layout.margin.top + layout.plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${layout.margin.top + layout.plotH / 2})`}
          className="fill-slate-600 dark:fill-slate-300 text-[11px] font-medium"
        >
          Observed Length (chars)
        </text>
      </svg>

      {hovered && (
        <div
          className="pointer-events-none absolute z-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 shadow-lg px-2.5 py-1.5 text-[11px] font-mono tabular-nums text-slate-800 dark:text-slate-100"
          style={{
            left: `${Math.min(72, Math.max(4, (hovered.x / layout.width) * 100))}%`,
            top: `${Math.max(4, (hovered.y / layout.height) * 100 - 18)}%`,
          }}
        >
          <div>z = {hovered.pt.theoreticalZ >= 0 ? '+' : ''}{hovered.pt.theoreticalZ.toFixed(2)}</div>
          <div>Observed: {hovered.pt.observed.toFixed(1)} ch</div>
          <div className="text-rose-500">Expected: {hovered.pt.expectedNormal.toFixed(1)} ch</div>
        </div>
      )}
    </div>
  );
};
