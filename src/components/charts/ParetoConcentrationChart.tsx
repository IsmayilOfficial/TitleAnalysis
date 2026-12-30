import React, { useState } from 'react';
import { OutcomeParetoResult, ParetoCurvePoint } from '../../lib/cohortAnalysis';
import { formatOutcomeCompact } from '../../lib/outcomeCorrelation';

interface ParetoConcentrationChartProps {
  result: OutcomeParetoResult;
}

export const ParetoConcentrationChart: React.FC<ParetoConcentrationChartProps> = ({
  result,
}) => {
  const [hoverPoint, setHoverPoint] = useState<ParetoCurvePoint | null>(null);

  const width = 620;
  const height = 270;
  const pad = { top: 20, right: 24, bottom: 44, left: 54 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const toX = (pctTitles: number) => pad.left + (pctTitles / 100) * plotW;
  const toY = (pctOutcome: number) => pad.top + plotH - (pctOutcome / 100) * plotH;

  const linePath = result.points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.pctTitles).toFixed(1)} ${toY(p.pctOutcome).toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${toX(100).toFixed(1)} ${toY(0).toFixed(1)} L ${toX(0).toFixed(1)} ${toY(0).toFixed(1)} Z`;

  const giniLabel =
    result.gini >= 0.65
      ? 'High concentration'
      : result.gini >= 0.4
        ? 'Moderate concentration'
        : 'Relatively even';

  return (
    <div className="surface-card rounded-xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Outcome Concentration (Pareto Curve &amp; Gini Index)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Shows how much of total {result.outcomeLabel} (
            {formatOutcomeCompact(result.totalOutcome)}) is concentrated in top-ranked titles (n ={' '}
            {result.count.toLocaleString()}).
          </p>
        </div>
        <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 self-start sm:self-auto">
          Gini = {result.gini.toFixed(3)} · {giniLabel}
        </span>
      </div>

      {/* Summary stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
          <div className="text-slate-500 dark:text-slate-400">Gini Index</div>
          <div className="font-mono tabular-nums text-lg font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
            {result.gini.toFixed(3)}
          </div>
          <div className="text-[11px] text-slate-500">0 = even, 1 = winner-take-all</div>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
          <div className="text-slate-500 dark:text-slate-400">Top 10% Share</div>
          <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
            {result.top10SharePct.toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-500">of total {result.outcomeLabel}</div>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
          <div className="text-slate-500 dark:text-slate-400">Top 20% Share</div>
          <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
            {result.top20SharePct.toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-500">Pareto 80/20 check</div>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
          <div className="text-slate-500 dark:text-slate-400">Top 50% Share</div>
          <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
            {result.top50SharePct.toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-500">top half of titles</div>
        </div>
      </div>

      {/* SVG Curve */}
      <div className="space-y-2">
        <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 min-h-[18px]">
          {hoverPoint ? (
            <>
              Top <span className="font-semibold text-indigo-600 dark:text-indigo-400">{hoverPoint.pctTitles.toFixed(1)}%</span>{' '}
              of titles ({hoverPoint.rank.toLocaleString()}) drive{' '}
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">{hoverPoint.pctOutcome.toFixed(1)}%</span>{' '}
              of total {result.outcomeLabel} ({formatOutcomeCompact(hoverPoint.cumulativeOutcome)}).
            </>
          ) : (
            <span className="font-sans text-slate-500 dark:text-slate-400">
              Hover over the Pareto curve to inspect cumulative share.
            </span>
          )}
        </div>

        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[300px]"
          role="img"
          aria-label="Pareto cumulative outcome concentration curve"
          onMouseLeave={() => setHoverPoint(null)}
        >
          <defs>
            <linearGradient id="paretoAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#6366f1" stopOpacity="0.03" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          {[0, 25, 50, 75, 100].map((tick) => (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={toY(tick)}
                y2={toY(tick)}
                stroke="currentColor"
                strokeOpacity="0.1"
                strokeDasharray={tick === 0 ? undefined : '3 3'}
                className="text-slate-500"
              />
              <text
                x={pad.left - 8}
                y={toY(tick) + 3.5}
                textAnchor="end"
                fontSize="10"
                className="fill-slate-500 dark:fill-slate-400 font-mono"
              >
                {tick}%
              </text>
              <text
                x={toX(tick)}
                y={height - pad.bottom + 15}
                textAnchor="middle"
                fontSize="10"
                className="fill-slate-500 dark:fill-slate-400 font-mono"
              >
                {tick}%
              </text>
            </g>
          ))}

          {/* Axis labels */}
          <text
            x={pad.left + plotW / 2}
            y={height - 8}
            textAnchor="middle"
            fontSize="10.5"
            className="fill-slate-600 dark:fill-slate-300"
          >
            Cumulative Share of Titles (Ranked Highest to Lowest)
          </text>
          <text
            x={14}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            fontSize="10.5"
            transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
            className="fill-slate-600 dark:fill-slate-300"
          >
            Cumulative % {result.outcomeLabel}
          </text>

          {/* Equality line */}
          <line
            x1={toX(0)}
            y1={toY(0)}
            x2={toX(100)}
            y2={toY(100)}
            stroke="#94a3b8"
            strokeWidth="1.5"
            strokeDasharray="5 4"
          />

          {/* Pareto Area & Curve */}
          <path d={areaPath} fill="url(#paretoAreaGrad)" />
          <path
            d={linePath}
            fill="none"
            stroke="#6366f1"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />

          {/* 20% marker */}
          <circle
            cx={toX(20)}
            cy={toY(result.top20SharePct)}
            r={4}
            fill="#10b981"
            stroke="#fff"
            strokeWidth="1.5"
          />

          {/* Hover marker */}
          {hoverPoint && (
            <g>
              <line
                x1={toX(hoverPoint.pctTitles)}
                y1={pad.top}
                x2={toX(hoverPoint.pctTitles)}
                y2={height - pad.bottom}
                stroke="#6366f1"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={toX(hoverPoint.pctTitles)}
                cy={toY(hoverPoint.pctOutcome)}
                r={4.5}
                fill="#6366f1"
                stroke="#fff"
                strokeWidth="1.5"
              />
            </g>
          )}

          {/* Invisible hover capture */}
          <rect
            x={pad.left}
            y={pad.top}
            width={plotW}
            height={plotH}
            fill="transparent"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              const targetPct = frac * 100;
              let nearest = result.points[0];
              let minDiff = Infinity;
              for (const pt of result.points) {
                const d = Math.abs(pt.pctTitles - targetPct);
                if (d < minDiff) {
                  minDiff = d;
                  nearest = pt;
                }
              }
              setHoverPoint(nearest);
            }}
          />
        </svg>
      </div>

      {/* Top 5 concentrated titles */}
      {result.topRecords.length > 0 && (
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Highest-Concentration Titles
          </div>
          <div className="space-y-1.5 text-xs">
            {result.topRecords.map((rec, idx) => {
              const share =
                result.totalOutcome > 0
                  ? ((rec.views ?? 0) / result.totalOutcome) * 100
                  : 0;
              return (
                <div
                  key={rec.id}
                  className="flex items-center justify-between gap-3 py-1.5 px-2.5 rounded-lg bg-slate-50/70 dark:bg-slate-900/50"
                >
                  <span className="truncate text-slate-800 dark:text-slate-200">
                    <span className="font-mono text-slate-400 mr-2">#{idx + 1}</span>
                    {rec.title}
                  </span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                    {formatOutcomeCompact(rec.views ?? 0)}{' '}
                    <span className="text-slate-400">({share.toFixed(1)}%)</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
