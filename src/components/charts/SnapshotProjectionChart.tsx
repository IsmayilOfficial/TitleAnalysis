import React, { useMemo, useState } from 'react';
import { Camera, TrendingUp } from 'lucide-react';
import { MetricSnapshotEntry } from '../../types/analysis';
import {
  SnapshotHistoricalPoint,
  SnapshotProjectionPoint,
  computeSnapshot30DayProjection,
} from '../../lib/snapshotProjection';
import { formatOutcomeCompact } from '../../lib/outcomeCorrelation';

interface SnapshotProjectionChartProps {
  snapshots: MetricSnapshotEntry[];
  activeDatasetId: string;
  activeDatasetName: string;
  canCaptureCurrent?: boolean;
  onCaptureCurrent?: () => void;
}

type HoveredItem =
  | {
      kind: 'historical';
      point: SnapshotHistoricalPoint;
    }
  | {
      kind: 'projected';
      lengthPt?: SnapshotProjectionPoint;
      outcomePt?: SnapshotProjectionPoint;
    };

export const SnapshotProjectionChart: React.FC<SnapshotProjectionChartProps> = ({
  snapshots,
  activeDatasetId,
  activeDatasetName,
  canCaptureCurrent = false,
  onCaptureCurrent,
}) => {
  const [scope, setScope] = useState<'active' | 'all'>(() => {
    const activeCount = snapshots.filter((s) => s.datasetId === activeDatasetId).length;
    return activeCount >= 2 || snapshots.length < 2 ? 'active' : 'all';
  });
  const [viewMode, setViewMode] = useState<'both' | 'length' | 'outcome'>('both');
  const [lengthStat, setLengthStat] = useState<'mean' | 'median'>('mean');
  const [hovered, setHovered] = useState<HoveredItem | null>(null);

  const effectiveScope = useMemo(() => {
    const activeCount = snapshots.filter((s) => s.datasetId === activeDatasetId).length;
    if (scope === 'active' && activeCount < 2 && snapshots.length >= 2) {
      return 'all';
    }
    return scope;
  }, [scope, snapshots, activeDatasetId]);

  const projection = useMemo(
    () =>
      computeSnapshot30DayProjection(snapshots, {
        datasetId: effectiveScope === 'active' ? activeDatasetId : 'all',
        lengthMetric: lengthStat,
        outcomeMetric: 'median',
        horizonDays: 30,
      }),
    [snapshots, effectiveScope, activeDatasetId, lengthStat],
  );

  const hasOutcome = Boolean(projection.outcomeSeries);
  const activeViewMode =
    viewMode === 'outcome' && !hasOutcome
      ? 'length'
      : viewMode === 'both' && !hasOutcome
        ? 'length'
        : viewMode;

  const width = 820;
  const height = 290;
  const margin = {
    top: 22,
    right: activeViewMode === 'both' ? 68 : 26,
    bottom: 48,
    left: 56,
  };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const primarySeries =
    activeViewMode === 'outcome' ? projection.outcomeSeries : projection.lengthSeries;
  const lengthSeries = projection.lengthSeries;
  const outcomeSeries = projection.outcomeSeries;

  const renderChart = () => {
    if (!projection.hasEnoughForProjection || !primarySeries) return null;

    const maxDay = Math.max(
      1,
      ...primarySeries.historical.map((p) => p.dayFromStart),
      ...primarySeries.projection.map((p) => p.dayFromStart),
    );
    const minDay = Math.min(0, ...primarySeries.historical.map((p) => p.dayFromStart));
    const spanX = Math.max(1, maxDay - minDay);
    const toX = (day: number) => margin.left + ((day - minDay) / spanX) * plotW;

    const leftSeries =
      activeViewMode === 'outcome' && outcomeSeries ? outcomeSeries : lengthSeries!;
    const leftRange = Math.max(1e-6, leftSeries.maxY - leftSeries.minY);
    const toLeftY = (val: number) =>
      margin.top + plotH - ((val - leftSeries.minY) / leftRange) * plotH;

    const rightRange = outcomeSeries
      ? Math.max(1e-6, outcomeSeries.maxY - outcomeSeries.minY)
      : 1;
    const toRightY = (val: number) =>
      outcomeSeries
        ? margin.top + plotH - ((val - outcomeSeries.minY) / rightRange) * plotH
        : margin.top + plotH / 2;

    const splitDay = primarySeries.historical[primarySeries.historical.length - 1].dayFromStart;
    const splitX = toX(splitDay);

    // Paths for left (length, or outcome when outcome-only)
    const leftHistPath = leftSeries.historical
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.dayFromStart).toFixed(2)} ${toLeftY(p.value).toFixed(2)}`)
      .join(' ');
    const leftProjPath = leftSeries.projection
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.dayFromStart).toFixed(2)} ${toLeftY(p.predicted).toFixed(2)}`)
      .join(' ');

    const leftCiPts = leftSeries.projection.filter(
      (p) => p.ciLow !== null && p.ciHigh !== null,
    );
    const leftCiPath =
      leftCiPts.length >= 2 && activeViewMode !== 'both'
        ? `${leftCiPts
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.dayFromStart).toFixed(2)} ${toLeftY(p.ciHigh as number).toFixed(2)}`)
            .join(' ')} ${[...leftCiPts]
            .reverse()
            .map((p) => `L ${toX(p.dayFromStart).toFixed(2)} ${toLeftY(p.ciLow as number).toFixed(2)}`)
            .join(' ')} Z`
        : null;

    // Outcome overlay paths when in 'both' mode
    const outHistPath =
      activeViewMode === 'both' && outcomeSeries
        ? outcomeSeries.historical
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.dayFromStart).toFixed(2)} ${toRightY(p.value).toFixed(2)}`)
            .join(' ')
        : null;
    const outProjPath =
      activeViewMode === 'both' && outcomeSeries
        ? outcomeSeries.projection
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.dayFromStart).toFixed(2)} ${toRightY(p.predicted).toFixed(2)}`)
            .join(' ')
        : null;

    const tickFractions = [0, 0.25, 0.5, 0.75, 1];
    const xTickLabels: Array<{ x: number; label: string }> = [
      {
        x: toX(leftSeries.historical[0].dayFromStart),
        label: leftSeries.historical[0].dateLabel,
      },
      {
        x: splitX,
        label: `${leftSeries.historical[leftSeries.historical.length - 1].dateLabel} (Latest)`,
      },
      {
        x: toX(leftSeries.projection[leftSeries.projection.length - 1].dayFromStart),
        label: `+30d (${leftSeries.projection[leftSeries.projection.length - 1].dateLabel})`,
      },
    ];

    return (
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[520px] select-none"
          role="img"
          aria-label="30-day projection chart of title length and outcome performance from historical snapshots"
          onMouseLeave={() => setHovered(null)}
        >
          {/* Forecast horizon subtle shading */}
          <rect
            x={splitX}
            y={margin.top}
            width={Math.max(0, width - margin.right - splitX)}
            height={plotH}
            fill="currentColor"
            fillOpacity="0.035"
            className="text-indigo-500"
          />

          {/* Horizontal gridlines + Y labels */}
          {tickFractions.map((frac, idx) => {
            const leftVal = leftSeries.minY + frac * leftRange;
            const y = toLeftY(leftVal);
            const rightVal = outcomeSeries
              ? outcomeSeries.minY + frac * rightRange
              : 0;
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
                  className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {activeViewMode === 'outcome'
                    ? formatOutcomeCompact(leftVal)
                    : `${leftVal.toFixed(1)}`}
                </text>
                {activeViewMode === 'both' && outcomeSeries && (
                  <text
                    x={width - margin.right + 8}
                    y={y + 4}
                    textAnchor="start"
                    className="fill-emerald-600 dark:fill-emerald-400 text-[10px] font-mono tabular-nums"
                  >
                    {formatOutcomeCompact(rightVal)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Observed -> Projection boundary line */}
          <line
            x1={splitX}
            y1={margin.top}
            x2={splitX}
            y2={margin.top + plotH}
            stroke="#94a3b8"
            strokeWidth="1.2"
            strokeDasharray="4 4"
          />
          <text
            x={Math.min(width - margin.right - 76, splitX + 6)}
            y={margin.top + 11}
            className="fill-indigo-600 dark:fill-indigo-400 text-[10px] font-medium"
          >
            30-Day Projection
          </text>

          {/* 95% CI band for focused single series */}
          {leftCiPath && (
            <path
              d={leftCiPath}
              fill={
                activeViewMode === 'outcome'
                  ? 'rgba(16, 185, 129, 0.14)'
                  : 'rgba(99, 102, 241, 0.14)'
              }
            />
          )}

          {/* Primary left series (observed solid, projected dashed) */}
          <path
            d={leftHistPath}
            fill="none"
            stroke={activeViewMode === 'outcome' ? '#10b981' : '#6366f1'}
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <path
            d={leftProjPath}
            fill="none"
            stroke={activeViewMode === 'outcome' ? '#10b981' : '#6366f1'}
            strokeWidth="2.2"
            strokeDasharray="6 4"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* Secondary outcome overlay when in 'both' mode */}
          {outHistPath && outProjPath && (
            <>
              <path
                d={outHistPath}
                fill="none"
                stroke="#10b981"
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <path
                d={outProjPath}
                fill="none"
                stroke="#10b981"
                strokeWidth="2"
                strokeDasharray="5 4"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </>
          )}

          {/* Historical markers */}
          {leftSeries.historical.map((pt) => {
            const cx = toX(pt.dayFromStart);
            const cy = toLeftY(pt.value);
            const isActive =
              hovered?.kind === 'historical' && hovered.point.id === pt.id;
            return (
              <g key={pt.id}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={isActive ? 5.5 : 3.8}
                  fill={activeViewMode === 'outcome' ? '#10b981' : '#6366f1'}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                  className="cursor-pointer"
                  onMouseEnter={() => setHovered({ kind: 'historical', point: pt })}
                />
                {activeViewMode === 'both' &&
                  outcomeSeries &&
                  pt.outcomeValue !== null && (
                    <circle
                      cx={cx}
                      cy={toRightY(pt.outcomeValue)}
                      r={isActive ? 5 : 3.5}
                      fill="#10b981"
                      stroke="#ffffff"
                      strokeWidth="1.5"
                      className="cursor-pointer"
                      onMouseEnter={() => setHovered({ kind: 'historical', point: pt })}
                    />
                  )}
              </g>
            );
          })}

          {/* Projected markers (+5..+30d) */}
          {leftSeries.projection.slice(1).map((pt, idx) => {
            const cx = toX(pt.dayFromStart);
            const cy = toLeftY(pt.predicted);
            const outPt = outcomeSeries?.projection[idx + 1];
            const isActive =
              hovered?.kind === 'projected' &&
              (hovered.lengthPt?.dayOffset === pt.dayOffset ||
                hovered.outcomePt?.dayOffset === pt.dayOffset);
            return (
              <g key={`proj-${pt.dayOffset}`}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={isActive ? 5.2 : 3.5}
                  fill="#ffffff"
                  stroke={activeViewMode === 'outcome' ? '#10b981' : '#6366f1'}
                  strokeWidth="2"
                  className="cursor-pointer"
                  onMouseEnter={() =>
                    setHovered({
                      kind: 'projected',
                      lengthPt:
                        activeViewMode === 'outcome'
                          ? lengthSeries?.projection[idx + 1]
                          : pt,
                      outcomePt: outPt,
                    })
                  }
                />
                {activeViewMode === 'both' && outPt && (
                  <circle
                    cx={cx}
                    cy={toRightY(outPt.predicted)}
                    r={isActive ? 5 : 3.3}
                    fill="#ffffff"
                    stroke="#10b981"
                    strokeWidth="2"
                    className="cursor-pointer"
                    onMouseEnter={() =>
                      setHovered({
                        kind: 'projected',
                        lengthPt: pt,
                        outcomePt: outPt,
                      })
                    }
                  />
                )}
              </g>
            );
          })}

          {/* X-axis ticks */}
          {xTickLabels.map((t, i) => (
            <text
              key={i}
              x={t.x}
              y={height - padBottomLabelOffset()}
              textAnchor={i === 0 ? 'start' : i === xTickLabels.length - 1 ? 'end' : 'middle'}
              className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
            >
              {t.label}
            </text>
          ))}
        </svg>
      </div>
    );
  };

  function padBottomLabelOffset() {
    return 18;
  }

  return (
    <section className="surface-card rounded-xl p-6 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-start gap-2.5">
          <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              30-Day Performance & Length Projection
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Linear trend projection across historical dataset snapshots (observational extrapolation,
              not causal prediction).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Dataset Scope Segmented Toggle */}
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setScope('active')}
              className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveScope === 'active'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Active Dataset
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveScope === 'all'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All Snapshots
            </button>
          </div>

          {/* Series Mode Segmented Toggle */}
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900">
            {hasOutcome && (
              <button
                type="button"
                onClick={() => setViewMode('both')}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  activeViewMode === 'both'
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Length + {projection.outcomeLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => setViewMode('length')}
              className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                activeViewMode === 'length'
                  ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Length (95% CI)
            </button>
            {hasOutcome && (
              <button
                type="button"
                onClick={() => setViewMode('outcome')}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  activeViewMode === 'outcome'
                    ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {projection.outcomeLabel} (95% CI)
              </button>
            )}
          </div>

          {/* Mean vs Median selector for title length */}
          {activeViewMode !== 'outcome' && (
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setLengthStat('mean')}
                className={`px-2 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  lengthStat === 'mean'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Mean
              </button>
              <button
                type="button"
                onClick={() => setLengthStat('median')}
                className={`px-2 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  lengthStat === 'median'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Median
              </button>
            </div>
          )}

          {canCaptureCurrent && onCaptureCurrent && (
            <button
              type="button"
              onClick={onCaptureCurrent}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              Snapshot Now
            </button>
          )}
        </div>
      </div>

      {!projection.hasEnoughForProjection ? (
        <div className="py-6 px-4 text-center space-y-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-xl mx-auto">
            {projection.summaryText}
          </p>
          {canCaptureCurrent && onCaptureCurrent && (
            <button
              type="button"
              onClick={onCaptureCurrent}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              Capture Snapshot for {activeDatasetName}
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Legend + Active Hover Readout */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300">
              {activeViewMode !== 'outcome' && lengthSeries && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-indigo-500 inline-block" />
                  <span>{lengthSeries.metricLabel} (chars)</span>
                </span>
              )}
              {activeViewMode !== 'length' && outcomeSeries && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-emerald-500 inline-block" />
                  <span>{outcomeSeries.metricLabel}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <span className="w-3 border-t-2 border-dashed border-slate-400 inline-block" />
                <span>30-day projection</span>
              </span>
            </div>

            <div className="font-mono tabular-nums text-slate-700 dark:text-slate-300 min-h-[18px]">
              {hovered?.kind === 'historical' ? (
                <span>
                  {hovered.point.dateLabel} · {hovered.point.label} (n=
                  {hovered.point.count.toLocaleString()}) ·{' '}
                  {hovered.point.value.toFixed(1)}
                  {activeViewMode === 'outcome' ? ` ${projection.outcomeLabel}` : ' chars'}
                  {activeViewMode === 'both' && hovered.point.outcomeValue !== null
                    ? ` · ${formatOutcomeCompact(hovered.point.outcomeValue)} ${projection.outcomeLabel}`
                    : ''}
                </span>
              ) : hovered?.kind === 'projected' ? (
                <span>
                  +{(hovered.lengthPt ?? hovered.outcomePt)?.dayOffset ?? 30}d (
                  {(hovered.lengthPt ?? hovered.outcomePt)?.dateLabel})
                  {hovered.lengthPt
                    ? ` · Projected Len: ${hovered.lengthPt.predicted.toFixed(1)} ch${
                        hovered.lengthPt.ciLow !== null && hovered.lengthPt.ciHigh !== null
                          ? ` [95% CI ${hovered.lengthPt.ciLow.toFixed(1)}–${hovered.lengthPt.ciHigh.toFixed(1)}]`
                          : ''
                      }`
                    : ''}
                  {hovered.outcomePt
                    ? ` · Projected ${projection.outcomeLabel}: ${formatOutcomeCompact(hovered.outcomePt.predicted)}${
                        hovered.outcomePt.ciLow !== null && hovered.outcomePt.ciHigh !== null
                          ? ` [${formatOutcomeCompact(hovered.outcomePt.ciLow)}–${formatOutcomeCompact(hovered.outcomePt.ciHigh)}]`
                          : ''
                      }`
                    : ''}
                </span>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">
                  Hover points to inspect historical snapshots or +30-day projections
                </span>
              )}
            </div>
          </div>

          {renderChart()}

          {/* Compact Tabular Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs">
            <div>
              <div className="text-slate-500 dark:text-slate-400">Snapshot History</div>
              <div className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {projection.totalSnapshotsConsidered} snapshots · {projection.spanDays.toFixed(1)} days span
              </div>
            </div>

            {lengthSeries && (
              <div>
                <div className="text-slate-500 dark:text-slate-400">
                  Day +30 {lengthSeries.metricLabel}
                </div>
                <div className="mt-0.5 font-mono tabular-nums font-semibold text-indigo-600 dark:text-indigo-400">
                  {lengthSeries.projectedDay30Value.toFixed(1)} chars (
                  {lengthSeries.projectedDelta30 >= 0 ? '+' : ''}
                  {lengthSeries.projectedDelta30.toFixed(1)} vs latest)
                </div>
              </div>
            )}

            {outcomeSeries ? (
              <div>
                <div className="text-slate-500 dark:text-slate-400">
                  Day +30 {outcomeSeries.metricLabel}
                </div>
                <div className="mt-0.5 font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatOutcomeCompact(outcomeSeries.projectedDay30Value)} (
                  {outcomeSeries.projectedDelta30 >= 0 ? '+' : ''}
                  {formatOutcomeCompact(outcomeSeries.projectedDelta30)} vs latest)
                </div>
              </div>
            ) : lengthSeries?.rSquared !== null && lengthSeries ? (
              <div>
                <div className="text-slate-500 dark:text-slate-400">Linear Fit (R²)</div>
                <div className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {(lengthSeries.rSquared * 100).toFixed(1)}% explained variance
                </div>
              </div>
            ) : null}
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {projection.summaryText}
          </p>
        </>
      )}
    </section>
  );
};
