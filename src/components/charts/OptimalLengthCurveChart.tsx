import React, { useState } from 'react';
import { LengthSweetSpotPoint, OptimalLengthCurveResult } from '../../lib/contentIntelligence';
import { formatOutcomeCompact } from '../../lib/outcomeCorrelation';

interface OptimalLengthCurveChartProps {
  result: OptimalLengthCurveResult;
}

export const OptimalLengthCurveChart: React.FC<OptimalLengthCurveChartProps> = ({
  result,
}) => {
  const [hovered, setHovered] = useState<LengthSweetSpotPoint | null>(null);

  const width = 620;
  const height = 270;
  const pad = { top: 20, right: 24, bottom: 44, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const minX = Math.min(...result.points.map((p) => p.centerLen));
  const maxX = Math.max(...result.points.map((p) => p.centerLen));
  const spanX = Math.max(1, maxX - minX);

  const maxY = Math.max(
    1,
    result.overallMedianOutcome * 1.2,
    ...result.points.map((p) => p.ci95High),
  );

  const toX = (len: number) => pad.left + ((len - minX) / spanX) * plotW;
  const toY = (val: number) => pad.top + plotH - (val / maxY) * plotH;

  const medianPath = result.points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.centerLen).toFixed(1)} ${toY(p.medianOutcome).toFixed(1)}`)
    .join(' ');

  const upper = result.points.map(
    (p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.centerLen).toFixed(1)} ${toY(p.ci95High).toFixed(1)}`,
  );
  const lower = [...result.points]
    .reverse()
    .map((p) => `L ${toX(p.centerLen).toFixed(1)} ${toY(Math.max(0, p.ci95Low)).toFixed(1)}`);
  const ciBandPath = `${upper.join(' ')} ${lower.join(' ')} Z`;

  const active = hovered ?? result.peakPoint;

  return (
    <div className="surface-card rounded-xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Optimal Length Sweet-Spot Curve (95% Bootstrap CI)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Sliding {result.windowWidth}-character window tracking median {result.outcomeLabel} across
            title lengths (n = {result.totalWithOutcome.toLocaleString()}). Observational only.
          </p>
        </div>
        <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 self-start sm:self-auto">
          Peak band: {result.peakPoint.windowMin}–{result.peakPoint.windowMax} ch
        </span>
      </div>

      <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 min-h-[20px]">
        Window <span className="font-semibold text-slate-900 dark:text-slate-100">{active.windowMin}–{active.windowMax} chars</span> (n={active.count}):
        median <span className="font-semibold text-indigo-600 dark:text-indigo-400">{formatOutcomeCompact(active.medianOutcome)}</span>{' '}
        · 95% CI [{formatOutcomeCompact(active.ci95Low)}, {formatOutcomeCompact(active.ci95High)}]
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto max-h-[290px]"
        role="img"
        aria-label="Optimal title length sweet-spot curve with 95% bootstrap confidence band"
        onMouseLeave={() => setHovered(null)}
      >
        {/* Horizontal grid */}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const val = maxY * f;
          return (
            <g key={f}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={toY(val)}
                y2={toY(val)}
                stroke="currentColor"
                strokeOpacity="0.1"
                strokeDasharray={f === 0 ? undefined : '3 3'}
                className="text-slate-500"
              />
              <text
                x={pad.left - 8}
                y={toY(val) + 3.5}
                textAnchor="end"
                fontSize="10"
                className="fill-slate-500 dark:fill-slate-400 font-mono"
              >
                {formatOutcomeCompact(val)}
              </text>
            </g>
          );
        })}

        {/* Overall median dashed reference */}
        <line
          x1={pad.left}
          x2={width - pad.right}
          y1={toY(result.overallMedianOutcome)}
          y2={toY(result.overallMedianOutcome)}
          stroke="#94a3b8"
          strokeWidth="1.5"
          strokeDasharray="5 4"
        />

        {/* Shaded 95% bootstrap CI band */}
        <path d={ciBandPath} fill="rgba(99, 102, 241, 0.16)" />

        {/* Median line */}
        <path
          d={medianPath}
          fill="none"
          stroke="#6366f1"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* Data points */}
        {result.points.map((pt) => {
          const isPeak = pt.centerLen === result.peakPoint.centerLen;
          const isActive = active.centerLen === pt.centerLen;
          return (
            <circle
              key={pt.centerLen}
              cx={toX(pt.centerLen)}
              cy={toY(pt.medianOutcome)}
              r={isActive ? 5.5 : isPeak ? 4.5 : 3}
              fill={isPeak ? '#10b981' : '#6366f1'}
              stroke="#fff"
              strokeWidth="1.5"
              className="cursor-pointer"
              onMouseEnter={() => setHovered(pt)}
            />
          );
        })}

        {/* X ticks */}
        {result.points
          .filter((_, idx) => idx % Math.max(1, Math.floor(result.points.length / 6)) === 0 || idx === result.points.length - 1)
          .map((pt) => (
            <text
              key={pt.centerLen}
              x={toX(pt.centerLen)}
              y={height - pad.bottom + 15}
              textAnchor="middle"
              fontSize="10"
              className="fill-slate-500 dark:fill-slate-400 font-mono"
            >
              {pt.centerLen} ch
            </text>
          ))}

        <text
          x={pad.left + plotW / 2}
          y={height - 8}
          textAnchor="middle"
          fontSize="10.5"
          className="fill-slate-600 dark:fill-slate-300"
        >
          Title Length Window Center (Characters)
        </text>
      </svg>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Shaded band shows the 95% bootstrap confidence interval for each length window&apos;s median.
        Dashed line marks the overall dataset median ({formatOutcomeCompact(result.overallMedianOutcome)}).
      </p>
    </div>
  );
};
