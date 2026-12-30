import React, { useId, useMemo, useState } from 'react';
import {
  HistogramBin,
  KdePoint,
  PercentileEntry,
} from '../../types/analysis';
import { computeGaussianKde, computeHistogram } from '../../lib/titleAnalysis';

interface HistogramChartProps {
  lengths: number[];
  mean: number;
  median: number;
  binCount: number;
  onBinCountChange?: (bins: number) => void;
  showKde: boolean;
  onToggleKde?: () => void;
  showMarkers: boolean;
  onToggleMarkers?: () => void;
  showPercentileLines?: boolean;
  onTogglePercentileLines?: () => void;
  percentiles?: PercentileEntry[];
  probeLength?: number | null;
  title?: string;
  subtitle?: string;
  compactControls?: boolean;
  selectedBinIndex?: number | null;
  onSelectBin?: (bin: HistogramBin, isLast: boolean) => void;
}

export const HistogramChart: React.FC<HistogramChartProps> = ({
  lengths,
  mean,
  median,
  binCount,
  onBinCountChange,
  showKde,
  onToggleKde,
  showMarkers,
  onToggleMarkers,
  showPercentileLines = false,
  onTogglePercentileLines,
  percentiles = [],
  probeLength = null,
  title = 'Title Length Distribution',
  subtitle,
  compactControls = false,
  selectedBinIndex = null,
  onSelectBin,
}) => {
  const [hoveredBin, setHoveredBin] = useState<HistogramBin | null>(null);
  const gradId = useId().replace(/:/g, '');

  const bins = useMemo(
    () => computeHistogram(lengths, binCount),
    [lengths, binCount],
  );

  const minVal = bins.length > 0 ? bins[0].x0 : 0;
  const maxVal = bins.length > 0 ? bins[bins.length - 1].x1 : 200;

  const kdePoints: KdePoint[] = useMemo(() => {
    if (!showKde || lengths.length < 2) return [];
    return computeGaussianKde(lengths, minVal, maxVal, 96);
  }, [showKde, lengths, minVal, maxVal]);

  const maxCount = useMemo(() => {
    if (bins.length === 0) return 1;
    return Math.max(...bins.map((b) => b.count), 1);
  }, [bins]);

  const maxDensity = useMemo(() => {
    if (bins.length === 0) return 1;
    const maxHistDensity = Math.max(...bins.map((b) => b.density), 0.0001);
    const maxKdeDensity =
      kdePoints.length > 0 ? Math.max(...kdePoints.map((p) => p.density)) : 0;
    return Math.max(maxHistDensity, maxKdeDensity);
  }, [bins, kdePoints]);

  const width = 820;
  const height = 360;
  const margin = { top: 30, right: 24, bottom: 50, left: 68 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const span = maxVal - minVal || 1;
  const xScale = (val: number) => margin.left + ((val - minVal) / span) * plotW;

  const yMaxDisplay = showKde ? maxDensity * 1.12 : maxCount * 1.12;

  const yScale = (bin: HistogramBin) => {
    if (showKde) {
      return margin.top + plotH - (bin.density / yMaxDisplay) * plotH;
    }
    return margin.top + plotH - (bin.count / yMaxDisplay) * plotH;
  };

  const yTicks = useMemo(() => {
    const steps = 5;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const value = (yMaxDisplay / steps) * i;
      const y = margin.top + plotH - (i / steps) * plotH;
      return { value, y };
    });
  }, [yMaxDisplay, plotH, margin.top]);

  const xTicks = useMemo(() => {
    if (span <= 0) return [minVal];
    const targetTicks = 8;
    const rawStep = span / targetTicks;
    const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const niceSteps = [1, 2, 5, 10];
    const step =
      (niceSteps.find((s) => s * magnitude >= rawStep) ?? 10) * magnitude;

    const ticks: number[] = [];
    const start = Math.ceil(minVal / step) * step;
    for (let v = start; v <= maxVal + 1e-6; v += step) {
      ticks.push(Math.round(v * 100) / 100);
    }
    return ticks;
  }, [minVal, maxVal, span]);

  const kdePath = useMemo(() => {
    if (!showKde || kdePoints.length === 0) return '';
    return kdePoints
      .map((pt, idx) => {
        const x = margin.left + ((pt.x - minVal) / span) * plotW;
        const y = margin.top + plotH - (pt.density / yMaxDisplay) * plotH;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
      })
      .join(' ');
  }, [
    showKde,
    kdePoints,
    yMaxDisplay,
    minVal,
    span,
    plotW,
    plotH,
    margin.left,
    margin.top,
  ]);

  const kdeAreaPath = useMemo(() => {
    if (!showKde || kdePoints.length === 0 || !kdePath) return '';
    const firstX = margin.left + ((kdePoints[0].x - minVal) / span) * plotW;
    const lastX =
      margin.left +
      ((kdePoints[kdePoints.length - 1].x - minVal) / span) * plotW;
    const baseY = margin.top + plotH;
    return `${kdePath} L ${lastX.toFixed(2)} ${baseY} L ${firstX.toFixed(2)} ${baseY} Z`;
  }, [showKde, kdePoints, kdePath, margin.left, margin.top, plotH, plotW, minVal, span]);

  const formatYLabel = (val: number) => {
    if (showKde) return val.toFixed(4);
    if (val >= 1000) return `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k`;
    return Math.round(val).toString();
  };

  const keyPercentiles = useMemo(
    () =>
      percentiles.filter((p) =>
        [0.1, 0.25, 0.75, 0.9, 0.95].some(
          (target) => Math.abs(p.percentile - target) < 0.01,
        ),
      ),
    [percentiles],
  );

  return (
    <div className="surface-card rounded-xl p-5 sm:p-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            {title}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {subtitle ??
              (showKde
                ? `Estimated probability density (Gaussian KDE) overlaid on normalized histogram across ${lengths.length.toLocaleString()} observations.`
                : `Observed frequency counts across ${lengths.length.toLocaleString()} observations.`)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onBinCountChange && (
            <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span className="whitespace-nowrap">
                Bins:{' '}
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {binCount}
                </span>
              </span>
              <input
                type="range"
                min={5}
                max={40}
                value={binCount}
                onChange={(e) => onBinCountChange(Number(e.target.value))}
                aria-label="Histogram bin count"
                className="w-20 sm:w-24 accent-indigo-600 dark:accent-indigo-400 cursor-pointer"
              />
            </label>
          )}

          {onToggleKde && (
            <button
              type="button"
              onClick={onToggleKde}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                showKde
                  ? 'bg-indigo-600 dark:bg-indigo-500 text-white border-indigo-600 dark:border-indigo-500 shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {showKde ? 'Density + KDE' : 'Observed Counts'}
            </button>
          )}

          {onToggleMarkers && !compactControls && (
            <button
              type="button"
              onClick={onToggleMarkers}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                showMarkers
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {showMarkers ? 'Mean / Median: On' : 'Mean / Median: Off'}
            </button>
          )}

          {onTogglePercentileLines && (
            <button
              type="button"
              onClick={onTogglePercentileLines}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                showPercentileLines
                  ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {showPercentileLines ? 'Percentiles: On' : 'Percentiles: Off'}
            </button>
          )}
        </div>
      </div>

      {lengths.length === 0 ? (
        <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
          No observations in the current selection. Adjust your range filter or
          load a dataset.
        </div>
      ) : (
        <div className="mt-4">
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto min-w-[500px] select-none"
              role="img"
              aria-label="Title length distribution histogram"
            >
              <defs>
                <linearGradient id={`${gradId}-bar-light`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3730a3" />
                  <stop offset="100%" stopColor="#1e1b4b" />
                </linearGradient>
                <linearGradient id={`${gradId}-bar-dark`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#818cf8" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#4338ca" stopOpacity="0.82" />
                </linearGradient>
                <linearGradient id={`${gradId}-kde-area`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Gridlines */}
              {yTicks.map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={margin.left}
                    y1={tick.y}
                    x2={width - margin.right}
                    y2={tick.y}
                    className="stroke-slate-200/80 dark:stroke-slate-800/80"
                    strokeDasharray={idx === 0 ? undefined : '2 3'}
                    strokeWidth={1}
                  />
                  <text
                    x={margin.left - 10}
                    y={tick.y + 4}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-500 text-[11px] font-mono tabular-nums"
                  >
                    {formatYLabel(tick.value)}
                  </text>
                </g>
              ))}

              {/* Histogram Bars */}
              {bins.map((bin, idx) => {
                const bx0 = xScale(bin.x0);
                const bx1 = xScale(bin.x1);
                const gap = bins.length > 25 ? 1 : 2;
                const barW = Math.max(1.5, bx1 - bx0 - gap);
                const by = yScale(bin);
                const barH = Math.max(0, margin.top + plotH - by);
                const isHovered = hoveredBin?.index === bin.index;
                const isSelected = selectedBinIndex === bin.index;
                const isDimmed =
                  (hoveredBin !== null && !isHovered && !isSelected) ||
                  (hoveredBin === null && selectedBinIndex !== null && !isSelected);
                const isLast = idx === bins.length - 1;

                return (
                  <rect
                    key={bin.index}
                    x={bx0 + gap / 2}
                    y={by}
                    width={barW}
                    height={barH}
                    rx={2.5}
                    data-bin-index={bin.index}
                    style={{
                      opacity: isDimmed ? 0.45 : 1,
                    }}
                    className={`transition-all duration-150 cursor-pointer ${
                      isSelected
                        ? 'fill-indigo-600 dark:fill-indigo-400 stroke-amber-500 stroke-2'
                        : isHovered
                          ? 'fill-indigo-500 dark:fill-indigo-300'
                          : 'fill-[#26237a] dark:fill-indigo-500/85'
                    }`}
                    onMouseEnter={() => setHoveredBin(bin)}
                    onMouseLeave={() => setHoveredBin(null)}
                    onClick={() => onSelectBin?.(bin, isLast)}
                  />
                );
              })}

              {/* Optional KDE Overlay */}
              {showKde && kdeAreaPath && (
                <path
                  d={kdeAreaPath}
                  fill={`url(#${gradId}-kde-area)`}
                  className="pointer-events-none"
                />
              )}
              {showKde && kdePath && (
                <path
                  d={kdePath}
                  fill="none"
                  className="stroke-amber-500 dark:stroke-violet-300 pointer-events-none"
                  strokeWidth={2.25}
                  strokeLinecap="round"
                />
              )}

              {/* Optional Percentile Guides */}
              {showPercentileLines &&
                keyPercentiles.map((p) => {
                  const px = xScale(p.value);
                  if (px < margin.left || px > width - margin.right) return null;
                  return (
                    <g key={p.label} className="pointer-events-none">
                      <line
                        x1={px}
                        y1={margin.top}
                        x2={px}
                        y2={margin.top + plotH}
                        className="stroke-violet-500/55 dark:stroke-violet-400/45"
                        strokeWidth={1}
                        strokeDasharray="3 3"
                      />
                      <text
                        x={px}
                        y={margin.top - 8}
                        textAnchor="middle"
                        className="fill-violet-700 dark:fill-violet-300 text-[10px] font-mono tabular-nums font-medium"
                      >
                        {p.label}
                      </text>
                    </g>
                  );
                })}

              {/* Mean and Median Reference Markers */}
              {showMarkers && (
                <g className="pointer-events-none">
                  <line
                    x1={xScale(mean)}
                    y1={margin.top}
                    x2={xScale(mean)}
                    y2={margin.top + plotH}
                    className="stroke-slate-900 dark:stroke-slate-100"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                  />
                  <text
                    x={
                      xScale(mean) > width - 110
                        ? xScale(mean) - 5
                        : xScale(mean) + 5
                    }
                    y={margin.top + 14}
                    textAnchor={xScale(mean) > width - 110 ? 'end' : 'start'}
                    className="fill-slate-900 dark:fill-slate-100 text-[11px] font-mono tabular-nums font-semibold"
                  >
                    Mean {mean.toFixed(1)}
                  </text>

                  <line
                    x1={xScale(median)}
                    y1={margin.top}
                    x2={xScale(median)}
                    y2={margin.top + plotH}
                    className="stroke-sky-600 dark:stroke-sky-400"
                    strokeWidth={1.5}
                    strokeDasharray="2 3"
                  />
                  <text
                    x={
                      xScale(median) < margin.left + 90
                        ? xScale(median) + 5
                        : xScale(median) - 5
                    }
                    y={margin.top + 28}
                    textAnchor={
                      xScale(median) < margin.left + 90 ? 'start' : 'end'
                    }
                    className="fill-sky-700 dark:fill-sky-300 text-[11px] font-mono tabular-nums font-semibold"
                  >
                    Median {median.toFixed(1)}
                  </text>
                </g>
              )}

              {/* Live Draft Title Marker */}
              {probeLength !== null &&
                probeLength >= minVal &&
                probeLength <= maxVal && (
                  <g className="pointer-events-none">
                    <line
                      x1={xScale(probeLength)}
                      y1={margin.top}
                      x2={xScale(probeLength)}
                      y2={margin.top + plotH}
                      className="stroke-rose-600 dark:stroke-rose-400"
                      strokeWidth={2}
                    />
                    <circle
                      cx={xScale(probeLength)}
                      cy={margin.top + 6}
                      r={3.5}
                      className="fill-rose-600 dark:fill-rose-400"
                    />
                    <text
                      x={
                        xScale(probeLength) > width - 120
                          ? xScale(probeLength) - 8
                          : xScale(probeLength) + 8
                      }
                      y={margin.top + 44}
                      textAnchor={
                        xScale(probeLength) > width - 120 ? 'end' : 'start'
                      }
                      className="fill-rose-600 dark:fill-rose-400 text-[11px] font-mono tabular-nums font-semibold"
                    >
                      Draft: {probeLength} chars
                    </text>
                  </g>
                )}

              {/* X Axis */}
              <line
                x1={margin.left}
                y1={margin.top + plotH}
                x2={width - margin.right}
                y2={margin.top + plotH}
                className="stroke-slate-300 dark:stroke-slate-700"
                strokeWidth={1}
              />

              {xTicks.map((tick) => {
                const tx = xScale(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={tx}
                      y1={margin.top + plotH}
                      x2={tx}
                      y2={margin.top + plotH + 5}
                      className="stroke-slate-300 dark:stroke-slate-700"
                      strokeWidth={1}
                    />
                    <text
                      x={tx}
                      y={margin.top + plotH + 19}
                      textAnchor="middle"
                      className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono tabular-nums"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              <text
                x={margin.left + plotW / 2}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-xs font-medium"
              >
                title_length (characters)
              </text>

              <text
                x={18}
                y={margin.top + plotH / 2}
                textAnchor="middle"
                transform={`rotate(-90 18 ${margin.top + plotH / 2})`}
                className="fill-slate-500 dark:fill-slate-400 text-xs font-medium"
              >
                {showKde ? 'Estimated Density' : 'Observed Count'}
              </text>
            </svg>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 min-h-[28px]">
            {hoveredBin ? (
              <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                <span className="text-slate-900 dark:text-slate-100 font-semibold">
                  [{hoveredBin.x0.toFixed(1)}, {hoveredBin.x1.toFixed(1)}) chars
                </span>
                <span aria-hidden="true">·</span>
                <span>{hoveredBin.count.toLocaleString()} titles</span>
                <span aria-hidden="true">·</span>
                <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                  {hoveredBin.percentage.toFixed(2)}% share
                </span>
                <span aria-hidden="true">·</span>
                <span>density {hoveredBin.density.toFixed(5)}</span>
              </div>
            ) : (
              <span>
                {onSelectBin
                  ? 'Hover to preview or click any bar to inspect matching titles.'
                  : 'Hover any bar to inspect character range, observed count, and share.'}
              </span>
            )}
            <div className="text-slate-400 dark:text-slate-500">
              {showKde ? 'Mode: Density + KDE' : 'Mode: Observed Counts'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
