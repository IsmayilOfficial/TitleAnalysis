import { DatasetEntry } from '../types/analysis';
import {
  ContentPillar,
  analyzeHookArchetypes,
  clusterTitlesIntoPillars,
} from './contentIntelligence';
import { analyzeKeywordIntelligence } from './keywordIntelligence';

export interface ChannelHookMixRow {
  archetypeId: string;
  label: string;
  sharesByDatasetId: Record<string, number>;
  countsByDatasetId: Record<string, number>;
  primarySharePct: number;
  competitorAvgPct: number;
  deltaPp: number;
}

export interface ChannelPillarSummary {
  datasetId: string;
  datasetName: string;
  totalTitles: number;
  pillars: ContentPillar[];
}

export type KeywordGapStatus = 'competitor-gap' | 'primary-strength' | 'shared-core';

export interface TopicGapMatrixRow {
  term: string;
  pctByDatasetId: Record<string, number>;
  countByDatasetId: Record<string, number>;
  primaryPct: number;
  competitorMaxPct: number;
  competitorAvgPct: number;
  gapPp: number; // competitorAvgPct - primaryPct (positive = opportunity gap for primary)
  status: KeywordGapStatus;
}

export interface ChannelCadenceSummary {
  datasetId: string;
  datasetName: string;
  datedCount: number;
  spanDays: number;
  uploadsPerWeek: number | null;
  medianGapDays: number | null;
  weekdayPcts: number[]; // 7 elements: Sun (0) .. Sat (6)
  peakWeekday: string | null;
  hasTimeOfDay: boolean;
  peakUtcWindow: string | null;
  weekdayOverlapWithPrimaryPct: number | null;
}

export interface CompetitorBenchmarkResult {
  channelsWithTitles: DatasetEntry[];
  primaryDatasetId: string | null;
  hookMixRows: ChannelHookMixRow[];
  pillarSummaries: ChannelPillarSummary[];
  topicGapRows: TopicGapMatrixRow[];
  cadenceSummaries: ChannelCadenceSummary[];
}

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function computeCadenceForDataset(
  ds: DatasetEntry,
  primaryWeekdayPcts: number[] | null,
): ChannelCadenceSummary {
  const dated = ds.records
    .map((r) => {
      if (!r.publishedAt) return null;
      const ms = Date.parse(r.publishedAt);
      if (!Number.isFinite(ms)) return null;
      return { raw: r.publishedAt, ms, date: new Date(ms) };
    })
    .filter((x): x is { raw: string; ms: number; date: Date } => x !== null)
    .sort((a, b) => a.ms - b.ms);

  if (dated.length === 0) {
    return {
      datasetId: ds.id,
      datasetName: ds.name,
      datedCount: 0,
      spanDays: 0,
      uploadsPerWeek: null,
      medianGapDays: null,
      weekdayPcts: [0, 0, 0, 0, 0, 0, 0],
      peakWeekday: null,
      hasTimeOfDay: false,
      peakUtcWindow: null,
      weekdayOverlapWithPrimaryPct: null,
    };
  }

  const spanDays = Math.max(
    1,
    Math.round((dated[dated.length - 1].ms - dated[0].ms) / (1000 * 60 * 60 * 24)),
  );
  const uploadsPerWeek =
    dated.length >= 2 && spanDays >= 1
      ? Number(((dated.length / Math.max(7, spanDays)) * 7).toFixed(2))
      : null;

  const gaps: number[] = [];
  for (let i = 1; i < dated.length; i++) {
    gaps.push((dated[i].ms - dated[i - 1].ms) / (1000 * 60 * 60 * 24));
  }
  gaps.sort((a, b) => a - b);
  const medianGapDays =
    gaps.length > 0
      ? Number(
          (gaps.length % 2 === 1
            ? gaps[Math.floor(gaps.length / 2)]
            : (gaps[gaps.length / 2 - 1] + gaps[gaps.length / 2]) / 2
          ).toFixed(1),
        )
      : null;

  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
  const windowCounts = new Array<number>(6).fill(0); // 4-hour UTC buckets
  let hasTimeOfDay = false;

  for (const item of dated) {
    const day = item.date.getUTCDay();
    weekdayCounts[day]++;
    if (/[T ]\d{2}:\d{2}/.test(item.raw)) {
      hasTimeOfDay = true;
      const bucket = Math.min(5, Math.floor(item.date.getUTCHours() / 4));
      windowCounts[bucket]++;
    }
  }

  const weekdayPcts = weekdayCounts.map((c) => Number(((c / dated.length) * 100).toFixed(1)));
  let bestDayIdx = 0;
  for (let i = 1; i < 7; i++) {
    if (weekdayCounts[i] > weekdayCounts[bestDayIdx]) bestDayIdx = i;
  }

  let peakUtcWindow: string | null = null;
  if (hasTimeOfDay) {
    let bestBucket = 0;
    for (let i = 1; i < windowCounts.length; i++) {
      if (windowCounts[i] > windowCounts[bestBucket]) bestBucket = i;
    }
    const startH = bestBucket * 4;
    const endH = startH + 3;
    peakUtcWindow = `${String(startH).padStart(2, '0')}:00–${String(endH).padStart(2, '0')}:59 UTC`;
  }

  let weekdayOverlapWithPrimaryPct: number | null = null;
  if (primaryWeekdayPcts) {
    let overlap = 0;
    for (let i = 0; i < 7; i++) {
      overlap += Math.min(primaryWeekdayPcts[i], weekdayPcts[i]);
    }
    weekdayOverlapWithPrimaryPct = Number(Math.min(100, overlap).toFixed(1));
  }

  return {
    datasetId: ds.id,
    datasetName: ds.name,
    datedCount: dated.length,
    spanDays,
    uploadsPerWeek,
    medianGapDays,
    weekdayPcts,
    peakWeekday: WEEKDAY_NAMES[bestDayIdx],
    hasTimeOfDay,
    peakUtcWindow,
    weekdayOverlapWithPrimaryPct,
  };
}

export function analyzeCompetitorBenchmark(
  datasets: DatasetEntry[],
  customStopWords: string[] = [],
  disabledDefaultStopWords: string[] = [],
): CompetitorBenchmarkResult {
  const channelsWithTitles = datasets.filter((d) => d.records.length > 0);
  const primary = channelsWithTitles[0] ?? null;

  if (!primary) {
    return {
      channelsWithTitles: [],
      primaryDatasetId: null,
      hookMixRows: [],
      pillarSummaries: [],
      topicGapRows: [],
      cadenceSummaries: [],
    };
  }

  const competitors = channelsWithTitles.slice(1);

  // 1. Hook Archetype Mix across channels
  const hookOrder: Array<{ id: string; label: string }> = [];
  const hookSeen = new Set<string>();
  const hookMapsByDs = new Map<string, Map<string, { pct: number; count: number }>>();

  for (const ds of channelsWithTitles) {
    const res = analyzeHookArchetypes(ds.records, ds.quality.outcomeColumn || 'views');
    const dsMap = new Map<string, { pct: number; count: number }>();
    for (const arch of res.archetypes) {
      if (!hookSeen.has(arch.id)) {
        hookSeen.add(arch.id);
        hookOrder.push({ id: arch.id, label: arch.label });
      }
      dsMap.set(arch.id, { pct: arch.sharePct, count: arch.count });
    }
    hookMapsByDs.set(ds.id, dsMap);
  }

  const hookMixRows: ChannelHookMixRow[] = hookOrder
    .map(({ id, label }) => {
      const sharesByDatasetId: Record<string, number> = {};
      const countsByDatasetId: Record<string, number> = {};
      for (const ds of channelsWithTitles) {
        const hit = hookMapsByDs.get(ds.id)?.get(id);
        sharesByDatasetId[ds.id] = hit ? Number(hit.pct.toFixed(1)) : 0;
        countsByDatasetId[ds.id] = hit ? hit.count : 0;
      }
      const primarySharePct = sharesByDatasetId[primary.id] ?? 0;
      const compShares = competitors.map((c) => sharesByDatasetId[c.id] ?? 0);
      const competitorAvgPct =
        compShares.length > 0
          ? Number((compShares.reduce((a, b) => a + b, 0) / compShares.length).toFixed(1))
          : primarySharePct;
      return {
        archetypeId: id,
        label,
        sharesByDatasetId,
        countsByDatasetId,
        primarySharePct,
        competitorAvgPct,
        deltaPp: Number((primarySharePct - competitorAvgPct).toFixed(1)),
      };
    })
    .sort((a, b) => b.competitorAvgPct + b.primarySharePct - (a.competitorAvgPct + a.primarySharePct));

  // 2. Content Pillar Summaries per channel
  const pillarSummaries: ChannelPillarSummary[] = channelsWithTitles.map((ds) => {
    const res = clusterTitlesIntoPillars(
      ds.records,
      ds.quality.outcomeColumn || 'views',
      customStopWords,
      disabledDefaultStopWords,
      5,
    );
    return {
      datasetId: ds.id,
      datasetName: ds.name,
      totalTitles: ds.records.length,
      pillars: res.pillars,
    };
  });

  // 3. Topic & Keyword Gap Matrix
  const kwByDs = new Map<string, Map<string, { pct: number; count: number }>>();
  const candidateTerms = new Set<string>();

  for (const ds of channelsWithTitles) {
    const intel = analyzeKeywordIntelligence(
      ds.records,
      customStopWords,
      disabledDefaultStopWords,
    );
    const map = new Map<string, { pct: number; count: number }>();
    for (const item of intel.unigrams.slice(0, 60)) {
      map.set(item.term, { pct: item.documentPct, count: item.documentCount });
    }
    for (const item of intel.unigrams.slice(0, 18)) {
      candidateTerms.add(item.term);
    }
    kwByDs.set(ds.id, map);
  }

  const topicGapRows: TopicGapMatrixRow[] = [...candidateTerms]
    .map((term) => {
      const pctByDatasetId: Record<string, number> = {};
      const countByDatasetId: Record<string, number> = {};
      for (const ds of channelsWithTitles) {
        const hit = kwByDs.get(ds.id)?.get(term);
        pctByDatasetId[ds.id] = hit ? Number(hit.pct.toFixed(1)) : 0;
        countByDatasetId[ds.id] = hit ? hit.count : 0;
      }
      const primaryPct = pctByDatasetId[primary.id] ?? 0;
      const compPcts = competitors.map((c) => pctByDatasetId[c.id] ?? 0);
      const competitorMaxPct = compPcts.length > 0 ? Math.max(...compPcts) : 0;
      const competitorAvgPct =
        compPcts.length > 0
          ? Number((compPcts.reduce((a, b) => a + b, 0) / compPcts.length).toFixed(1))
          : 0;
      const gapPp = Number((competitorAvgPct - primaryPct).toFixed(1));

      let status: KeywordGapStatus = 'shared-core';
      if (competitors.length > 0) {
        if (competitorAvgPct >= 4 && (primaryPct === 0 || gapPp >= 3.5)) {
          status = 'competitor-gap';
        } else if (primaryPct >= 4 && -gapPp >= 3.5) {
          status = 'primary-strength';
        }
      }

      return {
        term,
        pctByDatasetId,
        countByDatasetId,
        primaryPct,
        competitorMaxPct,
        competitorAvgPct,
        gapPp,
        status,
      };
    })
    .sort((a, b) => Math.abs(b.gapPp) + b.competitorMaxPct - (Math.abs(a.gapPp) + a.competitorMaxPct))
    .slice(0, 28);

  // 4. Upload Cadence & Schedule Overlap
  const primaryCadence = computeCadenceForDataset(primary, null);
  const primaryWeekPcts = primaryCadence.datedCount > 0 ? primaryCadence.weekdayPcts : null;
  const cadenceSummaries: ChannelCadenceSummary[] = [
    primaryCadence,
    ...competitors.map((c) => computeCadenceForDataset(c, primaryWeekPcts)),
  ];

  return {
    channelsWithTitles,
    primaryDatasetId: primary.id,
    hookMixRows,
    pillarSummaries,
    topicGapRows,
    cadenceSummaries,
  };
}
