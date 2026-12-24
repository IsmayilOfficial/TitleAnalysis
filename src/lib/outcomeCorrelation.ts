import { TitleRecord } from '../types/analysis';
import { computeQuantileFromSorted } from './titleAnalysis';
import { studentTTwoTailedPValue } from './twoSampleTests';

export interface OutcomePoint {
  id: number;
  title: string;
  length: number;
  outcome: number;
  logOutcome: number; // log10(outcome + 1)
}

export interface CorrelationStat {
  coefficient: number; // r or rho in [-1, 1]
  tStatistic: number;
  df: number;
  pValue: number;
  strength: 'Negligible' | 'Weak' | 'Moderate' | 'Strong';
  significant05: boolean;
}

export interface OlsRegression {
  slope: number;
  intercept: number;
  rSquared: number;
  xMin: number;
  xMax: number;
}

export interface LengthBucketOutcome {
  label: string;
  minLen: number;
  maxLen: number;
  count: number;
  meanOutcome: number;
  medianOutcome: number;
  q1Outcome: number;
  q3Outcome: number;
}

export interface OutcomeCorrelationResult {
  hasOutcomes: boolean;
  validCount: number;
  totalCount: number;
  outcomeLabel: string;
  points: OutcomePoint[];
  pearson: CorrelationStat | null;
  pearsonLog: CorrelationStat | null;
  spearman: CorrelationStat | null;
  linearRegression: OlsRegression | null;
  logRegression: OlsRegression | null;
  buckets: LengthBucketOutcome[];
  interpretation: string;
}

function classifyCorrelation(absR: number): CorrelationStat['strength'] {
  if (absR < 0.1) return 'Negligible';
  if (absR < 0.3) return 'Weak';
  if (absR < 0.5) return 'Moderate';
  return 'Strong';
}

function computeAverageRanks(values: number[]): number[] {
  const indexed = values.map((v, idx) => ({ v, idx }));
  indexed.sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(values.length);

  let i = 0;
  while (i < indexed.length) {
    let j = i + 1;
    while (j < indexed.length && indexed[j].v === indexed[i].v) {
      j++;
    }
    const avgRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) {
      ranks[indexed[k].idx] = avgRank;
    }
    i = j;
  }
  return ranks;
}

function computePearsonStat(xs: number[], ys: number[]): CorrelationStat | null {
  const n = xs.length;
  if (n < 3 || ys.length !== n) return null;

  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }

  const den = Math.sqrt(denX * denY);
  if (den === 0) return null;

  const r = Math.max(-1, Math.min(1, num / den));
  const df = n - 2;
  const denomT = Math.max(1e-12, 1 - r * r);
  const tStatistic = r * Math.sqrt(df / denomT);
  const pValue = Math.abs(r) >= 0.999999 ? 0 : studentTTwoTailedPValue(tStatistic, df);

  return {
    coefficient: r,
    tStatistic,
    df,
    pValue,
    strength: classifyCorrelation(Math.abs(r)),
    significant05: pValue < 0.05,
  };
}

function computeOls(xs: number[], ys: number[]): OlsRegression | null {
  const n = xs.length;
  if (n < 2 || ys.length !== n) return null;

  let sumX = 0;
  let sumY = 0;
  let xMin = Infinity;
  let xMax = -Infinity;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
    if (xs[i] < xMin) xMin = xs[i];
    if (xs[i] > xMax) xMax = xs[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let denX = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    ssTot += dy * dy;
  }

  if (denX === 0) return null;
  const slope = num / denX;
  const intercept = meanY - slope * meanX;

  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const pred = intercept + slope * xs[i];
    const diff = ys[i] - pred;
    ssRes += diff * diff;
  }
  const rSquared = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;

  return { slope, intercept, rSquared, xMin, xMax };
}

function buildLengthBuckets(points: OutcomePoint[]): LengthBucketOutcome[] {
  if (points.length === 0) return [];

  const lens = points.map((p) => p.length).sort((a, b) => a - b);
  const minL = lens[0];
  const maxL = lens[lens.length - 1];

  // Use clean intuitive character bands when data spans typical YouTube lengths
  const fixedBands: Array<{ label: string; min: number; max: number }> = [
    { label: '< 40 ch', min: 0, max: 39 },
    { label: '40–55 ch', min: 40, max: 55 },
    { label: '56–70 ch', min: 56, max: 70 },
    { label: '71–85 ch', min: 71, max: 85 },
    { label: '86–100 ch', min: 86, max: 100 },
    { label: '101+ ch', min: 101, max: Infinity },
  ];

  const nonEmptyFixed = fixedBands
    .map((band) => ({
      band,
      items: points.filter((p) => p.length >= band.min && p.length <= band.max),
    }))
    .filter((entry) => entry.items.length > 0);

  const selected =
    nonEmptyFixed.length >= 2 || maxL - minL < 12
      ? nonEmptyFixed
      : (() => {
          // Fallback to 4 equal-width bands when all titles fall inside one narrow window
          const step = Math.max(1, (maxL - minL) / 4);
          return [0, 1, 2, 3]
            .map((i) => {
              const bMin = Math.floor(minL + i * step);
              const bMax = i === 3 ? maxL : Math.floor(minL + (i + 1) * step) - 1;
              return {
                band: { label: `${bMin}–${bMax} ch`, min: bMin, max: bMax },
                items: points.filter((p) => p.length >= bMin && p.length <= bMax),
              };
            })
            .filter((entry) => entry.items.length > 0);
        })();

  return selected.map(({ band, items }) => {
    const sortedOutcomes = items.map((p) => p.outcome).sort((a, b) => a - b);
    const meanOutcome =
      sortedOutcomes.reduce((acc, v) => acc + v, 0) / sortedOutcomes.length;
    return {
      label: band.label,
      minLen: band.min,
      maxLen: Number.isFinite(band.max) ? band.max : maxL,
      count: items.length,
      meanOutcome,
      medianOutcome: computeQuantileFromSorted(sortedOutcomes, 0.5),
      q1Outcome: computeQuantileFromSorted(sortedOutcomes, 0.25),
      q3Outcome: computeQuantileFromSorted(sortedOutcomes, 0.75),
    };
  });
}

export function formatOutcomeCompact(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(abs >= 100_000 ? 0 : 1)}K`;
  return value.toFixed(value % 1 === 0 ? 0 : 1);
}

export function analyzeOutcomeCorrelation(
  records: TitleRecord[],
  outcomeLabel = 'views',
): OutcomeCorrelationResult {
  const points: OutcomePoint[] = records
    .filter((r) => r.views !== undefined && Number.isFinite(r.views) && r.views >= 0)
    .map((r) => ({
      id: r.id,
      title: r.title,
      length: r.length,
      outcome: r.views as number,
      logOutcome: Math.log10((r.views as number) + 1),
    }));

  if (points.length < 3) {
    return {
      hasOutcomes: false,
      validCount: points.length,
      totalCount: records.length,
      outcomeLabel,
      points,
      pearson: null,
      pearsonLog: null,
      spearman: null,
      linearRegression: null,
      logRegression: null,
      buckets: buildLengthBuckets(points),
      interpretation:
        'At least 3 records with numeric outcome values (such as views or likes) are required to compute correlation and regression analysis.',
    };
  }

  const xs = points.map((p) => p.length);
  const ys = points.map((p) => p.outcome);
  const logYs = points.map((p) => p.logOutcome);

  const pearson = computePearsonStat(xs, ys);
  const pearsonLog = computePearsonStat(xs, logYs);
  const xRanks = computeAverageRanks(xs);
  const yRanks = computeAverageRanks(ys);
  const spearman = computePearsonStat(xRanks, yRanks);

  const linearRegression = computeOls(xs, ys);
  const logRegression = computeOls(xs, logYs);
  const buckets = buildLengthBuckets(points);

  let interpretation =
    'Correlation is inconclusive because title length or outcome variance is zero.';
  if (spearman && pearson) {
    const dir =
      spearman.coefficient > 0.05
        ? 'positive'
        : spearman.coefficient < -0.05
          ? 'negative'
          : 'flat';
    const pText =
      spearman.pValue < 0.0001 ? '< 0.0001' : spearman.pValue.toFixed(4);
    interpretation = `Spearman rank correlation between title length and ${outcomeLabel} is ${spearman.coefficient >= 0 ? '+' : ''}${spearman.coefficient.toFixed(3)} (${spearman.strength.toLowerCase()} ${dir} association, p = ${pText}); Pearson r = ${pearson.coefficient >= 0 ? '+' : ''}${pearson.coefficient.toFixed(3)}. Remember: observational correlation does not prove causation—topic, thumbnail, channel audience, and timing strongly influence ${outcomeLabel}.`;
  }

  return {
    hasOutcomes: true,
    validCount: points.length,
    totalCount: records.length,
    outcomeLabel,
    points,
    pearson,
    pearsonLog,
    spearman,
    linearRegression,
    logRegression,
    buckets,
    interpretation,
  };
}
