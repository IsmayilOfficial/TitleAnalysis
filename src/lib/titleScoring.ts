import {
  FullStats,
  KeywordIntelligenceResult,
  ReadabilityAnalysis,
  TitleRecord,
  TitleScoreBreakdown,
  TitleScoreCriterion,
  TitleScoringWeights,
} from '../types/analysis';
import { computeQuantileFromSorted, getCodePointLength } from './titleAnalysis';
import { tokenizeTitle } from './keywordIntelligence';

function countSyllablesInWord(rawWord: string): number {
  const cleaned = rawWord.toLowerCase().replace(/[^\p{L}]/gu, '');
  if (!cleaned) return 1;
  if (cleaned.length <= 3) return 1;

  // Latin vowel groups + silent trailing 'e'
  const latinMatches = cleaned.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').match(/[aeiouy]{1,2}/g);
  if (latinMatches && latinMatches.length > 0) {
    return Math.max(1, latinMatches.length);
  }

  // Fallback for Cyrillic / Unicode vowel clusters
  const unicodeVowels = cleaned.match(/[аеёиоуыэюяaeiouy]/giu);
  if (unicodeVowels && unicodeVowels.length > 0) {
    return Math.max(1, unicodeVowels.length);
  }
  return Math.max(1, Math.round(cleaned.length / 3));
}

export function analyzeReadability(title: string): ReadabilityAnalysis {
  const trimmed = title.trim();
  if (!trimmed) {
    return {
      score: 0,
      band: 'Very Easy',
      avgSyllablesPerWord: 0,
      totalSyllables: 0,
      lexicalDiversity: 0,
      uppercaseRatio: 0,
      punctuationCount: 0,
      hasNumbers: false,
      hasQuestion: false,
      hasBrackets: false,
    };
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  let totalSyllables = 0;
  for (const w of words) {
    totalSyllables += countSyllablesInWord(w);
  }

  const avgSyllablesPerWord = wordCount > 0 ? totalSyllables / wordCount : 0;

  // Flesch Reading Ease adapted for single-sentence headlines (ASL = wordCount clamped to typical headline length)
  const effectiveAsl = Math.min(20, wordCount);
  const rawFlesch =
    206.835 - 1.015 * effectiveAsl - 84.6 * Math.max(1, avgSyllablesPerWord);

  const letters = trimmed.match(/\p{L}/gu) ?? [];
  const upperLetters = trimmed.match(/\p{Lu}/gu) ?? [];
  const uppercaseRatio = letters.length > 0 ? upperLetters.length / letters.length : 0;
  const punctuationCount = (trimmed.match(/[!?.,:;—\-|()[\]]/g) ?? []).length;

  // Light clutter adjustment for extreme ALL-CAPS shouting or excessive punctuation
  let penalty = 0;
  if (uppercaseRatio > 0.45) penalty += (uppercaseRatio - 0.45) * 35;
  if (punctuationCount > 5) penalty += (punctuationCount - 5) * 4;

  const score = Math.max(0, Math.min(100, Math.round(rawFlesch - penalty)));

  let band: ReadabilityAnalysis['band'] = 'Clear & Scannable';
  if (score >= 75) band = 'Very Easy';
  else if (score >= 55) band = 'Clear & Scannable';
  else if (score >= 35) band = 'Moderate';
  else band = 'Dense';

  const normalizedTokens = tokenizeTitle(trimmed);
  const uniqueTokens = new Set(normalizedTokens);
  const lexicalDiversity =
    normalizedTokens.length > 0 ? uniqueTokens.size / normalizedTokens.length : 0;

  return {
    score,
    band,
    avgSyllablesPerWord,
    totalSyllables,
    lexicalDiversity,
    uppercaseRatio,
    punctuationCount,
    hasNumbers: /\d/.test(trimmed),
    hasQuestion: trimmed.includes('?'),
    hasBrackets: /[[()\u3010\u3011]/.test(trimmed),
  };
}

export function scoreTitleWithConfig(
  title: string,
  stats: FullStats | null,
  keywordIntel: KeywordIntelligenceResult | null,
  records: TitleRecord[],
  weights: TitleScoringWeights,
): TitleScoreBreakdown {
  const trimmed = title.trim();
  const charCount = getCodePointLength(trimmed);
  const readability = analyzeReadability(trimmed);

  const recommendedRange = stats
    ? {
        min: Math.round(stats.q1),
        max: Math.round(stats.q3),
        median: Math.round(stats.median),
      }
    : null;

  // Check if dataset carries real outcome metrics (e.g., views)
  const outcomeRecords = records.filter(
    (r) => r.views !== undefined && Number.isFinite(r.views),
  );
  const hasOutcomeReference = outcomeRecords.length >= 10;

  if (charCount === 0) {
    return {
      overallScore: 0,
      recommendedRange,
      criteria: [],
      matchedKeywords: [],
      suggestions: ['Enter a draft title above to run transparent multi-factor scoring.'],
      hasOutcomeReference,
    };
  }

  // 1. Length Suitability (0–100 based on distance from active dataset IQR [Q1..Q3])
  let lengthScore = 50;
  let lengthExplanation = 'No active dataset loaded for length comparison.';
  if (stats) {
    if (charCount >= stats.q1 && charCount <= stats.q3) {
      const halfIqr = Math.max(1, stats.iqr / 2);
      const distMedian = Math.abs(charCount - stats.median);
      lengthScore = Math.round(100 - (distMedian / halfIqr) * 12);
      lengthExplanation = `Inside dataset middle 50% band (${Math.round(stats.q1)}–${Math.round(stats.q3)} chars, median ${stats.median.toFixed(0)}).`;
    } else {
      const distOutside =
        charCount < stats.q1 ? stats.q1 - charCount : charCount - stats.q3;
      const scale = Math.max(10, stats.std || 20);
      lengthScore = Math.max(10, Math.round(86 - (distOutside / scale) * 45));
      lengthExplanation =
        charCount < stats.q1
          ? `${Math.round(distOutside)} chars below dataset Q1 (${Math.round(stats.q1)} chars).`
          : `${Math.round(distOutside)} chars above dataset Q3 (${Math.round(stats.q3)} chars).`;
    }
  }

  // 2. Readability (0–100)
  const readabilityScore = readability.score;
  const readabilityExplanation = `${readability.band} (${readability.avgSyllablesPerWord.toFixed(1)} avg syllables/word, ${Math.round(readability.uppercaseRatio * 100)}% uppercase).`;

  // 3. Keyword Relevance (0–100)
  const draftTokens = tokenizeTitle(trimmed);
  const draftTokenSet = new Set(draftTokens);
  const matchedKeywords: string[] = [];
  let keywordScore = 50;
  let keywordExplanation =
    'Active dataset has no text records (length-only baseline); neutral baseline applied.';

  if (keywordIntel && keywordIntel.totalTitlesAnalyzed > 0 && keywordIntel.unigrams.length > 0) {
    const topTerms = keywordIntel.unigrams.slice(0, 35);
    const topTermSet = new Set(topTerms.map((u) => u.term));
    for (const tok of draftTokenSet) {
      if (topTermSet.has(tok)) matchedKeywords.push(tok);
    }

    // Score based on overlap with top dataset vocabulary + non-stopword density
    const coverageBonus = Math.min(60, matchedKeywords.length * 22);
    const contentWordRatio =
      draftTokens.length > 0
        ? draftTokens.filter((t) => !keywordIntel.activeStopWords.includes(t)).length /
          draftTokens.length
        : 0;
    keywordScore = Math.min(100, Math.round(30 + coverageBonus + contentWordRatio * 20));
    keywordExplanation =
      matchedKeywords.length > 0
        ? `Matches ${matchedKeywords.length} recurring dataset term(s): ${matchedKeywords.slice(0, 4).join(', ')}.`
        : 'Uses unique vocabulary outside top recurring dataset keywords.';
  }

  // 4. Structural Diversity (0–100)
  const wordCount = draftTokens.length;
  const wordCountScore =
    wordCount >= 4 && wordCount <= 13
      ? 100
      : wordCount < 4
        ? Math.max(25, wordCount * 24)
        : Math.max(30, 100 - (wordCount - 13) * 8);
  const diversityPart = readability.lexicalDiversity * 100;
  const structuralScore = Math.round(wordCountScore * 0.45 + diversityPart * 0.55);
  const structuralExplanation = `${wordCount} words with ${Math.round(readability.lexicalDiversity * 100)}% unique vocabulary ratio.`;

  // 5. Reference Outcome Similarity (ONLY if real outcome column exists)
  let outcomeScore: number | null = null;
  let outcomeExplanation =
    'Inactive: requires a numeric outcome column (e.g. views) in the active CSV.';
  if (hasOutcomeReference) {
    const sortedByOutcome = [...outcomeRecords].sort(
      (a, b) => (b.views ?? 0) - (a.views ?? 0),
    );
    const topSliceCount = Math.max(5, Math.ceil(sortedByOutcome.length * 0.25));
    const topLengths = sortedByOutcome
      .slice(0, topSliceCount)
      .map((r) => r.length)
      .sort((a, b) => a - b);
    const topQ1 = computeQuantileFromSorted(topLengths, 0.25);
    const topQ3 = computeQuantileFromSorted(topLengths, 0.75);
    const topMed = computeQuantileFromSorted(topLengths, 0.5);

    if (charCount >= topQ1 && charCount <= topQ3) {
      outcomeScore = 95;
    } else {
      const dist = charCount < topQ1 ? topQ1 - charCount : charCount - topQ3;
      outcomeScore = Math.max(20, Math.round(90 - dist * 1.4));
    }
    outcomeExplanation = `Compared to top-25% ${outcomeRecords.length}-row outcome subset (IQR ${Math.round(topQ1)}–${Math.round(topQ3)} chars, median ${Math.round(topMed)}).`;
  }

  // Normalize weights across active criteria
  const rawCriteria: Array<{
    id: keyof TitleScoringWeights;
    label: string;
    rawScore: number | null;
    weight: number;
    explanation: string;
    active: boolean;
  }> = [
    {
      id: 'lengthSuitability',
      label: 'Length Suitability',
      rawScore: lengthScore,
      weight: Math.max(0, weights.lengthSuitability),
      explanation: lengthExplanation,
      active: true,
    },
    {
      id: 'readability',
      label: 'Readability & Clarity',
      rawScore: readabilityScore,
      weight: Math.max(0, weights.readability),
      explanation: readabilityExplanation,
      active: true,
    },
    {
      id: 'keywordRelevance',
      label: 'Keyword Alignment',
      rawScore: keywordScore,
      weight: Math.max(0, weights.keywordRelevance),
      explanation: keywordExplanation,
      active: true,
    },
    {
      id: 'structuralDiversity',
      label: 'Structural Diversity',
      rawScore: structuralScore,
      weight: Math.max(0, weights.structuralDiversity),
      explanation: structuralExplanation,
      active: true,
    },
    {
      id: 'referenceSimilarity',
      label: 'Top-Outcome Length Similarity',
      rawScore: outcomeScore,
      weight: hasOutcomeReference ? Math.max(0, weights.referenceSimilarity) : 0,
      explanation: outcomeExplanation,
      active: hasOutcomeReference,
    },
  ];

  const activeWeightSum = rawCriteria.reduce(
    (acc, c) => acc + (c.active ? c.weight : 0),
    0,
  );

  let overallWeighted = 0;
  const criteria: TitleScoreCriterion[] = rawCriteria.map((c) => {
    const normalizedWeightPct =
      c.active && activeWeightSum > 0 ? (c.weight / activeWeightSum) * 100 : 0;
    const weightedPoints =
      c.active && c.rawScore !== null
        ? (c.rawScore * normalizedWeightPct) / 100
        : 0;
    overallWeighted += weightedPoints;
    return {
      id: c.id,
      label: c.label,
      rawScore: c.rawScore,
      weightPct: normalizedWeightPct,
      weightedPoints,
      explanation: c.explanation,
      active: c.active,
    };
  });

  const overallScore = Math.max(0, Math.min(100, Math.round(overallWeighted)));

  const suggestions: string[] = [];
  if (stats && charCount < stats.q1) {
    suggestions.push(
      `Consider adding ${Math.round(stats.q1 - charCount)}+ characters of descriptive context to enter the dataset's Q1–Q3 band (${Math.round(stats.q1)}–${Math.round(stats.q3)} chars).`,
    );
  } else if (stats && charCount > stats.q3) {
    suggestions.push(
      `This draft sits above the 75th percentile (${Math.round(stats.q3)} chars); tightening by ~${Math.round(charCount - stats.q3)} chars aligns closer with the core distribution.`,
    );
  }
  if (readability.uppercaseRatio > 0.4) {
    suggestions.push(
      'High uppercase letter share detected; reserving ALL-CAPS for at most 1–2 emphasis words improves scannability.',
    );
  }
  if (readability.lexicalDiversity < 0.75 && wordCount >= 5) {
    suggestions.push(
      'Repeated words detected; replacing duplicate filler words increases lexical diversity.',
    );
  }
  if (suggestions.length === 0) {
    suggestions.push(
      'Balanced length, vocabulary diversity, and scannability relative to your active dataset.',
    );
  }

  return {
    overallScore,
    recommendedRange,
    criteria,
    matchedKeywords,
    suggestions,
    hasOutcomeReference,
  };
}
