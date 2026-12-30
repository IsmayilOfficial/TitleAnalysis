import React, { useMemo, useState } from 'react';
import { Activity } from 'lucide-react';
import type { AbTimelinePoint } from '../../lib/abSignificance';

interface AbTrajectoryChartProps {
  timeline: AbTimelinePoint[];
}

type ChartMetricMode = 'ctr' | 'watch' | 'lift';

export const AbTrajectoryChart: React.FC<AbTrajectoryChartProps> = ({ timeline }) => {
  const hasCtr = useMemo(
    () => timeline.some((p) => p.ctrA !== undefined || p.ctrB !== undefined),
    [timeline],
  );
  const hasWatch = useMemo(
    () => timeline.some((p) => p.watchShareA !== undefined || p.watchShareB !== undefined),
    [timeline],
  );
  const hasLift = useMemo(
    () => timeline.some((p) => p.absLiftPp !== null || p.watchDiffPp !== null),
    [timeline],
  );

  const [modeOverride, setModeOverride] = useState<ChartMetricMode | null>(null);
  const activeMode: ChartMetricMode = useMemo(() => {
    if (modeOverride === 'ctr' && hasCtr) return 'ctr';
    if (modeOverride === 'watch' && hasWatch) return 'watch';
    if (modeOverride === 'lift' && hasLift) return 'lift';
    if (hasCtr) return 'ctr';
    if (hasWatch) return 'watch';
    return 'lift';
  }, [modeOverride, hasCtr, hasWatch, hasLift]);

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const activeIndex =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < timeline.length
      ? hoveredIdx
      : Math.max(0, timeline.length - 1);
  const activePoint = timeline[activeIndex] ?? null;

  const svgWidth = 640;
  const svgHeight = 210;
  const padLeft = 46;
  const padRight = 22;
  const padTop = 18;
  const padBottom = 38;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const { yMin, yMax, ticks, zeroY } = useMemo(() => {
    const vals: number[] = [];
    for (const p of timeline) {
      if (activeMode === 'ctr') {
        if (p.ctrA !== undefined) vals.push(p.ctrA);
        if (p.ctrB !== undefined) vals.push(p.ctrB);
      } else if (activeMode === 'watch') {
        if (p.watchShareA !== undefined) vals.push(p.watchShareA);
        if (p.watchShareB !== undefined) vals.push(p.watchShareB);
      } else {
        const lift = p.absLiftPp ?? p.watchDiffPp;
        if (lift !== null) vals.push(lift);
      }
    }

    if (vals.length === 0) {
      return { yMin: 0, yMax: 10, ticks: [0, 5, 10], zeroY: padTop + plotH };
    }

    let minVal = Math.min(...vals);
    let maxVal = Math.max(...vals);

    if (activeMode === 'lift') {
      const absMax = Math.max(0.5, Math.abs(minVal), Math.abs(maxVal));
      const bound = Math.ceil(absMax * 1.25 * 10) / 10;
      minVal = -bound;
      maxVal = bound;
    } else {
      const span = Math.max(1, maxVal - minVal);
      minVal = Math.max(0, Math.floor((minVal - span * 0.25) * 10) / 10);
      maxVal = Math.min(100, Math.ceil((maxVal + span * 0.25) * 10) / 10);
      if (maxVal - minVal < 1) {
        maxVal = Math.min(100, minVal + 2);
      }
    }

    const tickList = [minVal, (minVal + maxVal) / 2, maxVal];
    const zY =
      minVal <= 0 && maxVal >= 0
        ? padTop + ((maxVal - 0) / (maxVal - minVal)) * plotH
        : padTop + plotH;

    return { yMin: minVal, yMax: maxVal, ticks: tickList, zeroY: zY };
  }, [timeline, activeMode, plotH]);

  const xAt = (idx: number) => {
    if (timeline.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (timeline.length - 1)) * plotW;
  };

  const yAt = (val: number) => {
    if (yMax === yMin) return padTop + plotH / 2;
    return padTop + ((yMax - val) / (yMax - yMin)) * plotH;
  };

  const buildPath = (coords: Array<{ x: number; y: number } | null>) => {
    let d = '';
    let penDown = false;
    for (const pt of coords) {
      if (!pt) {
        penDown = false;
        continue;
      }
      d += penDown ? ` L ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}` : ` M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
      penDown = true;
    }
    return d.trim();
  };

  const seriesA = timeline.map((p, idx) => {
    const val = activeMode === 'ctr' ? p.ctrA : activeMode === 'watch' ? p.watchShareA : undefined;
    return val !== undefined ? { x: xAt(idx), y: yAt(val), val } : null;
  });

  const seriesB = timeline.map((p, idx) => {
    const val = activeMode === 'ctr' ? p.ctrB : activeMode === 'watch' ? p.watchShareB : undefined;
    return val !== undefined ? { x: xAt(idx), y: yAt(val), val } : null;
  });

  const liftSeries = timeline.map((p, idx) => {
    const val = p.absLiftPp ?? p.watchDiffPp;
    return val !== null ? { x: xAt(idx), y: yAt(val), val, sig: p.significant05, leader: p.leader } : null;
  });

  if (timeline.length === 0 || (!hasCtr && !hasWatch && !hasLift)) {
    return (
      <div className="p-4 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-center text-[11px] text-slate-500 dark:text-slate-400">
        Log at least one CTR or Watch Time Share check-in to plot A vs B performance over time.
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950/60 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
          <Activity className="w-3.5 h-3.5 text-indigo-500" />
          <span>Performance Trajectory Over Time</span>
          <span className="font-mono font-normal text-slate-400">
            ({timeline.length} check-in{timeline.length === 1 ? '' : 's'})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {hasCtr && (
            <button
              type="button"
              onClick={() => setModeOverride('ctr')}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                activeMode === 'ctr'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              CTR (%)
            </button>
          )}
          {hasWatch && (
            <button
              type="button"
              onClick={() => setModeOverride('watch')}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                activeMode === 'watch'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Watch Share (%)
            </button>
          )}
          {hasLift && (
            <button
              type="button"
              onClick={() => setModeOverride('lift')}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                activeMode === 'lift'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Lift (B − A pp)
            </button>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        {activeMode === 'lift' ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
              Positive (&gt; 0 pp = Variant B leads)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block" />
              Negative (&lt; 0 pp = Variant A leads)
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-0.5 bg-indigo-500 inline-block" />
              Variant A
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-0.5 bg-emerald-500 inline-block" />
              Variant B
            </span>
          </div>
        )}
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full border-2 border-amber-500 inline-block" />
          p &lt; 0.05 significant
        </span>
      </div>

      {/* SVG Plot */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-auto min-w-[420px] select-none"
          role="img"
          aria-label="A/B experiment trajectory chart"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {/* Horizontal gridlines */}
          {ticks.map((tick, idx) => {
            const y = yAt(tick);
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  x2={svgWidth - padRight}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {activeMode === 'lift' && tick > 0 ? `+${tick.toFixed(1)}` : tick.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* Zero baseline in Lift mode */}
          {activeMode === 'lift' && (
            <line
              x1={padLeft}
              x2={svgWidth - padRight}
              y1={zeroY}
              y2={zeroY}
              stroke="currentColor"
              className="text-slate-400 dark:text-slate-600"
              strokeWidth={1.2}
            />
          )}

          {/* Active vertical guide */}
          {activePoint && (
            <line
              x1={xAt(activeIndex)}
              x2={xAt(activeIndex)}
              y1={padTop}
              y2={padTop + plotH}
              stroke="currentColor"
              className="text-slate-300 dark:text-slate-700"
              strokeDasharray="2 2"
              strokeWidth={1}
            />
          )}

          {/* Variant Lines & Points */}
          {activeMode !== 'lift' ? (
            <>
              <path
                d={buildPath(seriesA)}
                fill="none"
                stroke="#6366f1"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={buildPath(seriesB)}
                fill="none"
                stroke="#10b981"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {seriesA.map(
                (pt, idx) =>
                  pt && (
                    <g key={`a-${idx}`}>
                      {timeline[idx].significant05 && (
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={6.5}
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth={1.5}
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={idx === activeIndex ? 4.5 : 3.5}
                        fill="#6366f1"
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                    </g>
                  ),
              )}

              {seriesB.map(
                (pt, idx) =>
                  pt && (
                    <g key={`b-${idx}`}>
                      {timeline[idx].significant05 && (
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={6.5}
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth={1.5}
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={idx === activeIndex ? 4.5 : 3.5}
                        fill="#10b981"
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                    </g>
                  ),
              )}
            </>
          ) : (
            <>
              <path
                d={buildPath(liftSeries)}
                fill="none"
                stroke="#64748b"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {liftSeries.map(
                (pt, idx) =>
                  pt && (
                    <g key={`lift-${idx}`}>
                      <line
                        x1={pt.x}
                        x2={pt.x}
                        y1={zeroY}
                        y2={pt.y}
                        stroke={pt.val >= 0 ? '#10b981' : '#6366f1'}
                        strokeWidth={3}
                        strokeOpacity={0.35}
                      />
                      {pt.sig && (
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={7}
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth={1.5}
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={idx === activeIndex ? 5 : 3.8}
                        fill={pt.val > 0 ? '#10b981' : pt.val < 0 ? '#6366f1' : '#64748b'}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                    </g>
                  ),
              )}
            </>
          )}

          {/* X-axis Labels */}
          {timeline.map((p, idx) => {
            const showLabel =
              timeline.length <= 7 ||
              idx === 0 ||
              idx === timeline.length - 1 ||
              idx % Math.ceil(timeline.length / 6) === 0;
            if (!showLabel) return null;
            const x = xAt(idx);
            return (
              <g key={`xlabel-${p.id}`}>
                <text
                  x={x}
                  y={svgHeight - 19}
                  textAnchor="middle"
                  className={`text-[10px] font-medium ${
                    idx === activeIndex
                      ? 'fill-indigo-600 dark:fill-indigo-400'
                      : 'fill-slate-600 dark:fill-slate-300'
                  }`}
                >
                  {p.label.length > 10 ? `${p.label.slice(0, 9)}…` : p.label}
                </text>
                <text
                  x={x}
                  y={svgHeight - 6}
                  textAnchor="middle"
                  className="fill-slate-400 dark:fill-slate-500 text-[9px] font-mono tabular-nums"
                >
                  {p.recordedAt.slice(5)}
                </text>
              </g>
            );
          })}

          {/* Hover hit columns */}
          {timeline.map((p, idx) => {
            const sliceW = timeline.length <= 1 ? plotW : plotW / Math.max(1, timeline.length - 1);
            const x = xAt(idx) - sliceW / 2;
            return (
              <rect
                key={`hit-${p.id}`}
                x={Math.max(padLeft, x)}
                y={padTop}
                width={Math.max(20, sliceW)}
                height={plotH}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoveredIdx(idx)}
                onClick={() => setHoveredIdx(idx)}
              />
            );
          })}
        </svg>
      </div>

      {/* Active Checkpoint Inspector */}
      {activePoint && (
        <div className="px-3 py-2 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
          <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-200">
            <span className="font-sans font-semibold">{activePoint.label}</span>
            <span className="text-slate-400">({activePoint.recordedAt})</span>
            {activePoint.ctrA !== undefined && activePoint.ctrB !== undefined && (
              <span>
                CTR: <strong className="text-indigo-600 dark:text-indigo-400">{activePoint.ctrA.toFixed(2)}%</strong> vs{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">{activePoint.ctrB.toFixed(2)}%</strong>
              </span>
            )}
            {activePoint.watchShareA !== undefined && activePoint.watchShareB !== undefined && (
              <span>
                · Watch: <strong className="text-indigo-600 dark:text-indigo-400">{activePoint.watchShareA.toFixed(1)}%</strong> vs{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">{activePoint.watchShareB.toFixed(1)}%</strong>
              </span>
            )}
            {activePoint.viewsA !== undefined && activePoint.viewsB !== undefined && (
              <span className="text-slate-500">
                · Impr/Views: {activePoint.viewsA.toLocaleString()} / {activePoint.viewsB.toLocaleString()}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {activePoint.absLiftPp !== null && (
              <span
                className={
                  activePoint.absLiftPp >= 0
                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                    : 'text-indigo-600 dark:text-indigo-400 font-semibold'
                }
              >
                Lift: {activePoint.absLiftPp >= 0 ? '+' : ''}
                {activePoint.absLiftPp.toFixed(2)} pp
              </span>
            )}
            {activePoint.pValue !== null && (
              <span
                className={`px-1.5 py-0.5 rounded ${
                  activePoint.significant05
                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                p={activePoint.pValue < 0.0001 ? '<0.0001' : activePoint.pValue.toFixed(4)}
                {activePoint.significant05 ? ' (Sig)' : ''}
              </span>
            )}
          </div>
          {activePoint.note && (
            <p className="w-full font-sans text-[11px] text-slate-500 dark:text-slate-400">
              Note: {activePoint.note}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
