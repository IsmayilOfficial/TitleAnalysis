import { TitleRecord } from '../types/analysis';

const OVERLAP_STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'for', 'with',
  'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'it', 'this', 'that',
  'these', 'those', 'i', 'you', 'we', 'my', 'your', 'our', 'their', 'his', 'her',
]);

export interface SimilarTitleMatch {
  record: TitleRecord;
  similarityPct: number;
  jaccardPct: number;
  sharedTerms: string[];
}

function normalizeTokens(text: string): string[] {
  const raw = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return raw.filter((tok) => [...tok].length >= 2 && !OVERLAP_STOP_WORDS.has(tok));
}

function buildBigrams(tokens: string[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < tokens.length - 1; i++) {
    out.add(`${tokens[i]} ${tokens[i + 1]}`);
  }
  return out;
}

/**
 * Compares a draft title against existing channel/dataset titles using
 * weighted token Jaccard and word-bigram Dice similarity.
 */
export function findSimilarChannelTitles(
  draft: string,
  records: TitleRecord[],
  maxResults = 5,
): SimilarTitleMatch[] {
  const trimmed = draft.trim();
  if (!trimmed || records.length === 0) return [];

  const draftTokens = normalizeTokens(trimmed);
  if (draftTokens.length === 0) return [];

  const draftSet = new Set(draftTokens);
  const draftBigrams = buildBigrams(draftTokens);
  const normalizedDraft = trimmed.toLowerCase();

  const matches: SimilarTitleMatch[] = [];

  for (const record of records) {
    const recTrimmed = record.title.trim();
    if (!recTrimmed) continue;

    if (recTrimmed.toLowerCase() === normalizedDraft) {
      matches.push({
        record,
        similarityPct: 100,
        jaccardPct: 100,
        sharedTerms: Array.from(draftSet).slice(0, 8),
      });
      continue;
    }

    const recTokens = normalizeTokens(recTrimmed);
    if (recTokens.length === 0) continue;

    const recSet = new Set(recTokens);
    const sharedTerms: string[] = [];
    for (const tok of draftSet) {
      if (recSet.has(tok)) sharedTerms.push(tok);
    }
    if (sharedTerms.length === 0) continue;

    const unionSize = draftSet.size + recSet.size - sharedTerms.length;
    const jaccard = unionSize > 0 ? sharedTerms.length / unionSize : 0;

    let score = jaccard;
    const recBigrams = buildBigrams(recTokens);
    if (draftBigrams.size > 0 && recBigrams.size > 0) {
      let bigramOverlap = 0;
      for (const bg of draftBigrams) {
        if (recBigrams.has(bg)) bigramOverlap++;
      }
      const bigramDice = (2 * bigramOverlap) / (draftBigrams.size + recBigrams.size);
      score = 0.65 * jaccard + 0.35 * bigramDice;
    }

    const similarityPct = Math.round(score * 1000) / 10;
    if (similarityPct >= 15) {
      matches.push({
        record,
        similarityPct,
        jaccardPct: Math.round(jaccard * 1000) / 10,
        sharedTerms: sharedTerms.slice(0, 8),
      });
    }
  }

  matches.sort((a, b) => b.similarityPct - a.similarityPct || b.sharedTerms.length - a.sharedTerms.length);
  return matches.slice(0, maxResults);
}
