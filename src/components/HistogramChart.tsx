import React, { useMemo, useState } from 'react';
import {
  HistogramBin,
  KdePoint,
  computeGaussianKde,
  computeHistogram,
} from '../lib/titleAnalysis';

interface HistogramChartProps {
  lengths: number[];
  mean: number;
  median: number;
  binCount: number;
  onBinCountChange: (bins: number) => void;
  showKde: boolean;
  onToggleKde: () => void;
  showMarkers: boolean;
  onToggleMarkers: () => void;
  probeLength: number | null;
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
  probeLength,
}) => {
  const [hoveredBin, setHoveredBin] = useState<HistogramBin | null>(null);

  const bins = useMemo(
    () => computeHistogram(lengths, binCount),
    [lengths, binCount],
  );

  const minVal = bins.length > 0 ? bins[0].x0 : 0;
  const maxVal = bins.length > 0 ? bins[bins.length - 1].x1 : 200;

  const kdePoints: KdePoint[] = useMemo(() => {
    if (!showKde || lengths.length < 2) return [];
    return computeGaussianKde(lengths, minVal, maxVal, 90);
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

  // Chart coordinate geometry
  const width = 820;
  const height = 380;
  const margin = { top: 24, right: 24, bottom: 52, left: 68 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const xScale = (val: number) => {
    const span = maxVal - minVal || 1;
    return margin.left + ((val - minVal) / span) * plotW;
  };

  const yScale = (bin: HistogramBin) => {
    if (showKde) {
      return margin.top + plotH - (bin.density / (maxDensity * 1.08)) * plotH;
    }
    return margin.top + plotH - (bin.count / (maxCount * 1.08)) * plotH;
  };

  const yMaxDisplay = showKde ? maxDensity * 1.08 : maxCount * 1.08;
  const yTicks = useMemo(() => {
    const steps = 5;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const value = (yMaxDisplay / steps) * i;
      const y = margin.top + plotH - (i / steps) * plotH;
      return { value, y };
    });
  }, [yMaxDisplay, plotH, margin.top]);

  const xTicks = useMemo(() => {
    const span = maxVal - minVal;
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
  }, [minVal, maxVal]);

  const kdePath = useMemo(() => {
    if (!showKde || kdePoints.length === 0) return '';
    const span = maxVal - minVal || 1;
    return kdePoints
      .map((pt, idx) => {
        const x = margin.left + ((pt.x - minVal) / span) * plotW;
        const y =
          margin.top + plotH - (pt.density / (maxDensity * 1.08)) * plotH;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
      })
      .join(' ');
  }, [
    showKde,
    kdePoints,
    maxDensity,
    minVal,
    maxVal,
    plotW,
    plotH,
    margin.left,
    margin.top,
  ]);

  const formatYLabel = (val: number) => {
    if (showKde) return val.toFixed(4);
    if (val >= 1000) return `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k`;
    return Math.round(val).toString();
  };

  return (
    <section
      id="distribution"
      className="bg-white border border-slate-200 rounded-lg p-6"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Title Length Distribution
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Histogram of character counts across{' '}
            <span className="font-mono tabular-nums text-slate-700">
              {lengths.length.toLocaleString()}
            </span>{' '}
            titles (midnight blue fill, matching{' '}
            <code className="font-mono text-xs text-slate-700">
              sns.distplot
            </code>
            )
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700">
            <span className="whitespace-nowrap">
              Bins:{' '}
              <span className="font-mono tabular-nums text-slate-900">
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
              className="w-24 accent-[#191970] cursor-pointer"
            />
          </label>

          <button
            type="button"
            onClick={onToggleKde}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showKde
                ? 'bg-[#191970] text-white border-[#191970]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {showKde ? 'KDE: On' : 'KDE: Off'}
          </button>

          <button
            type="button"
            onClick={onToggleMarkers}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showMarkers
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {showMarkers ? 'Mean / Median: Shown' : 'Mean / Median: Hidden'}
          </button>
        </div>
      </div>

      {lengths.length === 0 ? (
        <div className="py-16 text-center text-sm text-slate-500">
          No titles loaded. Upload a CSV or enter titles below to render the
          distribution.
        </div>
      ) : (
        <div className="mt-4 relative">
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto min-w-[540px] select-none"
              role="img"
              aria-label="Histogram of YouTube title character lengths"
            >
              {/* Horizontal gridlines */}
              {yTicks.map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={margin.left}
                    y1={tick.y}
                    x2={width - margin.right}
                    y2={tick.y}
                    stroke="#e2e8f0"
                    strokeWidth={1}
                  />
                  <text
                    x={margin.left - 10}
                    y={tick.y + 4}
                    textAnchor="end"
                    className="fill-slate-500 text-[11px] font-mono tabular-nums"
                  >
                    {formatYLabel(tick.value)}
                  </text>
                </g>
              ))}

              {/* Histogram bars in midnightblue (#191970) */}
              {bins.map((bin) => {
                const bx0 = xScale(bin.x0);
                const bx1 = xScale(bin.x1);
                const barW = Math.max(1, bx1 - bx0);
                const by = yScale(bin);
                const barH = Math.max(0, margin.top + plotH - by);
                const isHovered = hoveredBin?.index === bin.index;

                return (
                  <rect
                    key={bin.index}
                    x={bx0}
                    y={by}
                    width={barW}
                    height={barH}
                    fill={isHovered ? '#28289c' : '#191970'}
                    stroke="#ffffff"
                    strokeWidth={0.75}
                    className="transition-colors duration-150 cursor-pointer"
                    onMouseEnter={() => setHoveredBin(bin)}
                    onMouseLeave={() => setHoveredBin(null)}
                  />
                );
              })}

              {/* Optional Gaussian KDE line */}
              {showKde && kdePath && (
                <path
                  d={kdePath}
                  fill="none"
                  stroke="#d97706"
                  strokeWidth={2.25}
                />
              )}

              {/* Mean and Median reference lines */}
              {showMarkers && (
                <g>
                  <line
                    x1={xScale(mean)}
                    y1={margin.top}
                    x2={xScale(mean)}
                    y2={margin.top + plotH}
                    stroke="#0f172a"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                  />
                  <text
                    x={xScale(mean) + 4}
                    y={margin.top + 12}
                    className="fill-slate-900 text-[11px] font-mono tabular-nums font-medium"
                  >
                    Mean {mean.toFixed(1)}
                  </text>

                  <line
                    x1={xScale(median)}
                    y1={margin.top}
                    x2={xScale(median)}
                    y2={margin.top + plotH}
                    stroke="#0284c7"
                    strokeWidth={1.5}
                    strokeDasharray="2 3"
                  />
                  <text
                    x={xScale(median) - 4}
                    y={margin.top + 26}
                    textAnchor="end"
                    className="fill-sky-700 text-[11px] font-mono tabular-nums font-medium"
                  >
                    Median {median.toFixed(0)}
                  </text>
                </g>
              )}

              {/* Live tested title marker */}
              {probeLength !== null &&
                probeLength >= minVal &&
                probeLength <= maxVal && (
                  <g>
                    <line
                      x1={xScale(probeLength)}
                      y1={margin.top}
                      x2={xScale(probeLength)}
                      y2={margin.top + plotH}
                      stroke="#dc2626"
                      strokeWidth={2}
                    />
                    <text
                      x={
                        xScale(probeLength) > width - 110
                          ? xScale(probeLength) - 6
                          : xScale(probeLength) + 6
                      }
                      y={margin.top + 40}
                      textAnchor={
                        xScale(probeLength) > width - 110 ? 'end' : 'start'
                      }
                      className="fill-red-600 text-[11px] font-mono tabular-nums font-semibold"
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
                stroke="#94a3b8"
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
                      stroke="#94a3b8"
                      strokeWidth={1}
                    />
                    <text
                      x={tx}
                      y={margin.top + plotH + 19}
                      textAnchor="middle"
                      className="fill-slate-600 text-[11px] font-mono tabular-nums"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* Axis Labels */}
              <text
                x={margin.left + plotW / 2}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-700 text-xs font-medium"
              >
                title_length (characters)
              </text>

              <text
                x={18}
                y={margin.top + plotH / 2}
                textAnchor="middle"
                transform={`rotate(-90 18 ${margin.top + plotH / 2})`}
                className="fill-slate-700 text-xs font-medium"
              >
                {showKde ? 'Density' : 'Video Count'}
              </text>
            </svg>
          </div>

          {/* Interactive hover readout bar */}
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 min-h-[28px]">
            {hoveredBin ? (
              <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                <span className="text-slate-900 font-medium">
                  Bin [{hoveredBin.x0.toFixed(1)}, {hoveredBin.x1.toFixed(1)}) chars
                </span>
                <span aria-hidden="true">·</span>
                <span>{hoveredBin.count.toLocaleString()} videos</span>
                <span aria-hidden="true">·</span>
                <span>{hoveredBin.percentage.toFixed(2)}% of dataset</span>
              </div>
            ) : (
              <span>
                Hover any histogram bar to inspect bin interval, video count, and share.
              </span>
            )}
            <div className="flex items-center gap-3 text-slate-500">
              <span>Histogram: #191970</span>
              {showKde && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700">KDE: Gaussian</span>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
