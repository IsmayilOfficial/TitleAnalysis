import { HookArchetypeStat } from './contentIntelligence';
import { DEFAULT_STOP_WORDS, tokenizeTitle } from './keywordIntelligence';

export interface ThumbnailRedundancyResult {
  titleContentWords: string[];
  thumbContentWords: string[];
  sharedWords: string[];
  overlapPct: number; // shared / min(lenA, lenB) * 100 or Jaccard blend
  jaccardPct: number;
  thumbWordCount: number;
  verdict: 'empty' | 'complementary' | 'moderate-overlap' | 'high-redundancy';
  verdictLabel: string;
  advice: string;
}

const STOP_SET = new Set(DEFAULT_STOP_WORDS);

function contentTokens(text: string): string[] {
  const uniq = new Set<string>();
  for (const tok of tokenizeTitle(text)) {
    if (STOP_SET.has(tok) || [...tok].length < 2) continue;
    uniq.add(tok);
  }
  return Array.from(uniq);
}

/**
 * Evaluates whether thumbnail overlay text duplicates words already in the title
 * or adds fresh visual hook context (complementary pairing).
 */
export function analyzeThumbnailTitleRedundancy(
  title: string,
  thumbnailText: string,
): ThumbnailRedundancyResult {
  const titleWords = contentTokens(title);
  const thumbWords = contentTokens(thumbnailText);

  if (thumbWords.length === 0) {
    return {
      titleContentWords: titleWords,
      thumbContentWords: [],
      sharedWords: [],
      overlapPct: 0,
      jaccardPct: 0,
      thumbWordCount: thumbnailText.trim() ? thumbnailText.trim().split(/\s+/).length : 0,
      verdict: 'empty',
      verdictLabel: 'Add thumbnail text to test synergy',
      advice:
        'Enter the short text overlay on your thumbnail (1–4 words works best) to check if it complements or repeats your title.',
    };
  }

  const titleSet = new Set(titleWords);
  const sharedWords = thumbWords.filter((w) => titleSet.has(w));
  const unionSize = new Set([...titleWords, ...thumbWords]).size;
  const minSize = Math.max(1, Math.min(titleWords.length || 1, thumbWords.length));
  const overlapPct = (sharedWords.length / minSize) * 100;
  const jaccardPct = unionSize > 0 ? (sharedWords.length / unionSize) * 100 : 0;

  let verdict: ThumbnailRedundancyResult['verdict'] = 'complementary';
  let verdictLabel = 'Complementary Pairing';
  let advice =
    'Your thumbnail text introduces distinct curiosity or visual proof without repeating words already spent in the title.';

  if (overlapPct >= 60) {
    verdict = 'high-redundancy';
    verdictLabel = 'High Redundancy';
    advice = `Thumbnail repeats ${sharedWords.map((w) => `"${w}"`).join(', ')} from the title. Swap thumbnail text for an outcome, reaction, or contrast phrase instead.`;
  } else if (overlapPct >= 30) {
    verdict = 'moderate-overlap';
    verdictLabel = 'Partial Overlap';
    advice = `Shares ${sharedWords.map((w) => `"${w}"`).join(', ')} with the title. Keeping 1 anchor word is okay, or trim overlap to free up extra curiosity.`;
  }

  const rawWords = thumbnailText.trim().split(/\s+/).filter(Boolean).length;
  if (rawWords > 5 && verdict === 'complementary') {
    advice += ` Note: ${rawWords} words on a thumbnail can feel crowded on mobile — try 2–4 punchy words.`;
  }

  return {
    titleContentWords: titleWords,
    thumbContentWords: thumbWords,
    sharedWords,
    overlapPct,
    jaccardPct,
    thumbWordCount: rawWords,
    verdict,
    verdictLabel,
    advice,
  };
}

export interface PowerWordHit {
  category: 'Curiosity' | 'Proof & Numbers' | 'Urgency & Speed' | 'Clarity & Value' | 'Contrast & Warning';
  matched: string[];
}

export interface HookAuditResult {
  matchedArchetypes: Array<{ id: string; label: string; datasetLiftPct: number | null }>;
  powerWordHits: PowerWordHit[];
  totalPowerSignals: number;
  hookFrontLoaded: boolean;
  openingSegment: string;
  risks: string[];
  strengths: string[];
  fixes: Array<{ label: string; description: string }>;
}

const ARCHETYPE_PATTERNS: Array<{ id: string; label: string; regex: RegExp }> = [
  {
    id: 'howto',
    label: 'How-To / Tutorial',
    regex: /\b(how to|tutorial|guide|step[- ]by[- ]step|explained|walkthrough|learn)\b/i,
  },
  {
    id: 'listicle',
    label: 'Listicle / Ranked',
    regex: /\b(top\s+\d+|\d+\s+(?:\w+\s+){0,2}(tips|ways|tricks|mistakes|reasons|lessons|rules|hacks|steps|habits|laws|ideas|secrets))\b/i,
  },
  {
    id: 'curiosity',
    label: 'Curiosity / Question',
    regex: /(\?|\b(why|what happens|the truth|actually|secret|nobody tells|hidden)\b)/i,
  },
  {
    id: 'contrarian',
    label: 'Contrarian / Warning',
    regex: /\b(stop|never|don't|dont|wrong|mistake|mistakes|avoid|fail|worst|overrated|myth|dead)\b/i,
  },
  {
    id: 'comparison',
    label: 'Comparison / Versus',
    regex: /\b(vs\.?|versus|better than|compared|difference between|instead of)\b/i,
  },
  {
    id: 'urgency',
    label: 'Speed / Urgency',
    regex: /\b(in\s+\d+\s*(min|mins|minutes|sec|seconds|hours|days)|fast|quick|quickly|today|before you|right now)\b/i,
  },
  {
    id: 'story',
    label: 'Personal / Case Study',
    regex: /\b(i tried|i built|i tested|i spent|i quit|my\s+\w+|we built|case study|what happened)\b/i,
  },
];

const POWER_CATEGORIES: Array<{ category: PowerWordHit['category']; terms: string[] }> = [
  {
    category: 'Curiosity',
    terms: ['why', 'secret', 'truth', 'hidden', 'actually', 'nobody', 'weird', 'surprising', 'real', 'what happens'],
  },
  {
    category: 'Proof & Numbers',
    terms: ['tested', 'analyzed', 'proven', 'results', 'data', 'breakdown', 'case study', 'benchmark', 'exact'],
  },
  {
    category: 'Urgency & Speed',
    terms: ['fast', 'quick', 'quickly', 'minutes', 'today', 'now', 'before', 'instant', 'without'],
  },
  {
    category: 'Clarity & Value',
    terms: ['how to', 'guide', 'complete', 'simple', 'beginner', 'step-by-step', 'framework', 'template', 'checklist'],
  },
  {
    category: 'Contrast & Warning',
    terms: ['stop', 'never', 'avoid', 'mistake', 'mistakes', 'wrong', 'worst', 'myth', 'vs', 'versus', 'instead'],
  },
];

/**
 * Audits a draft title for hook archetypes, power-word diversity, mobile front-loading (first 50 chars),
 * and filler/over-formatting risks grounded against dataset hook benchmarks.
 */
export function auditTitleHooksAndPowerWords(
  title: string,
  datasetHooks: HookArchetypeStat[] = [],
): HookAuditResult {
  const clean = title.trim();
  const openingSegment = [...clean].slice(0, 50).join('');

  if (!clean) {
    return {
      matchedArchetypes: [],
      powerWordHits: [],
      totalPowerSignals: 0,
      hookFrontLoaded: false,
      openingSegment: '',
      risks: [],
      strengths: [],
      fixes: [],
    };
  }

  const hookLookup = new Map<string, HookArchetypeStat>();
  for (const h of datasetHooks) hookLookup.set(h.id, h);

  const matchedArchetypes = ARCHETYPE_PATTERNS.filter((p) => p.regex.test(clean)).map((p) => ({
    id: p.id,
    label: p.label,
    datasetLiftPct: hookLookup.get(p.id)?.liftVsRestPct ?? null,
  }));

  const lower = clean.toLowerCase();
  const powerWordHits: PowerWordHit[] = [];
  for (const cat of POWER_CATEGORIES) {
    const matched = cat.terms.filter((t) => {
      const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`\\b${escaped}\\b`, 'i').test(lower);
    });
    if (matched.length > 0) {
      powerWordHits.push({ category: cat.category, matched });
    }
  }

  const hasDigit = /\d/.test(clean);
  const totalPowerSignals =
    powerWordHits.reduce((s, h) => s + h.matched.length, 0) + (hasDigit ? 1 : 0);

  const hookFrontLoaded =
    ARCHETYPE_PATTERNS.some((p) => p.regex.test(openingSegment)) ||
    /\d/.test(openingSegment) ||
    openingSegment.includes('?') ||
    powerWordHits.some((cat) =>
      cat.matched.some((m) => openingSegment.toLowerCase().includes(m)),
    );

  const risks: string[] = [];
  const strengths: string[] = [];
  const fixes: Array<{ label: string; description: string }> = [];

  if (matchedArchetypes.length > 0) {
    strengths.push(
      `Matches ${matchedArchetypes.map((m) => m.label).join(' + ')} framing.`,
    );
  } else {
    risks.push('No recognizable hook archetype detected (reads purely informational).');
    fixes.push({
      label: 'Add Hook Framing',
      description: 'Wrap the topic in a How-To, Question, Listicle, or Contrarian angle.',
    });
  }

  if (hookFrontLoaded) {
    strengths.push('Core hook or numeric specificity appears inside the first 50 characters (mobile-safe).');
  } else if ([...clean].length > 50) {
    risks.push('Hook signal sits after character 50 and may get cut off on Mobile feeds.');
    fixes.push({
      label: 'Front-Load Hook',
      description: 'Move the key number, question, or tension word before character 50.',
    });
  }

  const capsWords = clean.split(/\s+/).filter((w) => /^[A-Z]{3,}$/.test(w.replace(/[^A-Za-z]/g, '')));
  if (capsWords.length >= 2) {
    risks.push(`Contains ${capsWords.length} ALL-CAPS words (${capsWords.join(', ')}), which can feel shouty.`);
  }
  if (/[!?]{2,}/.test(clean)) {
    risks.push('Repeated punctuation (!? / !!) reduces editorial polish.');
  }
  if (/\b(things|stuff|something|video|episode)\b/i.test(clean)) {
    risks.push('Contains vague filler ("things", "stuff", "video") — swap for a concrete noun or outcome.');
  }
  if (powerWordHits.length >= 2) {
    strengths.push(
      `Combines ${powerWordHits.map((p) => p.category).join(' + ')} triggers for multi-angle appeal.`,
    );
  }

  return {
    matchedArchetypes,
    powerWordHits,
    totalPowerSignals,
    hookFrontLoaded,
    openingSegment,
    risks,
    strengths,
    fixes,
  };
}
