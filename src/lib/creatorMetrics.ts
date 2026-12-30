import { FullStats, TitleRecord } from '../types/analysis';
import { getCodePointLength } from './titleAnalysis';
import { analyzeReadability } from './titleScoring';
import { analyzeThumbnailTitleRedundancy } from './titleHookAudit';

export interface EmotionTriggerScore {
  id: 'curiosity' | 'urgency' | 'authority' | 'warning' | 'benefit';
  label: string;
  count: number;
  matchedTerms: string[];
  score: number; // 0..100
}

export interface SentimentEmotionAnalysis {
  polarity: 'Positive / Benefit' | 'Curious / Investigative' | 'Urgent / Action' | 'Critical / Warning' | 'Neutral / Informative';
  polarityTone: 'emerald' | 'indigo' | 'amber' | 'rose' | 'slate';
  intensityScore: number; // 0..100
  triggers: EmotionTriggerScore[];
  dominantTrigger: EmotionTriggerScore | null;
  summary: string;
}

export interface ReadingGradeAndScanResult {
  fkGradeLevel: number;
  gradeLabel: string;
  audienceBand: 'Universal (Gr. 1–5)' | 'Broad Appeal (Gr. 6–8)' | 'Specialist (Gr. 9–11)' | 'Dense / Technical (Gr. 12+)';
  fleschEaseScore: number;
  wordCount: number;
  avgSyllablesPerWord: number;
  scanSeconds: number;
  scanVerdict: 'Instant Glance' | 'Quick Scan' | 'Slow Read';
  scanTone: 'emerald' | 'amber' | 'rose';
}

export interface TitleSeriesMatch {
  isSeriesTitle: boolean;
  markerType: 'Episode' | 'Part' | 'Hash Number' | 'Day/Week Streak' | 'Season/Episode' | 'Bracketed Series' | null;
  matchedLabel: string | null;
  seriesPrefix: string | null;
  episodeNumber: number | null;
}

export interface DatasetSeriesCohort {
  seriesKey: string;
  displayName: string;
  markerType: string;
  episodeCount: number;
  avgLength: number;
  avgOutcome: number | null;
  sampleTitles: string[];
}

export interface ReadinessCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface PrePublishReadinessReport {
  readinessScore: number; // 0..100
  statusLabel: 'Ready to Publish' | 'Needs Light Polish' | 'Revise Before Publishing';
  passedCount: number;
  warnCount: number;
  failCount: number;
  checks: ReadinessCheckItem[];
}

const TRIGGER_LEXICONS: Array<{
  id: EmotionTriggerScore['id'];
  label: string;
  terms: string[];
}> = [
  {
    id: 'curiosity',
    label: 'Curiosity',
    terms: [
      'why',
      'secret',
      'secrets',
      'truth',
      'hidden',
      'actually',
      'nobody',
      'weird',
      'what',
      'inside',
      'behind',
      'untold',
      'mystery',
      'surprising',
      'discovered',
      'revealed',
    ],
  },
  {
    id: 'urgency',
    label: 'Urgency',
    terms: [
      'now',
      'today',
      'fast',
      'quick',
      'quickly',
      'minutes',
      'hours',
      'before',
      'immediate',
      'instant',
      'deadline',
      'right now',
      '2025',
      '2026',
    ],
  },
  {
    id: 'authority',
    label: 'Proof & Authority',
    terms: [
      'tested',
      'benchmark',
      'benchmarks',
      'data',
      'science',
      'research',
      'proven',
      'study',
      'real',
      'honest',
      'breakdown',
      'explained',
      'architecture',
      'production',
      'case study',
    ],
  },
  {
    id: 'warning',
    label: 'Risk & Warning',
    terms: [
      'mistake',
      'mistakes',
      'stop',
      'avoid',
      'never',
      'wrong',
      'fail',
      'failed',
      'failing',
      'warning',
      'broken',
      'killing',
      'ruining',
      'worst',
      'trap',
    ],
  },
  {
    id: 'benefit',
    label: 'Benefit & Mastery',
    terms: [
      'how',
      'best',
      'better',
      'save',
      'clean',
      'simple',
      'simply',
      'effortless',
      'guide',
      'master',
      'tips',
      'upgrade',
      'fix',
      'build',
      'doubling',
      'winning',
    ],
  },
];

export function analyzeSentimentAndEmotion(title: string): SentimentEmotionAnalysis {
  const trimmed = title.trim();
  if (!trimmed) {
    return {
      polarity: 'Neutral / Informative',
      polarityTone: 'slate',
      intensityScore: 0,
      triggers: TRIGGER_LEXICONS.map((t) => ({
        id: t.id,
        label: t.label,
        count: 0,
        matchedTerms: [],
        score: 0,
      })),
      dominantTrigger: null,
      summary: 'Enter a title to evaluate emotional tone and trigger balance.',
    };
  }

  const lower = trimmed.toLowerCase();
  const tokens = lower.split(/[^a-z0-9]+/).filter(Boolean);
  const tokenSet = new Set(tokens);

  const triggers: EmotionTriggerScore[] = TRIGGER_LEXICONS.map((lex) => {
    const matchedTerms: string[] = [];
    for (const term of lex.terms) {
      if (term.includes(' ')) {
        if (lower.includes(term)) matchedTerms.push(term);
      } else if (tokenSet.has(term)) {
        matchedTerms.push(term);
      }
    }
    const count = matchedTerms.length;
    const score = Math.min(100, count * 35 + (count > 0 ? 25 : 0));
    return {
      id: lex.id,
      label: lex.label,
      count,
      matchedTerms,
      score,
    };
  });

  const sorted = [...triggers].sort((a, b) => b.score - a.score);
  const dominantTrigger = sorted[0].count > 0 ? sorted[0] : null;
  const totalMatches = triggers.reduce((sum, t) => sum + t.count, 0);
  const hasQuestion = trimmed.includes('?');
  const hasExclamation = trimmed.includes('!');

  const intensityScore = Math.min(
    100,
    totalMatches * 22 + (hasQuestion ? 14 : 0) + (hasExclamation ? 12 : 0) + (/\d/.test(trimmed) ? 8 : 0),
  );

  const warningScore = triggers.find((t) => t.id === 'warning')?.score ?? 0;
  const curiosityScore = (triggers.find((t) => t.id === 'curiosity')?.score ?? 0) + (hasQuestion ? 25 : 0);
  const urgencyScore = triggers.find((t) => t.id === 'urgency')?.score ?? 0;
  const benefitScore = triggers.find((t) => t.id === 'benefit')?.score ?? 0;

  let polarity: SentimentEmotionAnalysis['polarity'] = 'Neutral / Informative';
  let polarityTone: SentimentEmotionAnalysis['polarityTone'] = 'slate';

  if (warningScore >= 50 && warningScore >= benefitScore) {
    polarity = 'Critical / Warning';
    polarityTone = 'rose';
  } else if (curiosityScore >= 45 && curiosityScore >= benefitScore) {
    polarity = 'Curious / Investigative';
    polarityTone = 'indigo';
  } else if (urgencyScore >= 45) {
    polarity = 'Urgent / Action';
    polarityTone = 'amber';
  } else if (benefitScore >= 35 || totalMatches > 0) {
    polarity = 'Positive / Benefit';
    polarityTone = 'emerald';
  }

  const summary = dominantTrigger
    ? `Driven primarily by ${dominantTrigger.label.toLowerCase()} (${dominantTrigger.matchedTerms.slice(0, 3).join(', ')}).`
    : 'Factual / descriptive framing with minimal emotional trigger words.';

  return {
    polarity,
    polarityTone,
    intensityScore,
    triggers,
    dominantTrigger,
    summary,
  };
}

export function analyzeReadingGradeAndScan(title: string): ReadingGradeAndScanResult {
  const trimmed = title.trim();
  if (!trimmed) {
    return {
      fkGradeLevel: 0,
      gradeLabel: 'Gr. —',
      audienceBand: 'Universal (Gr. 1–5)',
      fleschEaseScore: 0,
      wordCount: 0,
      avgSyllablesPerWord: 0,
      scanSeconds: 0,
      scanVerdict: 'Instant Glance',
      scanTone: 'emerald',
    };
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const read = analyzeReadability(trimmed);

  // Standard Flesch-Kincaid Grade Level adapted for single-sentence headlines
  const effectiveWordsPerSentence = Math.max(3, Math.min(18, wordCount));
  const rawGrade =
    0.39 * effectiveWordsPerSentence + 11.8 * Math.max(1, read.avgSyllablesPerWord) - 15.59;
  const fkGradeLevel = Number(Math.max(1, Math.min(16, rawGrade)).toFixed(1));

  let audienceBand: ReadingGradeAndScanResult['audienceBand'] = 'Broad Appeal (Gr. 6–8)';
  if (fkGradeLevel <= 5.5) audienceBand = 'Universal (Gr. 1–5)';
  else if (fkGradeLevel <= 8.5) audienceBand = 'Broad Appeal (Gr. 6–8)';
  else if (fkGradeLevel <= 11.5) audienceBand = 'Specialist (Gr. 9–11)';
  else audienceBand = 'Dense / Technical (Gr. 12+)';

  // Scannability timer (seconds to glance in crowded mobile feed):
  // Base ~0.28s per word + extra cognitive drag for long syllables, punctuation pauses, and ALL CAPS
  const syllableOverhead = Math.max(0, read.avgSyllablesPerWord - 1.4) * wordCount * 0.11;
  const punctOverhead = read.punctuationCount * 0.08;
  const capsPenalty = read.uppercaseRatio > 0.35 ? 0.35 : 0;
  const scanSeconds = Number(
    Math.max(0.4, wordCount * 0.27 + syllableOverhead + punctOverhead + capsPenalty).toFixed(1),
  );

  let scanVerdict: ReadingGradeAndScanResult['scanVerdict'] = 'Instant Glance';
  let scanTone: ReadingGradeAndScanResult['scanTone'] = 'emerald';
  if (scanSeconds > 3.2) {
    scanVerdict = 'Slow Read';
    scanTone = 'rose';
  } else if (scanSeconds > 2.2) {
    scanVerdict = 'Quick Scan';
    scanTone = 'amber';
  }

  return {
    fkGradeLevel,
    gradeLabel: `Gr. ${fkGradeLevel.toFixed(1)}`,
    audienceBand,
    fleschEaseScore: read.score,
    wordCount,
    avgSyllablesPerWord: read.avgSyllablesPerWord,
    scanSeconds,
    scanVerdict,
    scanTone,
  };
}

export function detectTitleSeriesAndEpisodes(
  title: string,
  records: TitleRecord[] = [],
): {
  match: TitleSeriesMatch;
  datasetSeries: DatasetSeriesCohort[];
} {
  const match = parseSingleSeriesMarker(title);
  const datasetSeries = summarizeDatasetSeries(records);
  return { match, datasetSeries };
}

export function parseSingleSeriesMarker(title: string): TitleSeriesMatch {
  const trimmed = title.trim();
  if (!trimmed) {
    return {
      isSeriesTitle: false,
      markerType: null,
      matchedLabel: null,
      seriesPrefix: null,
      episodeNumber: null,
    };
  }

  // Season/Episode e.g. S2E04, S01E12
  const seMatch = trimmed.match(/\bS(\d{1,2})\s*E(\d{1,3})\b/i);
  if (seMatch) {
    return {
      isSeriesTitle: true,
      markerType: 'Season/Episode',
      matchedLabel: seMatch[0],
      seriesPrefix: trimmed.replace(seMatch[0], '').replace(/[-:|]+$/, '').trim() || 'Season Series',
      episodeNumber: Number(seMatch[2]),
    };
  }

  // Episode e.g. Ep. 42, Ep 12, Episode 4
  const epMatch = trimmed.match(/\b(?:Ep\.?|Episode)\s*#?(\d{1,4})\b/i);
  if (epMatch) {
    const idx = trimmed.toLowerCase().indexOf(epMatch[0].toLowerCase());
    const prefixBefore = idx > 2 ? trimmed.slice(0, idx).replace(/[-:|]+$/, '').trim() : '';
    return {
      isSeriesTitle: true,
      markerType: 'Episode',
      matchedLabel: epMatch[0],
      seriesPrefix: prefixBefore || 'Episode Series',
      episodeNumber: Number(epMatch[1]),
    };
  }

  // Part e.g. Part 2, Pt. 3
  const partMatch = trimmed.match(/\b(?:Part|Pt\.?)\s*#?(\d{1,3})\b/i);
  if (partMatch) {
    const before = trimmed.split(partMatch[0])[0].replace(/[-:|[(]+$/, '').trim();
    return {
      isSeriesTitle: true,
      markerType: 'Part',
      matchedLabel: partMatch[0],
      seriesPrefix: before || 'Multi-Part Series',
      episodeNumber: Number(partMatch[1]),
    };
  }

  // Day / Week streak e.g. Day 14, Week 3
  const streakMatch = trimmed.match(/\b(Day|Week)\s*#?(\d{1,4})\b/i);
  if (streakMatch) {
    return {
      isSeriesTitle: true,
      markerType: 'Day/Week Streak',
      matchedLabel: streakMatch[0],
      seriesPrefix: `${streakMatch[1]} Challenge`,
      episodeNumber: Number(streakMatch[2]),
    };
  }

  // Explicit bracketed series e.g. [Series Name] or (Series)
  const bracketSeries = trimmed.match(/(?:\[|\()([^)\]]{3,35}\b(?:Series|Recap|Log|Weekly|Digest))(?:\]|\))/i);
  if (bracketSeries) {
    return {
      isSeriesTitle: true,
      markerType: 'Bracketed Series',
      matchedLabel: bracketSeries[0],
      seriesPrefix: bracketSeries[1].trim(),
      episodeNumber: null,
    };
  }

  // Hash episode e.g. #14 or #08 (avoid '#1' in "My #1 Tip")
  const hashMatch = trimmed.match(/(?:^|\s)#(\d{2,4}|[2-9])\b/);
  if (hashMatch && !/\b(?:top|#1\s+(?:way|tip|mistake|reason))\b/i.test(trimmed)) {
    const num = Number(hashMatch[1]);
    const before = trimmed.split(hashMatch[0])[0].replace(/[-:|]+$/, '').trim();
    return {
      isSeriesTitle: true,
      markerType: 'Hash Number',
      matchedLabel: `#${hashMatch[1]}`,
      seriesPrefix: before || 'Numbered Series',
      episodeNumber: num,
    };
  }

  return {
    isSeriesTitle: false,
    markerType: null,
    matchedLabel: null,
    seriesPrefix: null,
    episodeNumber: null,
  };
}

export function summarizeDatasetSeries(records: TitleRecord[]): DatasetSeriesCohort[] {
  if (records.length === 0) return [];
  const buckets = new Map<
    string,
    {
      displayName: string;
      markerType: string;
      lengths: number[];
      outcomes: number[];
      sampleTitles: string[];
    }
  >();

  for (const r of records) {
    const parsed = parseSingleSeriesMarker(r.title);
    if (!parsed.isSeriesTitle || !parsed.markerType) continue;
    const rawKey = (parsed.seriesPrefix || parsed.markerType).toLowerCase();
    const key = `${parsed.markerType}::${rawKey}`;
    const existing = buckets.get(key) ?? {
      displayName: parsed.seriesPrefix || parsed.markerType,
      markerType: parsed.markerType,
      lengths: [],
      outcomes: [],
      sampleTitles: [],
    };
    existing.lengths.push(r.length);
    if (typeof r.views === 'number' && Number.isFinite(r.views)) {
      existing.outcomes.push(r.views);
    }
    if (existing.sampleTitles.length < 3) {
      existing.sampleTitles.push(r.title);
    }
    buckets.set(key, existing);
  }

  return Array.from(buckets.entries())
    .map(([seriesKey, v]) => ({
      seriesKey,
      displayName: v.displayName,
      markerType: v.markerType,
      episodeCount: v.lengths.length,
      avgLength:
        v.lengths.reduce((a, b) => a + b, 0) / Math.max(1, v.lengths.length),
      avgOutcome:
        v.outcomes.length > 0
          ? v.outcomes.reduce((a, b) => a + b, 0) / v.outcomes.length
          : null,
      sampleTitles: v.sampleTitles,
    }))
    .sort((a, b) => b.episodeCount - a.episodeCount)
    .slice(0, 8);
}

export function evaluatePrePublishReadiness(params: {
  title: string;
  stats: FullStats | null;
  maxSimilarityPct: number;
  thumbnailOverlayText?: string;
}): PrePublishReadinessReport {
  const trimmed = params.title.trim();
  const charCount = getCodePointLength(trimmed);
  const scan = analyzeReadingGradeAndScan(trimmed);
  const emotion = analyzeSentimentAndEmotion(trimmed);

  if (!trimmed) {
    return {
      readinessScore: 0,
      statusLabel: 'Revise Before Publishing',
      passedCount: 0,
      warnCount: 0,
      failCount: 1,
      checks: [
        {
          id: 'non-empty',
          label: 'Draft title entered',
          status: 'fail',
          detail: 'Type or load a draft title to run pre-publish checks.',
        },
      ],
    };
  }

  const checks: ReadinessCheckItem[] = [];

  // 1. Platform hard cap (100 chars) + mobile feed visibility (~55 chars)
  if (charCount > 100) {
    checks.push({
      id: 'platform-cap',
      label: 'YouTube 100-char limit & mobile hook',
      status: 'fail',
      detail: `${charCount} chars exceeds YouTube's 100-character limit and will be blocked or cut off.`,
    });
  } else if (charCount <= 60) {
    checks.push({
      id: 'platform-cap',
      label: 'YouTube 100-char limit & mobile hook',
      status: 'pass',
      detail: `${charCount} chars stays clean across mobile and desktop feeds without harsh truncation.`,
    });
  } else {
    checks.push({
      id: 'platform-cap',
      label: 'YouTube 100-char limit & mobile hook',
      status: 'warn',
      detail: `${charCount} chars fits YouTube (<=100), but characters after ~55–60 may truncate on mobile.`,
    });
  }

  // 2. Dataset sweet-spot alignment
  if (params.stats) {
    const q1 = Math.round(params.stats.q1);
    const q3 = Math.round(params.stats.q3);
    if (charCount >= q1 && charCount <= q3) {
      checks.push({
        id: 'dataset-iqr',
        label: 'Channel core length band (IQR)',
        status: 'pass',
        detail: `${charCount} chars falls right inside the dataset middle 50% band (${q1}–${q3} chars).`,
      });
    } else if (Math.abs(charCount - params.stats.median) <= 15) {
      checks.push({
        id: 'dataset-iqr',
        label: 'Channel core length band (IQR)',
        status: 'warn',
        detail: `Slightly outside IQR (${q1}–${q3}), within 15 chars of dataset median (${Math.round(params.stats.median)}).`,
      });
    } else {
      checks.push({
        id: 'dataset-iqr',
        label: 'Channel core length band (IQR)',
        status: 'fail',
        detail: `${charCount} chars deviates strongly from channel IQR (${q1}–${q3} chars).`,
      });
    }
  }

  // 3. Reading grade & scannability speed
  if (scan.scanSeconds <= 2.3 && scan.fkGradeLevel <= 9.0) {
    checks.push({
      id: 'scannability',
      label: 'Reading grade & glance timer',
      status: 'pass',
      detail: `${scan.gradeLabel} (${scan.audienceBand}) · ~${scan.scanSeconds.toFixed(1)}s ${scan.scanVerdict}.`,
    });
  } else if (scan.scanSeconds <= 3.2 && scan.fkGradeLevel <= 12.0) {
    checks.push({
      id: 'scannability',
      label: 'Reading grade & glance timer',
      status: 'warn',
      detail: `${scan.gradeLabel} · ~${scan.scanSeconds.toFixed(1)}s read time; tightening 1–2 long words can speed up skimming.`,
    });
  } else {
    checks.push({
      id: 'scannability',
      label: 'Reading grade & glance timer',
      status: 'fail',
      detail: `${scan.gradeLabel} · ~${scan.scanSeconds.toFixed(1)}s read time is dense for quick feed scrolling.`,
    });
  }

  // 4. Emotional trigger / hook signal
  if (emotion.intensityScore >= 30 || /\d|\?/.test(trimmed)) {
    checks.push({
      id: 'hook-signal',
      label: 'Emotional trigger & hook clarity',
      status: 'pass',
      detail: `${emotion.polarity} (${emotion.intensityScore}/100 intensity). ${emotion.summary}`,
    });
  } else {
    checks.push({
      id: 'hook-signal',
      label: 'Emotional trigger & hook clarity',
      status: 'warn',
      detail: 'Neutral descriptive phrasing detected; consider adding a clear payoff, number, or curiosity gap.',
    });
  }

  // 5. Channel duplication check
  if (params.maxSimilarityPct >= 75) {
    checks.push({
      id: 'uniqueness',
      label: 'Distinct from existing channel titles',
      status: 'fail',
      detail: `${params.maxSimilarityPct.toFixed(0)}% keyword overlap with an existing dataset title — risk of repeating a past angle.`,
    });
  } else if (params.maxSimilarityPct >= 45) {
    checks.push({
      id: 'uniqueness',
      label: 'Distinct from existing channel titles',
      status: 'warn',
      detail: `${params.maxSimilarityPct.toFixed(0)}% similarity with a past title; ensure thumbnail or hook clearly differentiates it.`,
    });
  } else {
    checks.push({
      id: 'uniqueness',
      label: 'Distinct from existing channel titles',
      status: 'pass',
      detail: `Low overlap (${params.maxSimilarityPct.toFixed(0)}% max similarity) with existing catalog titles.`,
    });
  }

  // 6. Thumbnail overlay synergy (when overlay text exists)
  if (params.thumbnailOverlayText && params.thumbnailOverlayText.trim()) {
    const red = analyzeThumbnailTitleRedundancy(trimmed, params.thumbnailOverlayText);
    checks.push({
      id: 'thumb-synergy',
      label: 'Title + thumbnail text synergy',
      status:
        red.verdict === 'high-redundancy'
          ? 'fail'
          : red.verdict === 'moderate-overlap'
            ? 'warn'
            : 'pass',
      detail: red.advice,
    });
  }

  const passedCount = checks.filter((c) => c.status === 'pass').length;
  const warnCount = checks.filter((c) => c.status === 'warn').length;
  const failCount = checks.filter((c) => c.status === 'fail').length;
  const rawPct =
    checks.length > 0
      ? Math.round(((passedCount * 1 + warnCount * 0.55) / checks.length) * 100)
      : 0;

  const statusLabel: PrePublishReadinessReport['statusLabel'] =
    failCount === 0 && warnCount <= 1
      ? 'Ready to Publish'
      : failCount === 0
        ? 'Needs Light Polish'
        : 'Revise Before Publishing';

  return {
    readinessScore: rawPct,
    statusLabel,
    passedCount,
    warnCount,
    failCount,
    checks,
  };
}
