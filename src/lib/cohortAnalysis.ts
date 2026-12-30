import { TitleRecord } from '../types/analysis';
import { computeQuantileFromSorted } from './titleAnalysis';
import { compareTwoSamples, TwoSampleComparisonResult } from './twoSampleTests';
import {
  buildActiveStopWordSet,
  doesTitleMatchPattern,
  tokenizeTitle,
} from './keywordIntelligence';

export interface SubgroupSliceFilter {
  keyword: string;
  patternId: string; // '' = all
  dateFrom: string; // 'YYYY-MM-DD' or ''
  dateTo: string; // 'YYYY-MM-DD' or ''
}

export function sliceDatasetRecords(
  records: TitleRecord[],
  filter: SubgroupSliceFilter,
): TitleRecord[] {
  const kw = filter.keyword.trim().toLowerCase();
  const pat = filter.patternId.trim();
  const fromTs = filter.dateFrom ? Date.parse(`${filter.dateFrom}T00:00:00Z`) : null;
  const toTs = filter.dateTo ? Date.parse(`${filter.dateTo}T23:59:59.999Z`) : null;

  return records.filter((rec) => {
    if (kw && !rec.title.toLowerCase().includes(kw)) return false;
    if (pat && !doesTitleMatchPattern(pat, rec.title)) return false;
    if ((fromTs !== null && Number.isFinite(fromTs)) || (toTs !== null && Number.isFinite(toTs))) {
      if (!rec.publishedAt) return false;
      const ts = Date.parse(rec.publishedAt);
      if (!Number.isFinite(ts)) return false;
      if (fromTs !== null && Number.isFinite(fromTs) && ts < fromTs) return false;
      if (toTs !== null && Number.isFinite(toTs) && ts > toTs) return false;
    }
    return true;
  });
}

// --- Top 25% vs Bottom 25% Performer Comparison ---

export interface CohortPatternDelta {
  id: string;
  label: string;
  topPct: number;
  bottomPct: number;
  deltaPp: number; // topPct - bottomPct
}

export interface CohortKeywordLift {
  term: string;
  topPct: number;
  bottomPct: number;
  deltaPp: number;
}

export interface QuartileCohortStats {
  count: number;
  outcomeMin: number;
  outcomeMax: number;
  outcomeMedian: number;
  outcomeMean: number;
  lengthMean: number;
  lengthMedian: number;
  wordCountMean: number;
  uppercaseSharePct: number;
}

export interface TopVsBottomComparison {
  outcomeLabel: string;
  totalWithOutcome: number;
  top: QuartileCohortStats;
  bottom: QuartileCohortStats;
  lengthTest: TwoSampleComparisonResult;
  patternDeltas: CohortPatternDelta[];
  topOverIndexedKeywords: CohortKeywordLift[];
  bottomOverIndexedKeywords: CohortKeywordLift[];
  sampleTopTitles: TitleRecord[];
  sampleBottomTitles: TitleRecord[];
}

const COHORT_PATTERNS: Array<{ id: string; label: string }> = [
  { id: 'numbers', label: 'Numbers / Stats' },
  { id: 'question', label: 'Question (?)' },
  { id: 'brackets', label: 'Brackets / ()' },
  { id: 'divider', label: 'Divider (: | —)' },
  { id: 'exclamation', label: 'Exclamation (!)' },
  { id: 'allcaps', label: 'ALL-CAPS Word' },
  { id: 'year', label: 'Year (20xx)' },
];

function computeUppercaseSharePct(title: string): number {
  let letters = 0;
  let upper = 0;
  for (const ch of title) {
    if (/\p{L}/u.test(ch)) {
      letters++;
      if (ch === ch.toUpperCase() && ch !== ch.toLowerCase()) upper++;
    }
  }
  return letters > 0 ? (upper / letters) * 100 : 0;
}

function summarizeCohort(items: TitleRecord[]): QuartileCohortStats {
  const outcomes = items.map((r) => r.views as number).sort((a, b) => a - b);
  const lengths = items.map((r) => r.length).sort((a, b) => a - b);
  const wordCounts = items.map((r) => (r.title.trim() ? r.title.trim().split(/\s+/).length : 0));
  const upperShares = items.map((r) => computeUppercaseSharePct(r.title));

  return {
    count: items.length,
    outcomeMin: outcomes[0],
    outcomeMax: outcomes[outcomes.length - 1],
    outcomeMedian: computeQuantileFromSorted(outcomes, 0.5),
    outcomeMean: outcomes.reduce((a, b) => a + b, 0) / outcomes.length,
    lengthMean: lengths.reduce((a, b) => a + b, 0) / lengths.length,
    lengthMedian: computeQuantileFromSorted(lengths, 0.5),
    wordCountMean: wordCounts.reduce((a, b) => a + b, 0) / wordCounts.length,
    uppercaseSharePct: upperShares.reduce((a, b) => a + b, 0) / upperShares.length,
  };
}

export function compareTopVsBottomPerformers(
  records: TitleRecord[],
  outcomeLabel = 'views',
  customStopWords: string[] = [],
  disabledDefaultStopWords: string[] = [],
): TopVsBottomComparison | null {
  const valid = records
    .filter((r) => typeof r.views === 'number' && Number.isFinite(r.views) && r.views >= 0)
    .sort((a, b) => (a.views as number) - (b.views as number));

  if (valid.length < 8) return null;

  const qSize = Math.max(2, Math.floor(valid.length * 0.25));
  const bottomItems = valid.slice(0, qSize);
  const topItems = valid.slice(valid.length - qSize).reverse();

  const stopWords = buildActiveStopWordSet(customStopWords, disabledDefaultStopWords);

  const countDocTerms = (items: TitleRecord[]) => {
    const map = new Map<string, number>();
    for (const r of items) {
      const seen = new Set<string>();
      for (const tok of tokenizeTitle(r.title)) {
        if (stopWords.has(tok) || [...tok].length < 2) continue;
        if (!seen.has(tok)) {
          seen.add(tok);
          map.set(tok, (map.get(tok) ?? 0) + 1);
        }
      }
    }
    return map;
  };

  const topTerms = countDocTerms(topItems);
  const bottomTerms = countDocTerms(bottomItems);
  const allTerms = new Set([...topTerms.keys(), ...bottomTerms.keys()]);
  const lifts: CohortKeywordLift[] = [];

  for (const term of allTerms) {
    const tc = topTerms.get(term) ?? 0;
    const bc = bottomTerms.get(term) ?? 0;
    if (tc + bc < 2) continue;
    const topPct = (tc / topItems.length) * 100;
    const bottomPct = (bc / bottomItems.length) * 100;
    lifts.push({
      term,
      topPct,
      bottomPct,
      deltaPp: topPct - bottomPct,
    });
  }

  const patternDeltas: CohortPatternDelta[] = COHORT_PATTERNS.map((pat) => {
    const topCount = topItems.filter((r) => doesTitleMatchPattern(pat.id, r.title)).length;
    const bottomCount = bottomItems.filter((r) => doesTitleMatchPattern(pat.id, r.title)).length;
    const topPct = (topCount / topItems.length) * 100;
    const bottomPct = (bottomCount / bottomItems.length) * 100;
    return {
      id: pat.id,
      label: pat.label,
      topPct,
      bottomPct,
      deltaPp: topPct - bottomPct,
    };
  }).sort((a, b) => Math.abs(b.deltaPp) - Math.abs(a.deltaPp));

  return {
    outcomeLabel,
    totalWithOutcome: valid.length,
    top: summarizeCohort(topItems),
    bottom: summarizeCohort(bottomItems),
    lengthTest: compareTwoSamples(
      'Bottom 25%',
      bottomItems.map((r) => r.length),
      'Top 25%',
      topItems.map((r) => r.length),
    ),
    patternDeltas,
    topOverIndexedKeywords: lifts
      .filter((l) => l.deltaPp > 0.5)
      .sort((a, b) => b.deltaPp - a.deltaPp)
      .slice(0, 8),
    bottomOverIndexedKeywords: lifts
      .filter((l) => l.deltaPp < -0.5)
      .sort((a, b) => a.deltaPp - b.deltaPp)
      .slice(0, 8),
    sampleTopTitles: topItems.slice(0, 5),
    sampleBottomTitles: bottomItems.slice(0, 5),
  };
}

// --- Feature Correlation Matrix (Length, Word Count, Structural Patterns, Optional Log Outcome) ---

export interface FeatureCorrelationFeature {
  id: string;
  label: string;
  shortLabel: string;
}

export interface FeatureCorrelationMatrixResult {
  n: number;
  method: 'pearson' | 'spearman';
  hasOutcome: boolean;
  outcomeLabel: string;
  features: FeatureCorrelationFeature[];
  matrix: Array<Array<number | null>>;
}

function assignRanks(values: number[]): number[] {
  const indexed = values.map((val, idx) => ({ val, idx })).sort((a, b) => a.val - b.val);
  const ranks = new Array<number>(values.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i + 1;
    while (j < indexed.length && indexed[j].val === indexed[i].val) j++;
    const avgRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) ranks[indexed[k].idx] = avgRank;
    i = j;
  }
  return ranks;
}

function pearsonPair(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 3) return null;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const mx = sumX / n;
  const my = sumY / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  const denom = Math.sqrt(dx * dy);
  if (denom < 1e-12) return null;
  return Math.max(-1, Math.min(1, num / denom));
}

export function computeFeatureCorrelationMatrix(
  records: TitleRecord[],
  outcomeLabel = 'views',
  method: 'pearson' | 'spearman' = 'spearman',
): FeatureCorrelationMatrixResult | null {
  if (records.length < 5) return null;

  const hasOutcome =
    records.filter((r) => typeof r.views === 'number' && Number.isFinite(r.views) && r.views >= 0)
      .length >= 5;
  const activeRecords = hasOutcome
    ? records.filter((r) => typeof r.views === 'number' && Number.isFinite(r.views) && r.views >= 0)
    : records;

  const features: FeatureCorrelationFeature[] = [
    { id: 'length', label: 'Character Length', shortLabel: 'Chars' },
    { id: 'words', label: 'Word Count', shortLabel: 'Words' },
    { id: 'upperPct', label: 'Uppercase %', shortLabel: 'Upper%' },
    { id: 'numbers', label: 'Has Numbers', shortLabel: 'Num' },
    { id: 'question', label: 'Question (?)', shortLabel: '?' },
    { id: 'brackets', label: 'Brackets ()/[]', shortLabel: '[]()' },
    { id: 'divider', label: 'Divider (: | —)', shortLabel: 'Div' },
    { id: 'allcaps', label: 'ALL-CAPS Word', shortLabel: 'CAPS' },
  ];
  if (hasOutcome) {
    features.push({
      id: 'outcome',
      label: `log10(${outcomeLabel})`,
      shortLabel: outcomeLabel.slice(0, 6),
    });
  }

  const rawCols: number[][] = features.map(() => []);
  for (const rec of activeRecords) {
    const words = rec.title.trim() ? rec.title.trim().split(/\s+/).length : 0;
    rawCols[0].push(rec.length);
    rawCols[1].push(words);
    rawCols[2].push(computeUppercaseSharePct(rec.title));
    rawCols[3].push(doesTitleMatchPattern('numbers', rec.title) ? 1 : 0);
    rawCols[4].push(doesTitleMatchPattern('question', rec.title) ? 1 : 0);
    rawCols[5].push(doesTitleMatchPattern('brackets', rec.title) ? 1 : 0);
    rawCols[6].push(doesTitleMatchPattern('divider', rec.title) ? 1 : 0);
    rawCols[7].push(doesTitleMatchPattern('allcaps', rec.title) ? 1 : 0);
    if (hasOutcome) {
      rawCols[8].push(Math.log10((rec.views as number) + 1));
    }
  }

  const preparedCols = method === 'spearman' ? rawCols.map(assignRanks) : rawCols;
  const k = features.length;
  const matrix: Array<Array<number | null>> = Array.from({ length: k }, (_, i) =>
    Array.from({ length: k }, (_, j) => {
      if (i === j) return 1;
      return pearsonPair(preparedCols[i], preparedCols[j]);
    }),
  );

  return {
    n: activeRecords.length,
    method,
    hasOutcome,
    outcomeLabel,
    features,
    matrix,
  };
}

// --- Outcome Concentration (Pareto Curve & Gini Coefficient) ---

export interface ParetoCurvePoint {
  pctTitles: number; // 0..100
  pctOutcome: number; // 0..100
  cumulativeOutcome: number;
  rank: number;
}

export interface OutcomeParetoResult {
  outcomeLabel: string;
  count: number;
  totalOutcome: number;
  gini: number; // 0 (uniform) .. 1 (maximally concentrated)
  top10SharePct: number;
  top20SharePct: number;
  top50SharePct: number;
  points: ParetoCurvePoint[];
  topRecords: TitleRecord[];
}

export function computeOutcomePareto(
  records: TitleRecord[],
  outcomeLabel = 'views',
): OutcomeParetoResult | null {
  const valid = records
    .filter((r) => typeof r.views === 'number' && Number.isFinite(r.views) && r.views >= 0)
    .sort((a, b) => (b.views as number) - (a.views as number));

  const n = valid.length;
  if (n < 3) return null;

  const totalOutcome = valid.reduce((sum, r) => sum + (r.views as number), 0);
  if (totalOutcome <= 0) return null;

  // Compute Gini from ascending sorted values: G = (2*sum(i*y_i))/(n*sum(y)) - (n+1)/n
  let weightedAscSum = 0;
  for (let i = 0; i < n; i++) {
    const valAsc = valid[n - 1 - i].views as number;
    weightedAscSum += (i + 1) * valAsc;
  }
  const gini = Math.max(0, Math.min(1, (2 * weightedAscSum) / (n * totalOutcome) - (n + 1) / n));

  const shareForTopPct = (fraction: number): number => {
    const k = Math.max(1, Math.round(n * fraction));
    let s = 0;
    for (let i = 0; i < Math.min(n, k); i++) s += valid[i].views as number;
    return (s / totalOutcome) * 100;
  };

  // Build cumulative curve (sampled up to 100 points + exact origin & endpoint)
  const points: ParetoCurvePoint[] = [
    { pctTitles: 0, pctOutcome: 0, cumulativeOutcome: 0, rank: 0 },
  ];
  const step = Math.max(1, Math.ceil(n / 100));
  let running = 0;
  for (let i = 0; i < n; i++) {
    running += valid[i].views as number;
    const isLast = i === n - 1;
    if (i % step === 0 || isLast) {
      points.push({
        pctTitles: ((i + 1) / n) * 100,
        pctOutcome: (running / totalOutcome) * 100,
        cumulativeOutcome: running,
        rank: i + 1,
      });
    }
  }

  return {
    outcomeLabel,
    count: n,
    totalOutcome,
    gini,
    top10SharePct: shareForTopPct(0.1),
    top20SharePct: shareForTopPct(0.2),
    top50SharePct: shareForTopPct(0.5),
    points,
    topRecords: valid.slice(0, 5),
  };
}
