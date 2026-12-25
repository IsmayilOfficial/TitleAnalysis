import {
  KeywordDiffEntry,
  KeywordDiffResult,
  KeywordEntry,
  KeywordIntelligenceResult,
  NgramEntry,
  TitlePatternStat,
  TitleRecord,
  WordLengthBucket,
} from '../types/analysis';
import { computeQuantileFromSorted } from './titleAnalysis';
import { runMannWhitneyUTest } from './twoSampleTests';

export const DEFAULT_STOP_WORDS: string[] = [
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and',
  'any', 'are', 'as', 'at', 'be', 'because', 'been', 'before', 'being', 'below',
  'between', 'both', 'but', 'by', 'can', 'could', 'did', 'do', 'does', 'doing',
  'down', 'during', 'each', 'few', 'for', 'from', 'further', 'get', 'got', 'had',
  'has', 'have', 'having', 'he', 'her', 'here', 'hers', 'herself', 'him',
  'himself', 'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'itself',
  'just', 'like', 'me', 'more', 'most', 'my', 'myself', 'no', 'nor', 'not',
  'now', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'our', 'ours',
  'ourselves', 'out', 'over', 'own', 's', 'same', 'she', 'should', 'so', 'some',
  'such', 't', 'than', 'that', 'the', 'their', 'theirs', 'them', 'themselves',
  'then', 'there', 'these', 'they', 'this', 'those', 'through', 'to', 'too',
  'under', 'until', 'up', 'very', 'was', 'we', 'were', 'what', 'when', 'where',
  'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'you', 'your', 'yours',
  'yourself', 'yourselves',
  // Common Russian & multilingual stop words if Cyrillic datasets are loaded
  'и', 'в', 'во', 'не', 'что', 'он', 'на', 'я', 'с', 'со', 'как', 'а', 'то',
  'все', 'она', 'так', 'его', 'но', 'да', 'ты', 'к', 'у', 'же', 'вы', 'за',
  'бы', 'по', 'только', 'ее', 'мне', 'было', 'вот', 'от', 'меня', 'еще', 'нет',
  'о', 'из', 'ему', 'теперь', 'когда', 'даже', 'ну', 'вдруг', 'ли', 'если',
  'уже', 'или', 'ни', 'быть', 'был', 'него', 'до', 'вас', 'нибудь', 'опять',
];

export function tokenizeTitle(title: string): string[] {
  const matches = title.toLowerCase().match(/[\p{L}\p{N}]+/gu);
  return matches ?? [];
}

export function buildActiveStopWordSet(
  customStopWords: string[],
  disabledDefaultStopWords: string[],
): Set<string> {
  const disabled = new Set(disabledDefaultStopWords.map((w) => w.toLowerCase().trim()));
  const active = new Set<string>();
  for (const w of DEFAULT_STOP_WORDS) {
    if (!disabled.has(w)) active.add(w);
  }
  for (const w of customStopWords) {
    const clean = w.toLowerCase().trim();
    if (clean) active.add(clean);
  }
  return active;
}

export interface KeywordAnalysisOptions {
  minWordLength?: number;
  maxWordLength?: number;
  searchFilter?: string;
}

export function analyzeKeywordIntelligence(
  records: TitleRecord[],
  customStopWords: string[],
  disabledDefaultStopWords: string[],
  options?: KeywordAnalysisOptions,
): KeywordIntelligenceResult {
  const stopWords = buildActiveStopWordSet(customStopWords, disabledDefaultStopWords);
  const minLen = options?.minWordLength ?? 1;
  const maxLen = options?.maxWordLength ?? 40;
  const searchQuery = (options?.searchFilter ?? '').trim().toLowerCase();

  const targetRecords = searchQuery
    ? records.filter((r) => r.title.toLowerCase().includes(searchQuery))
    : records;

  const totalTitlesAnalyzed = targetRecords.length;

  const unigramStats = new Map<
    string,
    {
      count: number;
      docCount: number;
      lengthSum: number;
      outcomes: number[];
    }
  >();
  const bigramCounts = new Map<string, number>();
  const trigramCounts = new Map<string, number>();

  const wordLengthCounts = [0, 0, 0, 0, 0];
  let totalTokens = 0;

  // Pattern accumulators
  const patternDefs: Array<{
    id: string;
    label: string;
    description: string;
    match: (t: string) => boolean;
    count: number;
    lenSum: number;
    withOutcomes: number[];
    withoutOutcomes: number[];
  }> = [
    {
      id: 'numbers',
      label: 'Contains Numbers / Stats',
      description: 'Titles including digits (e.g., counts, rankings, prices)',
      match: (t) => /\d/.test(t),
      count: 0,
      lenSum: 0,
      withOutcomes: [],
      withoutOutcomes: [],
    },
    {
      id: 'question',
      label: 'Question Format (?)',
      description: 'Titles containing a question mark',
      match: (t) => t.includes('?'),
      count: 0,
      lenSum: 0,
      withOutcomes: [],
      withoutOutcomes: [],
    },
    {
      id: 'brackets',
      label: 'Brackets / Parentheses',
      description: 'Uses [], (), or 【】 for context tags or format qualifiers',
      match: (t) => /[[()\u3010\u3011]/.test(t),
      count: 0,
      lenSum: 0,
      withOutcomes: [],
      withoutOutcomes: [],
    },
    {
      id: 'divider',
      label: 'Split Structure (: | —)',
      description: 'Uses colon, pipe, or em-dash to separate hook and context',
      match: (t) => /[:|\u2014]|\s-\s/.test(t),
      count: 0,
      lenSum: 0,
      withOutcomes: [],
      withoutOutcomes: [],
    },
    {
      id: 'exclamation',
      label: 'Exclamation (!)',
      description: 'Titles containing an exclamation mark',
      match: (t) => t.includes('!'),
      count: 0,
      lenSum: 0,
      withOutcomes: [],
      withoutOutcomes: [],
    },
    {
      id: 'allcaps',
      label: 'ALL-CAPS Emphasis Word',
      description: 'Contains at least one 3+ letter uppercase word',
      match: (t) => /\b[\p{Lu}]{3,}\b/u.test(t),
      count: 0,
      lenSum: 0,
      withOutcomes: [],
      withoutOutcomes: [],
    },
    {
      id: 'year',
      label: 'Year Reference (20xx)',
      description: 'Mentions a 2000–2039 calendar year',
      match: (t) => /\b20[0-3]\d\b/.test(t),
      count: 0,
      lenSum: 0,
      withOutcomes: [],
      withoutOutcomes: [],
    },
  ];

  for (let i = 0; i < targetRecords.length; i++) {
    const rec = targetRecords[i];
    const tokens = tokenizeTitle(rec.title);
    const filteredTokens: string[] = [];
    const seenInTitle = new Set<string>();

    for (const tok of tokens) {
      const tokLen = [...tok].length;
      if (tokLen <= 2) wordLengthCounts[0]++;
      else if (tokLen <= 4) wordLengthCounts[1]++;
      else if (tokLen <= 6) wordLengthCounts[2]++;
      else if (tokLen <= 8) wordLengthCounts[3]++;
      else wordLengthCounts[4]++;

      totalTokens++;

      if (stopWords.has(tok)) continue;
      if (tokLen < minLen || tokLen > maxLen) continue;
      if (/^\d+$/.test(tok) && tokLen === 1) continue;

      filteredTokens.push(tok);

      let entry = unigramStats.get(tok);
      if (!entry) {
        entry = {
          count: 0,
          docCount: 0,
          lengthSum: 0,
          outcomes: [],
        };
        unigramStats.set(tok, entry);
      }
      entry.count++;
      if (!seenInTitle.has(tok)) {
        seenInTitle.add(tok);
        entry.docCount++;
        entry.lengthSum += rec.length;
        if (rec.views !== undefined && Number.isFinite(rec.views)) {
          entry.outcomes.push(rec.views);
        }
      }
    }

    // Bigrams & Trigrams over non-stopword sequential tokens (or clean raw tokens)
    const cleanSeq = tokens.filter((t) => [...t].length >= minLen && [...t].length <= maxLen);
    for (let j = 0; j < cleanSeq.length - 1; j++) {
      const a = cleanSeq[j];
      const b = cleanSeq[j + 1];
      if (!stopWords.has(a) || !stopWords.has(b)) {
        const bg = `${a} ${b}`;
        bigramCounts.set(bg, (bigramCounts.get(bg) ?? 0) + 1);
      }
      if (j < cleanSeq.length - 2) {
        const c = cleanSeq[j + 2];
        const nonStopCount =
          (stopWords.has(a) ? 0 : 1) +
          (stopWords.has(b) ? 0 : 1) +
          (stopWords.has(c) ? 0 : 1);
        if (nonStopCount >= 2) {
          const tg = `${a} ${b} ${c}`;
          trigramCounts.set(tg, (trigramCounts.get(tg) ?? 0) + 1);
        }
      }
    }

    const hasOutcome =
      rec.views !== undefined && Number.isFinite(rec.views) && rec.views >= 0;
    for (const pat of patternDefs) {
      if (pat.match(rec.title)) {
        pat.count++;
        pat.lenSum += rec.length;
        if (hasOutcome) pat.withOutcomes.push(rec.views as number);
      } else if (hasOutcome) {
        pat.withoutOutcomes.push(rec.views as number);
      }
    }
  }

  const unigrams: KeywordEntry[] = Array.from(unigramStats.entries())
    .map(([term, st]) => {
      let avgOutcome: number | null = null;
      let medianOutcome: number | null = null;
      if (st.outcomes.length > 0) {
        const sum = st.outcomes.reduce((acc, v) => acc + v, 0);
        avgOutcome = sum / st.outcomes.length;
        const sorted = [...st.outcomes].sort((a, b) => a - b);
        medianOutcome = computeQuantileFromSorted(sorted, 0.5);
      }
      return {
        term,
        count: st.count,
        documentCount: st.docCount,
        documentPct: totalTitlesAnalyzed > 0 ? (st.docCount / totalTitlesAnalyzed) * 100 : 0,
        avgTitleLength: st.docCount > 0 ? st.lengthSum / st.docCount : 0,
        avgOutcome,
        medianOutcome,
        outcomeCount: st.outcomes.length,
      };
    })
    .sort((a, b) => b.count - a.count || b.documentCount - a.documentCount)
    .slice(0, 120);

  const bigrams: NgramEntry[] = Array.from(bigramCounts.entries())
    .map(([phrase, count]) => ({
      phrase,
      count,
      pct: totalTitlesAnalyzed > 0 ? (count / totalTitlesAnalyzed) * 100 : 0,
    }))
    .filter((b) => b.count >= (totalTitlesAnalyzed > 25 ? 2 : 1))
    .sort((a, b) => b.count - a.count)
    .slice(0, 40);

  const trigrams: NgramEntry[] = Array.from(trigramCounts.entries())
    .map(([phrase, count]) => ({
      phrase,
      count,
      pct: totalTitlesAnalyzed > 0 ? (count / totalTitlesAnalyzed) * 100 : 0,
    }))
    .filter((t) => t.count >= (totalTitlesAnalyzed > 25 ? 2 : 1))
    .sort((a, b) => b.count - a.count)
    .slice(0, 30);

  const bucketMeta = [
    { label: '1–2 chars', minLen: 1, maxLen: 2 },
    { label: '3–4 chars', minLen: 3, maxLen: 4 },
    { label: '5–6 chars', minLen: 5, maxLen: 6 },
    { label: '7–8 chars', minLen: 7, maxLen: 8 },
    { label: '9+ chars', minLen: 9, maxLen: 99 },
  ];

  const wordLengthDistribution: WordLengthBucket[] = bucketMeta.map((b, idx) => ({
    ...b,
    count: wordLengthCounts[idx],
    pct: totalTokens > 0 ? (wordLengthCounts[idx] / totalTokens) * 100 : 0,
  }));

  const computeGroupOutcomeStats = (values: number[]) => {
    if (values.length === 0) {
      return { mean: null as number | null, median: null as number | null };
    }
    const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
    const sorted = [...values].sort((a, b) => a - b);
    const median = computeQuantileFromSorted(sorted, 0.5);
    return { mean, median };
  };

  const patterns: TitlePatternStat[] = patternDefs
    .map((p) => {
      const withStats = computeGroupOutcomeStats(p.withOutcomes);
      const withoutStats = computeGroupOutcomeStats(p.withoutOutcomes);
      const meanDiffPct =
        withStats.mean !== null && withoutStats.mean !== null && withoutStats.mean > 0
          ? ((withStats.mean - withoutStats.mean) / withoutStats.mean) * 100
          : null;
      const medianDiffPct =
        withStats.median !== null && withoutStats.median !== null && withoutStats.median > 0
          ? ((withStats.median - withoutStats.median) / withoutStats.median) * 100
          : null;
      const mwResult =
        p.withOutcomes.length >= 3 && p.withoutOutcomes.length >= 3
          ? runMannWhitneyUTest(p.withoutOutcomes, p.withOutcomes)
          : null;

      return {
        id: p.id,
        label: p.label,
        description: p.description,
        count: p.count,
        pct: totalTitlesAnalyzed > 0 ? (p.count / totalTitlesAnalyzed) * 100 : 0,
        meanLength: p.count > 0 ? p.lenSum / p.count : 0,
        withOutcomeCount: p.withOutcomes.length,
        withMeanOutcome: withStats.mean,
        withMedianOutcome: withStats.median,
        withoutMeanOutcome: withoutStats.mean,
        withoutMedianOutcome: withoutStats.median,
        meanDiffPct,
        medianDiffPct,
        outcomePValue: mwResult?.pValue ?? null,
      };
    })
    .sort((a, b) => b.count - a.count);

  return {
    totalTitlesAnalyzed,
    totalTokens,
    uniqueTokens: unigramStats.size,
    unigrams,
    bigrams,
    trigrams,
    wordLengthDistribution,
    patterns,
    activeStopWords: Array.from(stopWords).sort(),
  };
}

/**
 * Compares two keyword intelligence results to identify shared terms that
 * over-index in either dataset as well as terms unique to each dataset.
 */
export function compareKeywordSets(
  primary: KeywordIntelligenceResult,
  secondary: KeywordIntelligenceResult,
): KeywordDiffResult {
  const primaryMap = new Map<string, KeywordEntry>();
  const secondaryMap = new Map<string, KeywordEntry>();

  for (const item of primary.unigrams) primaryMap.set(item.term, item);
  for (const item of secondary.unigrams) secondaryMap.set(item.term, item);

  const shared: KeywordDiffEntry[] = [];
  const onlyInPrimary: KeywordEntry[] = [];
  const onlyInSecondary: KeywordEntry[] = [];

  for (const pItem of primary.unigrams) {
    const sItem = secondaryMap.get(pItem.term);
    if (sItem) {
      shared.push({
        term: pItem.term,
        primaryCount: pItem.documentCount,
        primaryPct: pItem.documentPct,
        secondaryCount: sItem.documentCount,
        secondaryPct: sItem.documentPct,
        deltaPct: pItem.documentPct - sItem.documentPct,
      });
    } else {
      onlyInPrimary.push(pItem);
    }
  }

  for (const sItem of secondary.unigrams) {
    if (!primaryMap.has(sItem.term)) {
      onlyInSecondary.push(sItem);
    }
  }

  shared.sort((a, b) => Math.abs(b.deltaPct) - Math.abs(a.deltaPct));

  const overIndexedPrimary = [...shared]
    .filter((d) => d.deltaPct > 0.05)
    .sort((a, b) => b.deltaPct - a.deltaPct);

  const overIndexedSecondary = [...shared]
    .filter((d) => d.deltaPct < -0.05)
    .sort((a, b) => a.deltaPct - b.deltaPct);

  return {
    shared,
    overIndexedPrimary,
    overIndexedSecondary,
    onlyInPrimary: onlyInPrimary.slice(0, 20),
    onlyInSecondary: onlyInSecondary.slice(0, 20),
  };
}
