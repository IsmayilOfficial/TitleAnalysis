import {
  BrandVoiceRules,
  FullStats,
  KeywordIntelligenceResult,
  TitleRecord,
  TitleScoringWeights,
} from '../types/analysis';
import { analyzeSingleTitle, getCodePointLength } from './titleAnalysis';
import { analyzeReadability, scoreTitleWithConfig } from './titleScoring';
import { findSimilarChannelTitles } from './titleSimilarity';
import { doesTitleMatchPattern } from './keywordIntelligence';
import { compareTopVsBottomPerformers } from './cohortAnalysis';

export interface RankedPatternProfile {
  id: string;
  label: string;
  shortLabel: string;
  hasOutcomeLift: boolean;
  medianDiffPct: number | null;
  cohortDeltaPp: number | null;
  prevalencePct: number;
  withOutcomeCount: number;
  isRecommended: boolean;
  summaryTag: string;
}

export interface GeneratedTitleVariation {
  id: string;
  title: string;
  angle: string;
  patternsUsed: string[];
  patternLabels: string[];
  rationale: string;
  charCount: number;
  inIqrRange: boolean;
  readabilityScore: number;
  intelligenceScore: number;
  maxOverlapPct: number;
  matchedKeywords: string[];
  matchedTopKeyword: string | null;
}

const PATTERN_SHORT_LABELS: Record<string, string> = {
  numbers: 'Numbers / Stats',
  question: 'Question (?)',
  brackets: 'Brackets () / []',
  divider: 'Divider (: | —)',
  exclamation: 'Exclamation (!)',
  allcaps: 'ALL-CAPS Word',
  year: 'Year (20xx)',
};

const ALL_PATTERN_IDS = [
  'numbers',
  'question',
  'brackets',
  'divider',
  'exclamation',
  'allcaps',
  'year',
] as const;

/**
 * Ranks the dataset's structural patterns by observed performance (median outcome lift
 * and Top 25% vs Bottom 25% prevalence shift when outcomes are available, or prevalence
 * when length-only).
 */
export function rankHighPerformingPatterns(
  keywordIntel: KeywordIntelligenceResult | null,
  records: TitleRecord[],
  outcomeLabel = 'views',
): RankedPatternProfile[] {
  const cohort = records.length >= 8 ? compareTopVsBottomPerformers(records, outcomeLabel) : null;
  const cohortMap = new Map<string, number>();
  if (cohort) {
    for (const pd of cohort.patternDeltas) {
      cohortMap.set(pd.id, pd.deltaPp);
    }
  }

  const profiles: RankedPatternProfile[] = ALL_PATTERN_IDS.map((id) => {
    const stat = keywordIntel?.patterns.find((p) => p.id === id);
    const hasOutcomeLift =
      stat !== undefined && stat.withOutcomeCount >= 2 && stat.medianDiffPct !== null;
    const medianDiffPct = hasOutcomeLift ? stat!.medianDiffPct : null;
    const cohortDeltaPp = cohortMap.has(id) ? cohortMap.get(id)! : null;
    const prevalencePct = stat?.pct ?? 0;

    let summaryTag: string;
    if (medianDiffPct !== null) {
      const sign = medianDiffPct >= 0 ? '+' : '';
      summaryTag = `${sign}${medianDiffPct.toFixed(0)}% med ${outcomeLabel}`;
    } else if (prevalencePct > 0) {
      summaryTag = `${prevalencePct.toFixed(0)}% share`;
    } else {
      summaryTag = 'Standard';
    }

    return {
      id,
      label: stat?.label ?? PATTERN_SHORT_LABELS[id] ?? id,
      shortLabel: PATTERN_SHORT_LABELS[id] ?? id,
      hasOutcomeLift,
      medianDiffPct,
      cohortDeltaPp,
      prevalencePct,
      withOutcomeCount: stat?.withOutcomeCount ?? 0,
      isRecommended: false,
      summaryTag,
    };
  });

  // Sort: outcome-lift patterns first (highest median diff), then prevalence
  profiles.sort((a, b) => {
    if (a.hasOutcomeLift && b.hasOutcomeLift) {
      const diffA = (a.medianDiffPct ?? 0) + (a.cohortDeltaPp ?? 0) * 0.5;
      const diffB = (b.medianDiffPct ?? 0) + (b.cohortDeltaPp ?? 0) * 0.5;
      return diffB - diffA;
    }
    if (a.hasOutcomeLift) return -1;
    if (b.hasOutcomeLift) return 1;
    return b.prevalencePct - a.prevalencePct;
  });

  // Mark top 3 (with positive lift when outcomes exist, else top 3 by share) as recommended
  let marked = 0;
  for (const p of profiles) {
    if (marked >= 3) break;
    if (p.hasOutcomeLift) {
      if ((p.medianDiffPct ?? 0) > 0 || marked === 0) {
        p.isRecommended = true;
        marked++;
      }
    } else {
      p.isRecommended = true;
      marked++;
    }
  }
  if (marked === 0 && profiles.length > 0) {
    profiles[0].isRecommended = true;
  }

  return profiles;
}

function cleanTopicPhrase(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/\s+/g, ' ')
    // Strip trailing repeated punctuation so templates never produce "??" or "!!"
    .replace(/[!?.:;,\u2014|-]+$/g, '')
    // Strip wrapping quotes
    .replace(/^["'\u201C\u201D]+|["'\u201C\u201D]+$/g, '')
    .trim();

  // Remove a trailing bracketed tag if present so we can re-frame cleanly when applying brackets
  if (!cleaned) return '';
  return cleaned;
}

function stripOuterBrackets(text: string): string {
  return text.replace(/\s*[([][^)\]]*[)\]]\s*$/g, '').trim() || text;
}

function extractLeadingNumber(text: string): string | null {
  const m = text.match(/^(?:top\s+|the\s+)?(\d{1,3})\b/i);
  return m ? m[1] : null;
}

function stripLeadingPrefix(text: string): string {
  return text
    .replace(/^(?:how to|why|the truth about|top\s+\d+|the\s+\d+|\d+)\s+/i, '')
    .trim() || text;
}

function capitalizeFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function emphasizeOneWord(text: string, powerWord: string): string {
  const words = text.split(/\s+/);
  // If already has an ALL-CAPS word of 3+ chars, keep it
  if (words.some((w) => /^[A-Z]{3,}$/.test(w.replace(/[^A-Za-z]/g, '')))) {
    return text;
  }
  // Pick a strong content word or prepend a punchy uppercase modifier
  const candidates = new Set([
    'stop',
    'best',
    'fast',
    'real',
    'full',
    'free',
    'never',
    'always',
    'ultimate',
    'proven',
    'secret',
    'simple',
    'exact',
    'guide',
    'tips',
    'mistakes',
    'truth',
  ]);
  const hitIdx = words.findIndex((w) => candidates.has(w.toLowerCase().replace(/[^a-z]/g, '')));
  if (hitIdx >= 0) {
    words[hitIdx] = words[hitIdx].toUpperCase();
    return words.join(' ');
  }
  return `${powerWord} ${text}`;
}

function fitToYoutubeLimit(title: string): string {
  const cleaned = title.replace(/\s+/g, ' ').trim();
  const cps = [...cleaned];
  if (cps.length <= 100) return cleaned;
  return cps.slice(0, 97).join('').replace(/\s+\S*$/, '').trim();
}

function pick<T>(arr: T[], seed: number, offset = 0): T {
  const idx = Math.abs(Math.floor(seed + offset)) % arr.length;
  return arr[idx];
}

function findTopMissingOutcomeKeyword(
  topicLower: string,
  keywordIntel: KeywordIntelligenceResult | null,
): { term: string; medianOutcome: number | null } | null {
  if (!keywordIntel || keywordIntel.unigrams.length === 0) return null;
  const withOutcomes = keywordIntel.unigrams
    .filter((u) => u.outcomeCount >= 2 && u.medianOutcome !== null && [...u.term].length >= 3)
    .sort((a, b) => (b.medianOutcome ?? 0) - (a.medianOutcome ?? 0));

  for (const u of withOutcomes) {
    if (!topicLower.includes(u.term.toLowerCase())) {
      return { term: u.term, medianOutcome: u.medianOutcome };
    }
  }

  const byFreq = keywordIntel.unigrams.find(
    (u) => [...u.term].length >= 3 && !topicLower.includes(u.term.toLowerCase()),
  );
  return byFreq ? { term: byFreq.term, medianOutcome: byFreq.medianOutcome } : null;
}

export interface GenerateVariationsOptions {
  baseInput: string;
  selectedPatternIds: string[];
  stats: FullStats | null;
  keywordIntel: KeywordIntelligenceResult | null;
  existingRecords: TitleRecord[];
  weights: TitleScoringWeights;
  outcomeLabel?: string;
  seed?: number;
  count?: number;
  brandVoice?: BrandVoiceRules;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function applyBrandVoiceRules(
  rawTitle: string,
  rules?: BrandVoiceRules,
): string | null {
  let out = rawTitle.replace(/\s+/g, ' ').trim();
  if (!out) return null;

  const maxLimit = rules
    ? Math.max(20, Math.min(100, Math.round(rules.maxChars || 100)))
    : 100;

  if (rules) {
    // 1. Strip exclamation marks when disallowed
    if (rules.avoidExclamation) {
      out = out.replace(/!+/g, '').replace(/\s+/g, ' ').trim();
    }

    // 2. Soften ALL-CAPS emphasis words (3+ uppercase letters) when disallowed
    if (rules.avoidAllCaps) {
      out = out.replace(/\b([A-Z]{3,})\b/g, (m) => m.charAt(0) + m.slice(1).toLowerCase());
    }

    // 3. Remove banned words/phrases (case-insensitive)
    for (const bannedRaw of rules.bannedWords) {
      const banned = bannedRaw.trim();
      if (!banned) continue;
      const re = new RegExp(`\\b${escapeRegex(banned)}\\b`, 'gi');
      out = out.replace(re, '').replace(/\s{2,}/g, ' ').trim();
    }
    // Clean dangling punctuation left after stripping banned words
    out = out.replace(/^[:|\-\u2014,\s]+|[:|\-\u2014,\s]+$/g, '').trim();
    if (!out) return null;

    // 4. Reserve room for channel suffix when specified
    const suffix = rules.channelSuffix.trim();
    const needsSuffix = Boolean(suffix && !out.toLowerCase().includes(suffix.toLowerCase()));
    const suffixReserve = needsSuffix ? [...` ${suffix}`].length : 0;
    const bodyMax = suffixReserve < maxLimit - 8 ? maxLimit - suffixReserve : maxLimit;

    // 5. Ensure required keyword is present if specified
    const req = rules.requiredKeyword.trim();
    if (req && !out.toLowerCase().includes(req.toLowerCase())) {
      const candidateWithReq = `${out} — ${req}`;
      if ([...candidateWithReq].length <= bodyMax) {
        out = candidateWithReq;
      } else {
        const prefix = `${req}: ${out}`;
        const trimmedPrefix = [...prefix];
        out =
          trimmedPrefix.length <= bodyMax
            ? prefix
            : trimmedPrefix.slice(0, bodyMax).join('').replace(/\s+\S*$/, '').trim() ||
              trimmedPrefix.slice(0, bodyMax).join('').trim();
      }
    }

    // 6. Clamp body to bodyMax before appending suffix so suffix is preserved
    const bodyCps = [...out];
    if (bodyCps.length > bodyMax) {
      out =
        bodyCps.slice(0, bodyMax).join('').replace(/\s+\S*$/, '').trim() ||
        bodyCps.slice(0, bodyMax).join('').trim();
      out = out.replace(/[:|\-\u2014,\s]+$/g, '').trim();
    }

    if (needsSuffix && suffixReserve < maxLimit - 8 && out) {
      out = `${out} ${suffix}`;
    }
  }

  // Final clamp to maxLimit (<= 100)
  const cps = [...out];
  if (cps.length > maxLimit) {
    out = cps.slice(0, maxLimit).join('').replace(/\s+\S*$/, '').trim();
    if (!out) {
      out = cps.slice(0, maxLimit).join('').trim();
    }
  }

  return out || null;
}

/**
 * Generates, validates, and scores deterministic title variations based on the
 * active dataset's highest-performing structural patterns and keyword signals.
 */
export function generatePatternTitleVariations(
  options: GenerateVariationsOptions,
): GeneratedTitleVariation[] {
  const {
    baseInput,
    selectedPatternIds,
    stats,
    keywordIntel,
    existingRecords,
    weights,
    outcomeLabel = 'views',
    seed = 0,
    count = 8,
    brandVoice,
  } = options;

  const topic = cleanTopicPhrase(baseInput);
  if (!topic) return [];

  const corePhrase = stripOuterBrackets(topic);
  const coreNoPrefix = stripLeadingPrefix(corePhrase);
  const existingNum = extractLeadingNumber(corePhrase);
  const currentYear = String(new Date().getFullYear());
  const rankedPatterns = rankHighPerformingPatterns(keywordIntel, existingRecords, outcomeLabel);
  const profileMap = new Map(rankedPatterns.map((p) => [p.id, p]));

  const activePatternIds =
    selectedPatternIds.length > 0
      ? selectedPatternIds.filter((id) => ALL_PATTERN_IDS.includes(id as typeof ALL_PATTERN_IDS[number]))
      : rankedPatterns.filter((p) => p.isRecommended).map((p) => p.id);

  const chosenIds = activePatternIds.length > 0 ? activePatternIds : ['numbers', 'brackets', 'divider'];
  const numPick = existingNum ?? pick(['5', '7', '10', '3', '9'], seed, 1);
  const bracketTag = pick(
    [`${currentYear} Guide`, 'Step-by-Step', 'Data Breakdown', 'Full Guide', 'What Works'],
    seed,
    2,
  );
  const dividerTail = pick(
    ['What Actually Works', 'Complete Breakdown', 'Lessons From Real Data', 'Key Takeaways'],
    seed,
    3,
  );
  const powerWord = pick(['PROVEN', 'FAST', 'EXACT', 'KEY'], seed, 4);
  const missingKw = findTopMissingOutcomeKeyword(topic.toLowerCase(), keywordIntel);

  const candidateSpecs: Array<{
    title: string;
    angle: string;
    patternHint: string[];
    rationale: string;
    matchedTopKeyword: string | null;
  }> = [];

  const pushPatternCandidate = (patternId: string, variantSeed: number) => {
    const prof = profileMap.get(patternId);
    const liftNote =
      prof?.medianDiffPct !== null && prof?.medianDiffPct !== undefined
        ? `${prof.medianDiffPct >= 0 ? '+' : ''}${prof.medianDiffPct.toFixed(1)}% median ${outcomeLabel} vs titles without this pattern`
        : prof && prof.prevalencePct > 0
          ? `present in ${prof.prevalencePct.toFixed(1)}% of dataset titles`
          : 'widely used structural format';

    switch (patternId) {
      case 'numbers': {
        const templates = [
          `${numPick} ${capitalizeFirst(coreNoPrefix)} Tips You Can Use Today`,
          `${numPick} Mistakes to Avoid With ${capitalizeFirst(coreNoPrefix)}`,
          `Top ${numPick} ${capitalizeFirst(coreNoPrefix)} Insights Explained`,
          `${numPick} Lessons From ${capitalizeFirst(coreNoPrefix)}`,
        ];
        candidateSpecs.push({
          title: fitToYoutubeLimit(pick(templates, variantSeed, 0)),
          angle: 'Numbered List',
          patternHint: ['numbers'],
          rationale: `Applies Numbers / Stats (${liftNote}).`,
          matchedTopKeyword: null,
        });
        break;
      }
      case 'question': {
        const templates = [
          `Why Does ${capitalizeFirst(coreNoPrefix)} Matter?`,
          `Is ${capitalizeFirst(coreNoPrefix)} Worth It? Here's the Truth`,
          `What Makes ${capitalizeFirst(coreNoPrefix)} Actually Work?`,
          `How Do You Master ${capitalizeFirst(coreNoPrefix)}?`,
        ];
        candidateSpecs.push({
          title: fitToYoutubeLimit(pick(templates, variantSeed, 1)),
          angle: 'Question Hook',
          patternHint: ['question'],
          rationale: `Applies Question Format (?) (${liftNote}).`,
          matchedTopKeyword: null,
        });
        break;
      }
      case 'brackets': {
        const templates = [
          `${capitalizeFirst(corePhrase)} (${bracketTag})`,
          `${capitalizeFirst(corePhrase)} [${bracketTag}]`,
          `${capitalizeFirst(coreNoPrefix)} Explained (No Fluff)`,
        ];
        candidateSpecs.push({
          title: fitToYoutubeLimit(pick(templates, variantSeed, 2)),
          angle: 'Context Tag',
          patternHint: ['brackets'],
          rationale: `Applies Brackets / Parentheses (${liftNote}).`,
          matchedTopKeyword: null,
        });
        break;
      }
      case 'divider': {
        const templates = [
          `${capitalizeFirst(corePhrase)}: ${dividerTail}`,
          `${capitalizeFirst(corePhrase)} | ${dividerTail}`,
          `${capitalizeFirst(coreNoPrefix)} — ${dividerTail}`,
        ];
        candidateSpecs.push({
          title: fitToYoutubeLimit(pick(templates, variantSeed, 3)),
          angle: 'Split Structure',
          patternHint: ['divider'],
          rationale: `Applies Split Structure (: | —) (${liftNote}).`,
          matchedTopKeyword: null,
        });
        break;
      }
      case 'exclamation': {
        const templates = [
          `Stop Getting ${capitalizeFirst(coreNoPrefix)} Wrong!`,
          `${capitalizeFirst(corePhrase)} — Don't Miss This!`,
          `The Simple Way to Nail ${capitalizeFirst(coreNoPrefix)}!`,
        ];
        candidateSpecs.push({
          title: fitToYoutubeLimit(pick(templates, variantSeed, 4)),
          angle: 'High-Energy',
          patternHint: ['exclamation'],
          rationale: `Applies Exclamation (!) (${liftNote}).`,
          matchedTopKeyword: null,
        });
        break;
      }
      case 'allcaps': {
        const emphasized = emphasizeOneWord(capitalizeFirst(corePhrase), powerWord);
        const templates = [
          emphasized,
          `${powerWord} Guide to ${capitalizeFirst(coreNoPrefix)}`,
          `The ${powerWord} Way to Approach ${capitalizeFirst(coreNoPrefix)}`,
        ];
        candidateSpecs.push({
          title: fitToYoutubeLimit(pick(templates, variantSeed, 5)),
          angle: 'Emphasis Word',
          patternHint: ['allcaps'],
          rationale: `Uses a single ALL-CAPS word for visual scannability (${liftNote}).`,
          matchedTopKeyword: null,
        });
        break;
      }
      case 'year': {
        const templates = [
          `${capitalizeFirst(coreNoPrefix)} in ${currentYear}`,
          `${capitalizeFirst(coreNoPrefix)}: What Changed in ${currentYear}`,
          `Complete ${capitalizeFirst(coreNoPrefix)} Guide for ${currentYear}`,
        ];
        candidateSpecs.push({
          title: fitToYoutubeLimit(pick(templates, variantSeed, 6)),
          angle: 'Freshness Cue',
          patternHint: ['year'],
          rationale: `Adds current year ${currentYear} for recency signaling (${liftNote}).`,
          matchedTopKeyword: null,
        });
        break;
      }
    }
  };

  // 1. One variation per selected high-performing pattern
  chosenIds.forEach((id, idx) => pushPatternCandidate(id, seed + idx));

  // 2. Top-2 Power Combo variations combining highest-ranked patterns
  const topA = chosenIds[0];
  const topB = chosenIds[1];
  if (topA && topB && topA !== topB) {
    const comboTemplates: string[] = [
      `${numPick} ${capitalizeFirst(coreNoPrefix)} Tips (${bracketTag})`,
      `${numPick} ${capitalizeFirst(coreNoPrefix)} Lessons: ${dividerTail}`,
      `Why ${capitalizeFirst(coreNoPrefix)} Works (${currentYear} Data)`,
      `${numPick} Ways to Improve ${capitalizeFirst(coreNoPrefix)}? Here's How`,
      `${powerWord} ${capitalizeFirst(coreNoPrefix)} Guide (${currentYear})`,
    ];
    candidateSpecs.push({
      title: fitToYoutubeLimit(pick(comboTemplates, seed, 2)),
      angle: 'Top-Pattern Combo',
      patternHint: [topA, topB],
      rationale: `Combines top performers: ${PATTERN_SHORT_LABELS[topA] ?? topA} + ${PATTERN_SHORT_LABELS[topB] ?? topB}.`,
      matchedTopKeyword: null,
    });
  }

  // 3. Concise IQR-targeted variation (aims for dataset median / tight mobile fit)
  const targetMedian = stats ? Math.round(stats.median) : 52;
  const conciseTitle = fitToYoutubeLimit(
    getCodePointLength(corePhrase) > targetMedian + 8
      ? [...corePhrase].slice(0, Math.max(24, targetMedian)).join('').replace(/\s+\S*$/, '')
      : `${capitalizeFirst(coreNoPrefix)} — ${pick(['Quick Guide', 'Explained', 'In Depth'], seed, 0)}`,
  );
  candidateSpecs.push({
    title: conciseTitle,
    angle: 'IQR Length Target',
    patternHint: [],
    rationale: stats
      ? `Calibrated near the dataset median (${targetMedian} chars; IQR ${Math.round(stats.q1)}–${Math.round(stats.q3)}).`
      : 'Tight, mobile-friendly framing under 60 characters.',
    matchedTopKeyword: null,
  });

  // 4. High-performing keyword infusion variation (when dataset has text keywords)
  if (missingKw) {
    const kwWord = capitalizeFirst(missingKw.term);
    const kwTemplates = [
      `${capitalizeFirst(coreNoPrefix)}: ${kwWord} Guide`,
      `${numPick} ${kwWord} Tips for ${capitalizeFirst(coreNoPrefix)}`,
      `${capitalizeFirst(coreNoPrefix)} (${kwWord} Edition)`,
    ];
    candidateSpecs.push({
      title: fitToYoutubeLimit(pick(kwTemplates, seed, 1)),
      angle: 'Keyword Infusion',
      patternHint: [],
      rationale: `Integrates dataset high-signal keyword "${missingKw.term}"${
        missingKw.medianOutcome !== null
          ? ` (median ${outcomeLabel}: ${Math.round(missingKw.medianOutcome).toLocaleString()})`
          : ''
      }.`,
      matchedTopKeyword: missingKw.term,
    });
  }

  // Deduplicate and score against active dataset
  const seen = new Set<string>([topic.toLowerCase()]);
  const results: GeneratedTitleVariation[] = [];

  for (let i = 0; i < candidateSpecs.length; i++) {
    const spec = candidateSpecs[i];
    const voiced = applyBrandVoiceRules(spec.title, brandVoice);
    if (!voiced) continue;
    const normalized = voiced.trim();
    const key = normalized.toLowerCase();
    if (!normalized || seen.has(key)) continue;
    seen.add(key);

    const analysis = analyzeSingleTitle(normalized, stats);
    const readability = analyzeReadability(normalized);
    const score = scoreTitleWithConfig(
      normalized,
      stats,
      keywordIntel,
      existingRecords,
      weights,
    );
    const similar = findSimilarChannelTitles(normalized, existingRecords, 1);

    const detectedPatterns = ALL_PATTERN_IDS.filter((pid) =>
      doesTitleMatchPattern(pid, normalized),
    );
    const finalPatterns =
      detectedPatterns.length > 0 ? detectedPatterns : spec.patternHint;

    const inIqrRange =
      stats !== null &&
      analysis.charCount >= Math.floor(stats.q1) &&
      analysis.charCount <= Math.ceil(stats.q3);

    results.push({
      id: `gen-${seed}-${i}`,
      title: normalized,
      angle: spec.angle,
      patternsUsed: finalPatterns,
      patternLabels: finalPatterns.map((pid) => PATTERN_SHORT_LABELS[pid] ?? pid),
      rationale: spec.rationale,
      charCount: analysis.charCount,
      inIqrRange,
      readabilityScore: readability.score,
      intelligenceScore: score.overallScore,
      maxOverlapPct: similar[0]?.similarityPct ?? 0,
      matchedKeywords: score.matchedKeywords,
      matchedTopKeyword: spec.matchedTopKeyword,
    });
  }

  return results
    .sort((a, b) => {
      if (b.intelligenceScore !== a.intelligenceScore) {
        return b.intelligenceScore - a.intelligenceScore;
      }
      return b.readabilityScore - a.readabilityScore;
    })
    .slice(0, count);
}
