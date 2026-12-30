import {
  TitleRecord,
  TrendAnalysisResult,
  TrendPeriodBucket,
} from '../types/analysis';
import { computeQuantileFromSorted } from './titleAnalysis';

export function analyzeTrends(records: TitleRecord[]): TrendAnalysisResult {
  const dated = records
    .filter((r) => Boolean(r.publishedAt))
    .map((r) => ({
      record: r,
      ts: Date.parse(r.publishedAt as string),
    }))
    .filter((item) => Number.isFinite(item.ts))
    .sort((a, b) => a.ts - b.ts);

  if (dated.length < 2) {
    return {
      hasDates: false,
      granularity: 'month',
      datedCount: dated.length,
      totalCount: records.length,
      buckets: [],
      earlierPeriod: null,
      recentPeriod: null,
      meanShift: null,
      medianShift: null,
      patternShifts: [],
    };
  }

  const minTs = dated[0].ts;
  const maxTs = dated[dated.length - 1].ts;
  const spanDays = (maxTs - minTs) / (1000 * 60 * 60 * 24);
  const granularity: 'day' | 'month' = spanDays <= 75 ? 'day' : 'month';

  const groups = new Map<string, TitleRecord[]>();
  for (const { record, ts } of dated) {
    const d = new Date(ts);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const key = granularity === 'day' ? `${yyyy}-${mm}-${dd}` : `${yyyy}-${mm}`;
    const arr = groups.get(key);
    if (arr) arr.push(record);
    else groups.set(key, [record]);
  }

  const sortedKeys = Array.from(groups.keys()).sort();
  const rawBuckets = sortedKeys.map((key) => {
    const items = groups.get(key) ?? [];
    const sortedLens = items.map((i) => i.length).sort((a, b) => a - b);
    const sum = sortedLens.reduce((acc, v) => acc + v, 0);
    const meanLength = sum / sortedLens.length;
    const medianLength = computeQuantileFromSorted(sortedLens, 0.5);
    const qCount = items.filter((i) => i.title.includes('?')).length;
    const nCount = items.filter((i) => /\d/.test(i.title)).length;

    const outcomes = items
      .map((i) => i.views)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0)
      .sort((a, b) => a - b);
    const meanOutcome =
      outcomes.length > 0
        ? outcomes.reduce((acc, v) => acc + v, 0) / outcomes.length
        : null;
    const medianOutcome =
      outcomes.length > 0 ? computeQuantileFromSorted(outcomes, 0.5) : null;

    return {
      periodKey: key,
      label: key,
      count: items.length,
      meanLength,
      medianLength,
      meanOutcome,
      medianOutcome,
      questionPct: (qCount / items.length) * 100,
      numberPct: (nCount / items.length) * 100,
    };
  });

  // 3-period Simple Moving Average (SMA) over meanLength
  const buckets: TrendPeriodBucket[] = rawBuckets.map((b, idx) => {
    const start = Math.max(0, idx - 2);
    const window = rawBuckets.slice(start, idx + 1);
    const ma =
      window.reduce((acc, item) => acc + item.meanLength, 0) / window.length;
    return {
      ...b,
      movingAverageMean: window.length >= 2 ? ma : null,
    };
  });

  // Compare earlier half vs recent half of dated records
  const midIdx = Math.floor(dated.length / 2);
  const earlierSlice = dated.slice(0, midIdx).map((d) => d.record);
  const recentSlice = dated.slice(midIdx).map((d) => d.record);

  const calcSliceStats = (slice: TitleRecord[], label: string) => {
    const sorted = slice.map((r) => r.length).sort((a, b) => a - b);
    const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
    const median = computeQuantileFromSorted(sorted, 0.5);
    const qPct =
      (slice.filter((r) => r.title.includes('?')).length / slice.length) * 100;
    const nPct =
      (slice.filter((r) => /\d/.test(r.title)).length / slice.length) * 100;
    return { label, count: slice.length, mean, median, qPct, nPct };
  };

  const earlierStats = calcSliceStats(
    earlierSlice,
    `${buckets[0]?.label ?? 'Earlier'} → midpoint`,
  );
  const recentStats = calcSliceStats(
    recentSlice,
    `Midpoint → ${buckets[buckets.length - 1]?.label ?? 'Latest'}`,
  );

  const meanShift = recentStats.mean - earlierStats.mean;
  const medianShift = recentStats.median - earlierStats.median;

  const patternShifts: string[] = [];
  if (Math.abs(meanShift) >= 1.5) {
    patternShifts.push(
      `Average title length ${meanShift > 0 ? 'increased' : 'decreased'} by ${Math.abs(meanShift).toFixed(1)} characters between earlier and recent periods.`,
    );
  } else {
    patternShifts.push(
      'Average title length stayed relatively stable across the observed timeframe.',
    );
  }

  const qDelta = recentStats.qPct - earlierStats.qPct;
  if (Math.abs(qDelta) >= 3) {
    patternShifts.push(
      `Question-format titles (?) ${qDelta > 0 ? 'rose' : 'declined'} by ${Math.abs(qDelta).toFixed(1)} percentage points.`,
    );
  }

  const nDelta = recentStats.nPct - earlierStats.nPct;
  if (Math.abs(nDelta) >= 3) {
    patternShifts.push(
      `Titles containing numbers ${nDelta > 0 ? 'rose' : 'declined'} by ${Math.abs(nDelta).toFixed(1)} percentage points.`,
    );
  }

  return {
    hasDates: true,
    granularity,
    datedCount: dated.length,
    totalCount: records.length,
    buckets,
    earlierPeriod: {
      label: earlierStats.label,
      count: earlierStats.count,
      mean: earlierStats.mean,
      median: earlierStats.median,
    },
    recentPeriod: {
      label: recentStats.label,
      count: recentStats.count,
      mean: recentStats.mean,
      median: recentStats.median,
    },
    meanShift,
    medianShift,
    patternShifts,
  };
}

export interface PublishingHeatmapCell {
  day: number; // 0 = Mon ... 6 = Sun
  hour: number; // 0..23
  count: number;
  medianLength: number | null;
  medianOutcome: number | null;
}

export interface PublishingDayTotal {
  day: number; // 0 = Mon ... 6 = Sun
  label: string;
  count: number;
  medianLength: number | null;
  medianOutcome: number | null;
}

export interface PublishingHeatmapResult {
  hasDates: boolean;
  hasTimeOfDay: boolean;
  totalDated: number;
  hasOutcomes: boolean;
  matrix7x24: PublishingHeatmapCell[][];
  dayTotals7: PublishingDayTotal[];
  maxCount: number;
  maxDayCount: number;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * Analyzes UTC day-of-week and hour-of-day publishing cadence.
 * Detects date-only datasets (all timestamps at 00:00:00) so the UI can show
 * an honest 7-bar Day-of-Week chart rather than fabricating midnight uploads.
 */
export function analyzePublishingHeatmap(
  records: TitleRecord[],
): PublishingHeatmapResult {
  const dated = records
    .filter((r) => Boolean(r.publishedAt))
    .map((r) => ({ record: r, ts: Date.parse(r.publishedAt as string) }))
    .filter((item) => Number.isFinite(item.ts));

  const cellBuckets: Array<Array<{ lengths: number[]; outcomes: number[] }>> =
    Array.from({ length: 7 }, () =>
      Array.from({ length: 24 }, () => ({ lengths: [], outcomes: [] })),
    );
  const dayBuckets: Array<{ lengths: number[]; outcomes: number[] }> =
    Array.from({ length: 7 }, () => ({ lengths: [], outcomes: [] }));

  let nonMidnightCount = 0;
  let hasOutcomes = false;

  for (const { record, ts } of dated) {
    const d = new Date(ts);
    const utcDay = d.getUTCDay(); // 0=Sun..6=Sat
    const dayIdx = (utcDay + 6) % 7; // 0=Mon..6=Sun
    const hour = d.getUTCHours();
    const minute = d.getUTCMinutes();
    const sec = d.getUTCSeconds();

    if (hour !== 0 || minute !== 0 || sec !== 0) {
      nonMidnightCount++;
    }

    cellBuckets[dayIdx][hour].lengths.push(record.length);
    dayBuckets[dayIdx].lengths.push(record.length);

    if (typeof record.views === 'number' && Number.isFinite(record.views) && record.views >= 0) {
      hasOutcomes = true;
      cellBuckets[dayIdx][hour].outcomes.push(record.views);
      dayBuckets[dayIdx].outcomes.push(record.views);
    }
  }

  const calcMedian = (vals: number[]): number | null => {
    if (vals.length === 0) return null;
    const sorted = [...vals].sort((a, b) => a - b);
    return computeQuantileFromSorted(sorted, 0.5);
  };

  let maxCount = 0;
  const matrix7x24: PublishingHeatmapCell[][] = cellBuckets.map((row, day) =>
    row.map((bucket, hour) => {
      const count = bucket.lengths.length;
      if (count > maxCount) maxCount = count;
      return {
        day,
        hour,
        count,
        medianLength: calcMedian(bucket.lengths),
        medianOutcome: calcMedian(bucket.outcomes),
      };
    }),
  );

  let maxDayCount = 0;
  const dayTotals7: PublishingDayTotal[] = dayBuckets.map((bucket, day) => {
    const count = bucket.lengths.length;
    if (count > maxDayCount) maxDayCount = count;
    return {
      day,
      label: WEEKDAY_LABELS[day],
      count,
      medianLength: calcMedian(bucket.lengths),
      medianOutcome: calcMedian(bucket.outcomes),
    };
  });

  return {
    hasDates: dated.length >= 2,
    hasTimeOfDay: nonMidnightCount > 0,
    totalDated: dated.length,
    hasOutcomes,
    matrix7x24,
    dayTotals7,
    maxCount,
    maxDayCount,
  };
}

