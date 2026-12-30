import { MetricSnapshotEntry } from '../types/analysis';

export interface SnapshotHistoricalPoint {
  id: string;
  label: string;
  datasetId: string;
  datasetName: string;
  capturedAt: string;
  dateLabel: string;
  dayFromStart: number;
  count: number;
  value: number;
  secondaryLengthValue?: number;
  outcomeValue: number | null;
}

export interface SnapshotProjectionPoint {
  dayOffset: number; // 0..30 from latest snapshot
  dayFromStart: number;
  capturedAt: string;
  dateLabel: string;
  predicted: number;
  ciLow: number | null;
  ciHigh: number | null;
}

export type ProjectionMetricKey =
  | 'meanLength'
  | 'medianLength'
  | 'medianOutcome'
  | 'meanOutcome';

export interface SingleSeriesProjection {
  metric: ProjectionMetricKey;
  metricLabel: string;
  unitLabel: string;
  pointCount: number;
  spanDays: number;
  slopePerDay: number;
  slopePer30Days: number;
  rSquared: number | null;
  latestValue: number;
  projectedDay30Value: number;
  projectedDelta30: number;
  hasConfidenceBand: boolean;
  historical: SnapshotHistoricalPoint[];
  projection: SnapshotProjectionPoint[];
  minY: number;
  maxY: number;
}

export interface SnapshotProjectionResult {
  totalSnapshotsConsidered: number;
  hasEnoughForProjection: boolean;
  sameDayWarning: boolean;
  spanDays: number;
  outcomeLabel: string;
  lengthSeries: SingleSeriesProjection | null;
  outcomeSeries: SingleSeriesProjection | null;
  summaryText: string;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

// Two-sided 95% Student's t critical values by degrees of freedom (df = 1..30, fallback 1.96)
function tCritical95(df: number): number {
  const table: Record<number, number> = {
    1: 12.706,
    2: 4.303,
    3: 3.182,
    4: 2.776,
    5: 2.571,
    6: 2.447,
    7: 2.365,
    8: 2.306,
    9: 2.262,
    10: 2.228,
    12: 2.179,
    15: 2.131,
    20: 2.086,
    25: 2.06,
    30: 2.042,
  };
  if (df <= 1) return 12.706;
  if (df > 30) return 1.96;
  if (table[df]) return table[df];
  // Linear fallback between nearby entries
  const keys = Object.keys(table)
    .map(Number)
    .sort((a, b) => a - b);
  for (let i = 0; i < keys.length - 1; i++) {
    const k0 = keys[i];
    const k1 = keys[i + 1];
    if (df >= k0 && df <= k1) {
      const frac = (df - k0) / (k1 - k0);
      return table[k0] + frac * (table[k1] - table[k0]);
    }
  }
  return 1.96;
}

function buildSeriesProjection(
  points: Array<{
    snap: MetricSnapshotEntry;
    ts: number;
    value: number;
    secondaryLengthValue?: number;
    outcomeValue: number | null;
  }>,
  metric: ProjectionMetricKey,
  metricLabel: string,
  unitLabel: string,
  horizonDays = 30,
): SingleSeriesProjection | null {
  if (points.length < 2) return null;

  const t0 = points[0].ts;
  const rawSpanDays = (points[points.length - 1].ts - t0) / MS_PER_DAY;
  const useIndexFallback = rawSpanDays < 1e-4;

  const xs = points.map((p, idx) =>
    useIndexFallback ? idx : (p.ts - t0) / MS_PER_DAY,
  );
  const ys = points.map((p) => p.value);
  const n = points.length;

  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;

  let sxx = 0;
  let sxy = 0;
  let sst = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    sxx += dx * dx;
    sxy += dx * dy;
    sst += dy * dy;
  }

  const slopePerDay = !useIndexFallback && sxx > 1e-9 ? sxy / sxx : 0;
  const intercept = meanY - slopePerDay * meanX;

  let sse = 0;
  for (let i = 0; i < n; i++) {
    const pred = intercept + slopePerDay * xs[i];
    const err = ys[i] - pred;
    sse += err * err;
  }

  const hasConfidenceBand = n >= 3 && !useIndexFallback && sxx > 1e-9;
  const df = n - 2;
  const se = hasConfidenceBand ? Math.sqrt(sse / Math.max(1, df)) : 0;
  const tCrit = hasConfidenceBand ? tCritical95(df) : 0;
  const rSquared =
    hasConfidenceBand && sst > 1e-9 ? Math.max(0, Math.min(1, 1 - sse / sst)) : null;

  const lastTs = points[n - 1].ts;
  const lastDay = xs[n - 1];

  const historical: SnapshotHistoricalPoint[] = points.map((p, idx) => ({
    id: p.snap.id,
    label: p.snap.label,
    datasetId: p.snap.datasetId,
    datasetName: p.snap.datasetName,
    capturedAt: p.snap.capturedAt,
    dateLabel: p.snap.capturedAt.slice(0, 10),
    dayFromStart: xs[idx],
    count: p.snap.count,
    value: p.value,
    secondaryLengthValue: p.secondaryLengthValue,
    outcomeValue: p.outcomeValue,
  }));

  const stepOffsets = [0, 5, 10, 15, 20, 25, horizonDays];
  const projection: SnapshotProjectionPoint[] = stepOffsets.map((dayOffset) => {
    const dayFromStart = lastDay + dayOffset;
    const rawPred = intercept + slopePerDay * dayFromStart;
    const predicted = Math.max(0, rawPred);
    const futureTs = lastTs + dayOffset * MS_PER_DAY;
    const iso = new Date(futureTs).toISOString();

    let ciLow: number | null = null;
    let ciHigh: number | null = null;
    if (hasConfidenceBand) {
      const seFit = se * Math.sqrt(1 / n + ((dayFromStart - meanX) ** 2) / sxx);
      const halfWidth = tCrit * seFit;
      ciLow = Math.max(0, predicted - halfWidth);
      ciHigh = predicted + halfWidth;
    }

    return {
      dayOffset,
      dayFromStart,
      capturedAt: iso,
      dateLabel: iso.slice(0, 10),
      predicted,
      ciLow,
      ciHigh,
    };
  });

  const latestValue = ys[n - 1];
  const projectedDay30Value = projection[projection.length - 1].predicted;
  const projectedDelta30 = projectedDay30Value - latestValue;

  const allVals = [
    ...ys,
    ...projection.map((p) => p.predicted),
    ...projection.flatMap((p) =>
      p.ciLow !== null && p.ciHigh !== null ? [p.ciLow, p.ciHigh] : [],
    ),
  ];
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const pad = Math.max(1, (rawMax - rawMin) * 0.16);

  return {
    metric,
    metricLabel,
    unitLabel,
    pointCount: n,
    spanDays: rawSpanDays,
    slopePerDay,
    slopePer30Days: slopePerDay * horizonDays,
    rSquared,
    latestValue,
    projectedDay30Value,
    projectedDelta30,
    hasConfidenceBand,
    historical,
    projection,
    minY: Math.max(0, rawMin - pad),
    maxY: rawMax + pad,
  };
}

/**
 * Computes a 30-day OLS linear projection over historical dataset metric snapshots
 * for both title length (mean or median) and performance outcomes (median or mean).
 */
export function computeSnapshot30DayProjection(
  snapshots: MetricSnapshotEntry[],
  options?: {
    datasetId?: string; // omit or 'all' for all datasets
    lengthMetric?: 'mean' | 'median';
    outcomeMetric?: 'median' | 'mean';
    horizonDays?: number;
  },
): SnapshotProjectionResult {
  const horizonDays = options?.horizonDays ?? 30;
  const lengthMetric = options?.lengthMetric ?? 'mean';
  const outcomeMetric = options?.outcomeMetric ?? 'median';

  const filtered = snapshots
    .filter((s) => !options?.datasetId || options.datasetId === 'all' || s.datasetId === options.datasetId)
    .map((snap) => ({ snap, ts: Date.parse(snap.capturedAt) }))
    .filter((item) => Number.isFinite(item.ts))
    .sort((a, b) => a.ts - b.ts);

  if (filtered.length < 2) {
    return {
      totalSnapshotsConsidered: filtered.length,
      hasEnoughForProjection: false,
      sameDayWarning: false,
      spanDays: 0,
      outcomeLabel: filtered[0]?.snap.outcomeLabel || 'views',
      lengthSeries: null,
      outcomeSeries: null,
      summaryText:
        filtered.length === 0
          ? 'No historical snapshots saved yet. Capture at least 2 dataset snapshots over time to build a 30-day trend projection.'
          : 'Only 1 snapshot is available for this selection. Capture at least 1 more snapshot on another date to project a 30-day trend.',
    };
  }

  const spanDays = (filtered[filtered.length - 1].ts - filtered[0].ts) / MS_PER_DAY;
  const sameDayWarning = spanDays < 0.5;
  const outcomeLabel =
    filtered.find((f) => f.snap.outcomeLabel)?.snap.outcomeLabel || 'views';

  const lengthPoints = filtered.map((f) => ({
    snap: f.snap,
    ts: f.ts,
    value: lengthMetric === 'median' ? f.snap.median : f.snap.mean,
    secondaryLengthValue: lengthMetric === 'median' ? f.snap.mean : f.snap.median,
    outcomeValue:
      outcomeMetric === 'mean'
        ? (f.snap.meanOutcome ?? f.snap.medianOutcome ?? null)
        : (f.snap.medianOutcome ?? f.snap.meanOutcome ?? null),
  }));

  const lengthSeries = buildSeriesProjection(
    lengthPoints,
    lengthMetric === 'median' ? 'medianLength' : 'meanLength',
    lengthMetric === 'median' ? 'Median Title Length' : 'Mean Title Length',
    'chars',
    horizonDays,
  );

  const outcomePoints = filtered
    .map((f) => {
      const val =
        outcomeMetric === 'mean' ? f.snap.meanOutcome : f.snap.medianOutcome;
      return typeof val === 'number' && Number.isFinite(val) && val >= 0
        ? {
            snap: f.snap,
            ts: f.ts,
            value: val,
            secondaryLengthValue: f.snap.mean,
            outcomeValue: val,
          }
        : null;
    })
    .filter((p): p is NonNullable<typeof p> => p !== null);

  const outcomeSeries =
    outcomePoints.length >= 2
      ? buildSeriesProjection(
          outcomePoints,
          outcomeMetric === 'mean' ? 'meanOutcome' : 'medianOutcome',
          outcomeMetric === 'mean' ? `Mean ${outcomeLabel}` : `Median ${outcomeLabel}`,
          outcomeLabel,
          horizonDays,
        )
      : null;

  let summaryText = '';
  if (sameDayWarning) {
    summaryText =
      'All selected snapshots were captured within the same 12-hour window, so the 30-day slope is held flat until snapshots span multiple days.';
  } else if (lengthSeries && outcomeSeries) {
    const lenDir =
      Math.abs(lengthSeries.projectedDelta30) < 0.2
        ? 'remain steady'
        : `${lengthSeries.projectedDelta30 > 0 ? 'increase' : 'decrease'} by ${Math.abs(lengthSeries.projectedDelta30).toFixed(1)} chars`;
    const outDir =
      Math.abs(outcomeSeries.slopePer30Days) < 1
        ? 'remain flat'
        : `${outcomeSeries.slopePer30Days > 0 ? 'grow' : 'decline'} toward ${Math.round(outcomeSeries.projectedDay30Value).toLocaleString()} ${outcomeLabel}`;
    summaryText = `Based on ${filtered.length} snapshots across ${spanDays.toFixed(1)} days, ${lengthSeries.metricLabel.toLowerCase()} is projected to ${lenDir} while ${outcomeSeries.metricLabel.toLowerCase()} projects to ${outDir} over the next ${horizonDays} days (linear extrapolation, observational only).`;
  } else if (lengthSeries) {
    const lenDir =
      Math.abs(lengthSeries.projectedDelta30) < 0.2
        ? 'remain steady'
        : `${lengthSeries.projectedDelta30 > 0 ? 'increase' : 'decrease'} by ${Math.abs(lengthSeries.projectedDelta30).toFixed(1)} chars`;
    summaryText = `Based on ${filtered.length} snapshots across ${spanDays.toFixed(1)} days, ${lengthSeries.metricLabel.toLowerCase()} is projected to ${lenDir} over the next ${horizonDays} days (linear extrapolation, observational only).`;
  }

  return {
    totalSnapshotsConsidered: filtered.length,
    hasEnoughForProjection: true,
    sameDayWarning,
    spanDays,
    outcomeLabel,
    lengthSeries,
    outcomeSeries,
    summaryText,
  };
}
