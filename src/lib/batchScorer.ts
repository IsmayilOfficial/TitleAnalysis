import {
  FullStats,
  KeywordIntelligenceResult,
  TitleRecord,
  TitleScoringWeights,
} from '../types/analysis';
import { analyzeSingleTitle } from './titleAnalysis';
import { analyzeReadability, scoreTitleWithConfig } from './titleScoring';
import { findSimilarChannelTitles } from './titleSimilarity';
import { parseCsvText } from './csvParser';
import { triggerFileDownload } from './exportUtils';

export interface BatchScoredTitleRow {
  title: string;
  charCount: number;
  wordCount: number;
  percentileRank: number | null;
  readabilityScore: number;
  readabilityBand: string;
  intelligenceScore: number;
  maxOverlapPct: number;
  closestExistingTitle: string;
  matchedKeywords: string[];
}

export function extractDraftTitlesFromTextOrCsv(rawText: string): string[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // Check if it looks like CSV with a header row containing a comma/semicolon/tab
  const firstLine = trimmed.split(/\r?\n/)[0] ?? '';
  if (firstLine.includes(',') || firstLine.includes(';') || firstLine.includes('\t')) {
    const parsed = parseCsvText(trimmed);
    if (parsed.headers.length > 0 && parsed.rows.length > 0) {
      const colIdx = parsed.suggestedTitleColumnIndex;
      const titles = parsed.rows
        .map((row) => (row[colIdx] ?? '').trim())
        .filter((t) => t.length > 0);
      if (titles.length > 0) return titles;
    }
  }

  return trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

export function batchScoreDraftTitles(
  titles: string[],
  stats: FullStats | null,
  keywordIntel: KeywordIntelligenceResult | null,
  existingRecords: TitleRecord[],
  weights: TitleScoringWeights,
): BatchScoredTitleRow[] {
  const unique = Array.from(new Set(titles.map((t) => t.trim()).filter(Boolean))).slice(0, 500);

  return unique
    .map((title) => {
      const analysis = analyzeSingleTitle(title, stats);
      const readability = analyzeReadability(title);
      const score = scoreTitleWithConfig(title, stats, keywordIntel, existingRecords, weights);
      const similar = findSimilarChannelTitles(title, existingRecords, 1);

      return {
        title,
        charCount: analysis.charCount,
        wordCount: analysis.wordCount,
        percentileRank: analysis.percentileRank,
        readabilityScore: readability.score,
        readabilityBand: readability.band,
        intelligenceScore: score.overallScore,
        maxOverlapPct: similar[0]?.similarityPct ?? 0,
        closestExistingTitle: similar[0]?.record.title ?? '',
        matchedKeywords: score.matchedKeywords,
      };
    })
    .sort((a, b) => b.intelligenceScore - a.intelligenceScore || b.readabilityScore - a.readabilityScore);
}

function csvCell(v: string | number): string {
  const s = String(v);
  return s.includes(',') || s.includes('"') || s.includes('\n')
    ? `"${s.replace(/"/g, '""')}"`
    : s;
}

export function exportBatchScoredCsv(rows: BatchScoredTitleRow[], datasetName: string): string {
  const lines = [
    'rank,title,intelligence_score,readability_score,readability_band,chars,words,percentile_rank,max_overlap_pct,closest_existing_title,matched_keywords',
    ...rows.map((r, idx) =>
      [
        idx + 1,
        csvCell(r.title),
        r.intelligenceScore,
        r.readabilityScore,
        csvCell(r.readabilityBand),
        r.charCount,
        r.wordCount,
        r.percentileRank !== null ? r.percentileRank.toFixed(1) : '',
        r.maxOverlapPct.toFixed(1),
        csvCell(r.closestExistingTitle),
        csvCell(r.matchedKeywords.join(' | ')),
      ].join(','),
    ),
  ];

  const slug = datasetName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'dataset';
  const filename = `titleanalysis_batch_scored_${slug}.csv`;
  triggerFileDownload(lines.join('\n'), filename, 'text/csv;charset=utf-8;');
  return filename;
}
