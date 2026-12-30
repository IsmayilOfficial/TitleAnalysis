import { TitleRecord } from '../types/analysis';
import { computeQuantileFromSorted } from './titleAnalysis';
import { buildActiveStopWordSet, tokenizeTitle } from './keywordIntelligence';

// --- 1. Automatic Content Pillar Clustering (Keyword-Anchored TF-IDF Style) ---

export interface ContentPillar {
  id: string;
  label: string;
  anchorTerm: string;
  count: number;
  sharePct: number;
  meanLength: number;
  medianOutcome: number | null;
  meanOutcome: number | null;
  outcomeCount: number;
  topKeywords: string[];
  sampleTitles: TitleRecord[];
}

export interface ContentPillarsResult {
  totalTitles: number;
  clusteredCount: number;
  hasOutcomes: boolean;
  outcomeLabel: string;
  pillars: ContentPillar[];
}

/**
 * Groups titles into up to `maxPillars` interpretable content pillars based on
 * highest-coverage distinct keyword anchors, computing share, length, and outcome metrics.
 */
export function clusterTitlesIntoPillars(
  records: TitleRecord[],
  outcomeLabel = 'views',
  customStopWords: string[] = [],
  disabledDefaultStopWords: string[] = [],
  maxPillars = 6,
): ContentPillarsResult {
  if (records.length < 6) {
    return {
      totalTitles: records.length,
      clusteredCount: 0,
      hasOutcomes: false,
      outcomeLabel,
      pillars: [],
    };
  }

  const stopWords = buildActiveStopWordSet(customStopWords, disabledDefaultStopWords);
  const tokenized = records.map((rec) => {
    const terms = new Set<string>();
    for (const tok of tokenizeTitle(rec.title)) {
      if (stopWords.has(tok) || [...tok].length < 3) continue;
      if (/^\d+$/.test(tok)) continue;
      terms.add(tok);
    }
    return { rec, terms };
  });

  // Compute document frequency
  const df = new Map<string, number>();
  for (const row of tokenized) {
    for (const t of row.terms) {
      df.set(t, (df.get(t) ?? 0) + 1);
    }
  }

  const minDf = Math.max(2, Math.floor(records.length * 0.04));
  const candidateTerms = [...df.entries()]
    .filter(([, count]) => count >= minDf)
    .sort((a, b) => b[1] - a[1]);

  // Greedy exclusive anchor selection maximizing new title coverage
  const assigned = new Set<number>();
  const pillarsRaw: Array<{ anchor: string; items: Array<{ rec: TitleRecord; terms: Set<string> }> }> = [];

  for (const [term] of candidateTerms) {
    if (pillarsRaw.length >= maxPillars) break;
    const matched = tokenized.filter((row) => !assigned.has(row.rec.id) && row.terms.has(term));
    if (matched.length < Math.max(2, Math.floor(records.length * 0.03))) continue;
    for (const m of matched) assigned.add(m.rec.id);
    pillarsRaw.push({ anchor: term, items: matched });
  }

  const hasOutcomes = records.some(
    (r) => typeof r.views === 'number' && Number.isFinite(r.views) && r.views >= 0,
  );

  const pillars: ContentPillar[] = pillarsRaw.map(({ anchor, items }) => {
    const outcomes = items
      .map((x) => x.rec.views)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0)
      .sort((a, b) => a - b);

    const coTerms = new Map<string, number>();
    for (const row of items) {
      for (const t of row.terms) {
        if (t === anchor) continue;
        coTerms.set(t, (coTerms.get(t) ?? 0) + 1);
      }
    }
    const topKeywords = [...coTerms.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([t]) => t);

    const label = `${anchor.charAt(0).toUpperCase()}${anchor.slice(1)}`;
    const meanLength =
      items.reduce((sum, x) => sum + x.rec.length, 0) / items.length;

    const sortedSamples = [...items]
      .sort((a, b) => (b.rec.views ?? 0) - (a.rec.views ?? 0))
      .slice(0, 3)
      .map((x) => x.rec);

    return {
      id: `pillar-${anchor}`,
      label,
      anchorTerm: anchor,
      count: items.length,
      sharePct: (items.length / records.length) * 100,
      meanLength,
      medianOutcome: outcomes.length > 0 ? computeQuantileFromSorted(outcomes, 0.5) : null,
      meanOutcome:
        outcomes.length > 0 ? outcomes.reduce((a, b) => a + b, 0) / outcomes.length : null,
      outcomeCount: outcomes.length,
      topKeywords,
      sampleTitles: sortedSamples,
    };
  });

  // Sort pillars by median outcome descending if available, else count descending
  pillars.sort((a, b) => {
    if (hasOutcomes && a.medianOutcome !== null && b.medianOutcome !== null) {
      return b.medianOutcome - a.medianOutcome;
    }
    return b.count - a.count;
  });

  return {
    totalTitles: records.length,
    clusteredCount: assigned.size,
    hasOutcomes,
    outcomeLabel,
    pillars,
  };
}

// --- 2. Optimal Length Sweet-Spot Curve (Sliding Window + Bootstrap 95% CI) ---

export interface LengthSweetSpotPoint {
  centerLen: number;
  windowMin: number;
  windowMax: number;
  count: number;
  medianOutcome: number;
  ci95Low: number;
  ci95High: number;
}

export interface OptimalLengthCurveResult {
  outcomeLabel: string;
  windowWidth: number;
  totalWithOutcome: number;
  overallMedianOutcome: number;
  peakPoint: LengthSweetSpotPoint;
  points: LengthSweetSpotPoint[];
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function bootstrapMedianCi(values: number[], iterations = 200, seed = 42): [number, number] {
  if (values.length < 3) {
    const med = computeQuantileFromSorted([...values].sort((a, b) => a - b), 0.5);
    return [med, med];
  }
  const rng = mulberry32(seed);
  const n = values.length;
  const meds = new Array<number>(iterations);
  const sample = new Array<number>(n);

  for (let b = 0; b < iterations; b++) {
    for (let i = 0; i < n; i++) {
      sample[i] = values[Math.floor(rng() * n)];
    }
    sample.sort((x, y) => x - y);
    meds[b] = computeQuantileFromSorted(sample, 0.5);
  }
  meds.sort((x, y) => x - y);
  return [
    computeQuantileFromSorted(meds, 0.025),
    computeQuantileFromSorted(meds, 0.975),
  ];
}

export function computeOptimalLengthCurve(
  records: TitleRecord[],
  outcomeLabel = 'views',
  windowWidth = 14,
): OptimalLengthCurveResult | null {
  const valid = records.filter(
    (r) => typeof r.views === 'number' && Number.isFinite(r.views) && r.views >= 0,
  );
  if (valid.length < 10) return null;

  const lengths = valid.map((r) => r.length).sort((a, b) => a - b);
  const minLen = Math.floor(computeQuantileFromSorted(lengths, 0.05));
  const maxLen = Math.ceil(computeQuantileFromSorted(lengths, 0.95));
  if (maxLen - minLen < 6) return null;

  const half = windowWidth / 2;
  const step = Math.max(2, Math.round((maxLen - minLen) / 14));
  const minBinCount = Math.max(3, Math.floor(valid.length * 0.08));

  const points: LengthSweetSpotPoint[] = [];
  for (let center = minLen; center <= maxLen; center += step) {
    const wMin = Math.max(0, Math.round(center - half));
    const wMax = Math.round(center + half);
    const inWin = valid
      .filter((r) => r.length >= wMin && r.length <= wMax)
      .map((r) => r.views as number);
    if (inWin.length < minBinCount) continue;
    const sorted = [...inWin].sort((a, b) => a - b);
    const med = computeQuantileFromSorted(sorted, 0.5);
    const [ciLow, ciHigh] = bootstrapMedianCi(inWin, 160, 100 + center);
    points.push({
      centerLen: center,
      windowMin: wMin,
      windowMax: wMax,
      count: inWin.length,
      medianOutcome: med,
      ci95Low: ciLow,
      ci95High: ciHigh,
    });
  }

  if (points.length < 3) return null;

  const overallSorted = valid.map((r) => r.views as number).sort((a, b) => a - b);
  const peakPoint = [...points].sort((a, b) => b.medianOutcome - a.medianOutcome)[0];

  return {
    outcomeLabel,
    windowWidth,
    totalWithOutcome: valid.length,
    overallMedianOutcome: computeQuantileFromSorted(overallSorted, 0.5),
    peakPoint,
    points,
  };
}

// --- 3. Hook Archetype Breakdown (How-To, Listicle, Curiosity, Contrarian, etc.) ---

export interface HookArchetypeStat {
  id: string;
  label: string;
  description: string;
  count: number;
  sharePct: number;
  meanLength: number;
  medianOutcome: number | null;
  meanOutcome: number | null;
  liftVsRestPct: number | null;
  outcomeCount: number;
  sampleTitle: string | null;
}

export interface HookArchetypesResult {
  totalTitles: number;
  hasOutcomes: boolean;
  outcomeLabel: string;
  archetypes: HookArchetypeStat[];
}

const HOOK_DEFINITIONS: Array<{
  id: string;
  label: string;
  description: string;
  regex: RegExp;
}> = [
  {
    id: 'howto',
    label: 'How-To / Tutorial',
    description: 'Actionable instruction ("how to", "tutorial", "guide", "step by step")',
    regex: /\b(how to|tutorial|guide|step[- ]by[- ]step|explained|walkthrough|learn)\b/i,
  },
  {
    id: 'listicle',
    label: 'Listicle / Ranked',
    description: 'Enumerated points ("5 tips", "top 10", "7 mistakes", "3 ways")',
    regex: /\b(top\s+\d+|\d+\s+(?:\w+\s+){0,2}(tips|ways|tricks|mistakes|reasons|lessons|rules|hacks|steps|habits|laws|ideas|secrets))\b/i,
  },
  {
    id: 'curiosity',
    label: 'Curiosity / Question',
    description: 'Open-loop framing ("?", "why ", "what happens", "the truth", "actually")',
    regex: /(\?|\b(why|what happens|the truth|actually|secret|nobody tells|hidden)\b)/i,
  },
  {
    id: 'contrarian',
    label: 'Contrarian / Warning',
    description: 'Challenges norms ("stop ", "never ", "don\'t", "wrong", "mistake", "avoid", "dead")',
    regex: /\b(stop|never|don't|dont|wrong|mistake|mistakes|avoid|fail|worst|overrated|myth|dead)\b/i,
  },
  {
    id: 'comparison',
    label: 'Comparison / Versus',
    description: 'Direct contrast ("vs", "versus", "better than", "compared", "difference")',
    regex: /\b(vs\.?|versus|better than|compared|difference between|instead of)\b/i,
  },
  {
    id: 'urgency',
    label: 'Speed / Urgency',
    description: 'Time-bound payoff ("in X minutes", "fast", "quick", "today", "now", "before")',
    regex: /\b(in\s+\d+\s*(min|mins|minutes|sec|seconds|hours|days)|fast|quick|quickly|today|before you|right now)\b/i,
  },
  {
    id: 'story',
    label: 'Personal / Case Study',
    description: 'First-person journey ("I tried", "I built", "my ", "we ", "case study", "results")',
    regex: /\b(i tried|i built|i tested|i spent|i quit|my\s+\w+|we built|case study|what happened)\b/i,
  },
];

export function analyzeHookArchetypes(
  records: TitleRecord[],
  outcomeLabel = 'views',
): HookArchetypesResult {
  if (records.length === 0) {
    return {
      totalTitles: 0,
      hasOutcomes: false,
      outcomeLabel,
      archetypes: [],
    };
  }

  const hasOutcomes = records.some(
    (r) => typeof r.views === 'number' && Number.isFinite(r.views) && r.views >= 0,
  );

  const archetypes: HookArchetypeStat[] = HOOK_DEFINITIONS.map((def) => {
    const matched = records.filter((r) => def.regex.test(r.title));
    const rest = records.filter((r) => !def.regex.test(r.title));

    const matchedOut = matched
      .map((r) => r.views)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0)
      .sort((a, b) => a - b);

    const restOut = rest
      .map((r) => r.views)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0)
      .sort((a, b) => a - b);

    const medianOutcome =
      matchedOut.length > 0 ? computeQuantileFromSorted(matchedOut, 0.5) : null;
    const meanOutcome =
      matchedOut.length > 0
        ? matchedOut.reduce((a, b) => a + b, 0) / matchedOut.length
        : null;

    let liftVsRestPct: number | null = null;
    if (matchedOut.length >= 2 && restOut.length >= 2 && medianOutcome !== null) {
      const restMed = computeQuantileFromSorted(restOut, 0.5);
      if (restMed > 0) {
        liftVsRestPct = ((medianOutcome - restMed) / restMed) * 100;
      }
    }

    const bestSample = [...matched].sort((a, b) => (b.views ?? 0) - (a.views ?? 0))[0];

    return {
      id: def.id,
      label: def.label,
      description: def.description,
      count: matched.length,
      sharePct: (matched.length / records.length) * 100,
      meanLength:
        matched.length > 0
          ? matched.reduce((s, r) => s + r.length, 0) / matched.length
          : 0,
      medianOutcome,
      meanOutcome,
      liftVsRestPct,
      outcomeCount: matchedOut.length,
      sampleTitle: bestSample?.title ?? null,
    };
  });

  archetypes.sort((a, b) => {
    if (hasOutcomes && a.liftVsRestPct !== null && b.liftVsRestPct !== null) {
      return b.liftVsRestPct - a.liftVsRestPct;
    }
    if (hasOutcomes && a.liftVsRestPct !== null) return -1;
    if (hasOutcomes && b.liftVsRestPct !== null) return 1;
    return b.count - a.count;
  });

  return {
    totalTitles: records.length,
    hasOutcomes,
    outcomeLabel,
    archetypes,
  };
}
