import { TitleRecord } from '../types/analysis';
import { computeQuantileFromSorted } from './titleAnalysis';
import { buildActiveStopWordSet, tokenizeTitle } from './keywordIntelligence';
import { runMannWhitneyUTest } from './twoSampleTests';

export interface KeywordNode {
  term: string;
  docCount: number;
  pct: number;
  medianOutcome: number | null;
}

export interface KeywordCoOccurrencePair {
  termA: string;
  termB: string;
  coCount: number;
  coPct: number;
  lift: number; // P(A&B) / (P(A)*P(B))
  jaccardPct: number;
  medianOutcome: number | null;
  outcomeCount: number;
}

export interface KeywordCoOccurrenceResult {
  totalTitles: number;
  hasOutcomes: boolean;
  nodes: KeywordNode[];
  pairs: KeywordCoOccurrencePair[];
}

/**
 * Computes keyword co-occurrence pairs and top network nodes from title records.
 */
export function computeKeywordCoOccurrence(
  records: TitleRecord[],
  customStopWords: string[] = [],
  disabledDefaultStopWords: string[] = [],
  maxNodes = 14,
  maxPairs = 36,
): KeywordCoOccurrenceResult {
  if (records.length < 2) {
    return { totalTitles: records.length, hasOutcomes: false, nodes: [], pairs: [] };
  }

  const stopWords = buildActiveStopWordSet(customStopWords, disabledDefaultStopWords);
  const hasOutcomes = records.some(
    (r) => typeof r.views === 'number' && Number.isFinite(r.views) && r.views >= 0,
  );

  const termDocs = new Map<string, { count: number; outcomes: number[] }>();
  const docTokenSets: Array<{ rec: TitleRecord; terms: string[] }> = [];

  for (const rec of records) {
    const uniq = new Set<string>();
    for (const tok of tokenizeTitle(rec.title)) {
      if (stopWords.has(tok) || [...tok].length < 3) continue;
      if (/^\d+$/.test(tok)) continue;
      uniq.add(tok);
    }
    if (uniq.size === 0) continue;
    const arr = Array.from(uniq);
    docTokenSets.push({ rec, terms: arr });
    for (const t of arr) {
      let entry = termDocs.get(t);
      if (!entry) {
        entry = { count: 0, outcomes: [] };
        termDocs.set(t, entry);
      }
      entry.count++;
      if (typeof rec.views === 'number' && Number.isFinite(rec.views) && rec.views >= 0) {
        entry.outcomes.push(rec.views);
      }
    }
  }

  const minDf = Math.max(2, Math.floor(records.length * 0.02));
  const topTerms = [...termDocs.entries()]
    .filter(([, info]) => info.count >= minDf)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, Math.max(maxNodes, 24));

  const topSet = new Set(topTerms.map(([t]) => t));
  const nodes: KeywordNode[] = topTerms.slice(0, maxNodes).map(([term, info]) => {
    const sortedOut = [...info.outcomes].sort((a, b) => a - b);
    return {
      term,
      docCount: info.count,
      pct: (info.count / records.length) * 100,
      medianOutcome:
        sortedOut.length > 0 ? computeQuantileFromSorted(sortedOut, 0.5) : null,
    };
  });

  const pairMap = new Map<
    string,
    { termA: string; termB: string; count: number; outcomes: number[] }
  >();

  for (const { rec, terms } of docTokenSets) {
    const filtered = terms.filter((t) => topSet.has(t)).sort();
    for (let i = 0; i < filtered.length; i++) {
      for (let j = i + 1; j < filtered.length; j++) {
        const key = `${filtered[i]}|||${filtered[j]}`;
        let p = pairMap.get(key);
        if (!p) {
          p = { termA: filtered[i], termB: filtered[j], count: 0, outcomes: [] };
          pairMap.set(key, p);
        }
        p.count++;
        if (typeof rec.views === 'number' && Number.isFinite(rec.views) && rec.views >= 0) {
          p.outcomes.push(rec.views);
        }
      }
    }
  }

  const n = records.length;
  const pairs: KeywordCoOccurrencePair[] = [...pairMap.values()]
    .filter((p) => p.count >= 2)
    .map((p) => {
      const countA = termDocs.get(p.termA)?.count ?? 1;
      const countB = termDocs.get(p.termB)?.count ?? 1;
      const pA = countA / n;
      const pB = countB / n;
      const pAB = p.count / n;
      const lift = pA * pB > 0 ? pAB / (pA * pB) : 1;
      const union = countA + countB - p.count;
      const jaccardPct = union > 0 ? (p.count / union) * 100 : 0;
      const sortedOut = [...p.outcomes].sort((a, b) => a - b);
      return {
        termA: p.termA,
        termB: p.termB,
        coCount: p.count,
        coPct: pAB * 100,
        lift,
        jaccardPct,
        medianOutcome:
          sortedOut.length > 0 ? computeQuantileFromSorted(sortedOut, 0.5) : null,
        outcomeCount: sortedOut.length,
      };
    })
    .sort((a, b) => b.coCount - a.coCount || b.lift - a.lift)
    .slice(0, maxPairs);

  return {
    totalTitles: records.length,
    hasOutcomes,
    nodes,
    pairs,
  };
}

// --- 2. High-Performing Underused Keyword Gap Finder ---

export interface UnderusedKeywordGap {
  term: string;
  isBigram: boolean;
  docCount: number;
  sharePct: number;
  medianOutcome: number | null;
  meanOutcome: number | null;
  liftPct: number | null; // vs dataset overall median outcome
  avgLength: number;
  opportunityScore: number;
  sampleTitle: string;
}

export interface KeywordGapResult {
  hasOutcomes: boolean;
  outcomeLabel: string;
  overallMedianOutcome: number | null;
  gaps: UnderusedKeywordGap[];
}

/**
 * Surfaces keywords and 2-word phrases that show strong observed outcomes (or concise structural fit
 * when outcomes are unavailable) while appearing in a small share of titles (<= 15%).
 */
export function findUnderusedKeywordGaps(
  records: TitleRecord[],
  outcomeLabel = 'views',
  customStopWords: string[] = [],
  disabledDefaultStopWords: string[] = [],
  limit = 15,
): KeywordGapResult {
  if (records.length < 4) {
    return { hasOutcomes: false, outcomeLabel, overallMedianOutcome: null, gaps: [] };
  }

  const stopWords = buildActiveStopWordSet(customStopWords, disabledDefaultStopWords);
  const allOutcomes = records
    .map((r) => r.views)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0)
    .sort((a, b) => a - b);
  const hasOutcomes = allOutcomes.length >= 4;
  const overallMedianOutcome = hasOutcomes
    ? computeQuantileFromSorted(allOutcomes, 0.5)
    : null;

  const map = new Map<
    string,
    {
      isBigram: boolean;
      count: number;
      lenSum: number;
      outcomes: number[];
      bestRec: TitleRecord;
    }
  >();

  for (const rec of records) {
    const tokens = tokenizeTitle(rec.title);
    const seen = new Set<string>();

    for (const tok of tokens) {
      if (stopWords.has(tok) || [...tok].length < 3 || /^\d+$/.test(tok)) continue;
      if (seen.has(tok)) continue;
      seen.add(tok);

      let e = map.get(tok);
      if (!e) {
        e = { isBigram: false, count: 0, lenSum: 0, outcomes: [], bestRec: rec };
        map.set(tok, e);
      }
      e.count++;
      e.lenSum += rec.length;
      if (typeof rec.views === 'number' && Number.isFinite(rec.views) && rec.views >= 0) {
        e.outcomes.push(rec.views);
        if (rec.views > (e.bestRec.views ?? -1)) e.bestRec = rec;
      }
    }

    for (let i = 0; i < tokens.length - 1; i++) {
      const a = tokens[i];
      const b = tokens[i + 1];
      if (stopWords.has(a) && stopWords.has(b)) continue;
      if ([...a].length < 2 || [...b].length < 2) continue;
      const bg = `${a} ${b}`;
      if (seen.has(bg)) continue;
      seen.add(bg);

      let e = map.get(bg);
      if (!e) {
        e = { isBigram: true, count: 0, lenSum: 0, outcomes: [], bestRec: rec };
        map.set(bg, e);
      }
      e.count++;
      e.lenSum += rec.length;
      if (typeof rec.views === 'number' && Number.isFinite(rec.views) && rec.views >= 0) {
        e.outcomes.push(rec.views);
        if (rec.views > (e.bestRec.views ?? -1)) e.bestRec = rec;
      }
    }
  }

  const maxUsageShare = 18; // Underused <= 18% of dataset
  const gaps: UnderusedKeywordGap[] = [];

  for (const [term, info] of map.entries()) {
    if (info.count < 2) continue;
    const sharePct = (info.count / records.length) * 100;
    if (sharePct > maxUsageShare) continue;

    const avgLength = info.lenSum / info.count;
    if (hasOutcomes && overallMedianOutcome && overallMedianOutcome > 0) {
      if (info.outcomes.length < 2) continue;
      const sorted = [...info.outcomes].sort((a, b) => a - b);
      const med = computeQuantileFromSorted(sorted, 0.5);
      const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
      const liftPct = ((med - overallMedianOutcome) / overallMedianOutcome) * 100;
      if (liftPct <= 5) continue;
      const rarityFactor = 1 + (maxUsageShare - sharePct) / maxUsageShare;
      const opportunityScore = liftPct * rarityFactor;
      gaps.push({
        term,
        isBigram: info.isBigram,
        docCount: info.count,
        sharePct,
        medianOutcome: med,
        meanOutcome: mean,
        liftPct,
        avgLength,
        opportunityScore,
        sampleTitle: info.bestRec.title,
      });
    } else {
      // Without outcomes, rank recurring niche bigrams/terms with strong specificity
      const specificityBonus = info.isBigram ? 1.5 : 1.0;
      const opportunityScore = info.count * specificityBonus * (20 - sharePct);
      gaps.push({
        term,
        isBigram: info.isBigram,
        docCount: info.count,
        sharePct,
        medianOutcome: null,
        meanOutcome: null,
        liftPct: null,
        avgLength,
        opportunityScore,
        sampleTitle: info.bestRec.title,
      });
    }
  }

  gaps.sort((a, b) => b.opportunityScore - a.opportunityScore);
  return {
    hasOutcomes,
    outcomeLabel,
    overallMedianOutcome,
    gaps: gaps.slice(0, limit),
  };
}

// --- 3. Keyword Seasonality (Month or Weekday) ---

export interface KeywordSeasonalityBucket {
  index: number;
  label: string;
  totalTitles: number;
  matchingTitles: number;
  sharePct: number;
  medianOutcome: number | null;
}

export interface KeywordSeasonalityResult {
  hasDates: boolean;
  mode: 'month' | 'weekday';
  term: string;
  totalDated: number;
  totalMatches: number;
  peakLabel: string | null;
  buckets: KeywordSeasonalityBucket[];
}

const MONTH_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function analyzeKeywordSeasonality(
  records: TitleRecord[],
  term: string,
  mode: 'month' | 'weekday' = 'month',
): KeywordSeasonalityResult {
  const cleanTerm = term.trim().toLowerCase();
  const labels = mode === 'month' ? MONTH_LABELS : WEEKDAY_LABELS;

  const dated = records
    .filter((r) => Boolean(r.publishedAt))
    .map((r) => ({ rec: r, ts: Date.parse(r.publishedAt as string) }))
    .filter((item) => Number.isFinite(item.ts));

  if (dated.length < 3) {
    return {
      hasDates: false,
      mode,
      term: cleanTerm,
      totalDated: dated.length,
      totalMatches: 0,
      peakLabel: null,
      buckets: [],
    };
  }

  const acc = labels.map(() => ({ total: 0, matches: 0, outcomes: [] as number[] }));

  for (const { rec, ts } of dated) {
    const d = new Date(ts);
    const idx =
      mode === 'month' ? d.getUTCMonth() : (d.getUTCDay() + 6) % 7;
    acc[idx].total++;
    const matched = cleanTerm
      ? tokenizeTitle(rec.title).includes(cleanTerm) ||
        rec.title.toLowerCase().includes(cleanTerm)
      : false;
    if (matched) {
      acc[idx].matches++;
      if (typeof rec.views === 'number' && Number.isFinite(rec.views) && rec.views >= 0) {
        acc[idx].outcomes.push(rec.views);
      }
    }
  }

  const buckets: KeywordSeasonalityBucket[] = labels.map((label, index) => {
    const b = acc[index];
    const sorted = [...b.outcomes].sort((aVal, bVal) => aVal - bVal);
    return {
      index,
      label,
      totalTitles: b.total,
      matchingTitles: b.matches,
      sharePct: b.total > 0 ? (b.matches / b.total) * 100 : 0,
      medianOutcome: sorted.length > 0 ? computeQuantileFromSorted(sorted, 0.5) : null,
    };
  });

  const nonZero = buckets.filter((b) => b.matchingTitles > 0);
  const peak =
    nonZero.length > 0
      ? [...nonZero].sort((a, b) => b.sharePct - a.sharePct || b.matchingTitles - a.matchingTitles)[0]
      : null;

  return {
    hasDates: true,
    mode,
    term: cleanTerm,
    totalDated: dated.length,
    totalMatches: buckets.reduce((s, b) => s + b.matchingTitles, 0),
    peakLabel: peak ? peak.label : null,
    buckets,
  };
}

// --- 4. Interactive Multi-Keyword Query & Test Builder ---

export interface MultiKeywordQuerySpec {
  includeAll: string[]; // AND terms
  includeAny: string[]; // OR terms (optional)
  excludeTerms: string[]; // NOT terms
  minLen?: number | null;
  maxLen?: number | null;
}

export interface MultiKeywordQueryResult {
  totalTitles: number;
  matchCount: number;
  matchSharePct: number;
  meanLength: number | null;
  medianLength: number | null;
  matchMedianOutcome: number | null;
  restMedianOutcome: number | null;
  outcomeLiftPct: number | null;
  outcomePValue: number | null;
  matchedRecords: TitleRecord[];
}

export function evaluateMultiKeywordQuery(
  records: TitleRecord[],
  spec: MultiKeywordQuerySpec,
): MultiKeywordQueryResult {
  const andTerms = spec.includeAll.map((t) => t.trim().toLowerCase()).filter(Boolean);
  const orTerms = spec.includeAny.map((t) => t.trim().toLowerCase()).filter(Boolean);
  const notTerms = spec.excludeTerms.map((t) => t.trim().toLowerCase()).filter(Boolean);

  const hasConstraint =
    andTerms.length > 0 ||
    orTerms.length > 0 ||
    notTerms.length > 0 ||
    (spec.minLen !== null && spec.minLen !== undefined) ||
    (spec.maxLen !== null && spec.maxLen !== undefined);

  const matched: TitleRecord[] = [];
  const rest: TitleRecord[] = [];

  for (const rec of records) {
    const lower = rec.title.toLowerCase();
    let ok = true;

    if (andTerms.length > 0 && !andTerms.every((t) => lower.includes(t))) ok = false;
    if (ok && orTerms.length > 0 && !orTerms.some((t) => lower.includes(t))) ok = false;
    if (ok && notTerms.some((t) => lower.includes(t))) ok = false;
    if (ok && spec.minLen !== null && spec.minLen !== undefined && rec.length < spec.minLen) {
      ok = false;
    }
    if (ok && spec.maxLen !== null && spec.maxLen !== undefined && rec.length > spec.maxLen) {
      ok = false;
    }

    if (hasConstraint && ok) matched.push(rec);
    else rest.push(rec);
  }

  const activeMatched = hasConstraint ? matched : [];
  const lens = activeMatched.map((r) => r.length).sort((a, b) => a - b);
  const meanLength =
    lens.length > 0 ? lens.reduce((s, v) => s + v, 0) / lens.length : null;
  const medianLength =
    lens.length > 0 ? computeQuantileFromSorted(lens, 0.5) : null;

  const matchOutcomes = activeMatched
    .map((r) => r.views)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0)
    .sort((a, b) => a - b);
  const restOutcomes = rest
    .map((r) => r.views)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0)
    .sort((a, b) => a - b);

  const matchMedianOutcome =
    matchOutcomes.length > 0 ? computeQuantileFromSorted(matchOutcomes, 0.5) : null;
  const restMedianOutcome =
    restOutcomes.length > 0 ? computeQuantileFromSorted(restOutcomes, 0.5) : null;

  const outcomeLiftPct =
    matchMedianOutcome !== null && restMedianOutcome !== null && restMedianOutcome > 0
      ? ((matchMedianOutcome - restMedianOutcome) / restMedianOutcome) * 100
      : null;

  const outcomePValue =
    matchOutcomes.length >= 3 && restOutcomes.length >= 3
      ? (runMannWhitneyUTest(matchOutcomes, restOutcomes)?.pValue ?? null)
      : null;

  return {
    totalTitles: records.length,
    matchCount: activeMatched.length,
    matchSharePct: records.length > 0 ? (activeMatched.length / records.length) * 100 : 0,
    meanLength,
    medianLength,
    matchMedianOutcome,
    restMedianOutcome,
    outcomeLiftPct,
    outcomePValue,
    matchedRecords: [...activeMatched]
      .sort((a, b) => (b.views ?? b.length) - (a.views ?? a.length))
      .slice(0, 40),
  };
}
