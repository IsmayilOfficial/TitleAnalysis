import { TitleRecord } from '../types/analysis';

export interface FunnelTierMetric {
  tierLabel: string;
  minLen: number;
  maxLen: number;
  videoCount: number;
  totalImpressions: number;
  totalViews: number;
  averageCtr: number;
  averageRetention: number;
  averageLength: number;
}

export interface VideoTypeStats {
  count: number;
  meanLength: number;
  medianLength: number;
  totalImpressions: number;
  totalViews: number;
  averageCtr: number;
  averageRetention: number;
}

export interface YouTubeStudioReport {
  hasStudioMetrics: boolean;
  totalVideos: number;
  overall: VideoTypeStats;
  longForm: VideoTypeStats;
  shorts: VideoTypeStats;
  lengthTiers: FunnelTierMetric[];
  bestCtrTier: FunnelTierMetric | null;
  keyTakeaways: string[];
}

export function classifyVideoType(
  title: string,
  durationSeconds?: number,
): 'shorts' | 'long-form' {
  if (/#shorts?\b/i.test(title) || /\b(shorts?)\b/i.test(title)) {
    return 'shorts';
  }
  if (durationSeconds !== undefined && durationSeconds > 0 && durationSeconds <= 60) {
    return 'shorts';
  }
  return 'long-form';
}

function calculateMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function calculateMean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

const LENGTH_BINS: Array<{ label: string; min: number; max: number }> = [
  { label: 'Snappy (< 35 chars)', min: 0, max: 34 },
  { label: 'Punchy (35–49 chars)', min: 35, max: 49 },
  { label: 'Balanced (50–65 chars)', min: 50, max: 65 },
  { label: 'Detailed (66–80 chars)', min: 66, max: 80 },
  { label: 'Extended (> 80 chars)', min: 81, max: 999 },
];

export function computeYouTubeStudioReport(records: TitleRecord[]): YouTubeStudioReport {
  if (!records || records.length === 0) {
    const emptyStats: VideoTypeStats = {
      count: 0,
      meanLength: 0,
      medianLength: 0,
      totalImpressions: 0,
      totalViews: 0,
      averageCtr: 0,
      averageRetention: 0,
    };
    return {
      hasStudioMetrics: false,
      totalVideos: 0,
      overall: emptyStats,
      longForm: emptyStats,
      shorts: emptyStats,
      lengthTiers: [],
      bestCtrTier: null,
      keyTakeaways: ['Import a YouTube Studio CSV to inspect real CTR and retention.'],
    };
  }

  const hasStudioMetrics = records.some(
    (r) => r.impressions !== undefined || r.impressionsCtr !== undefined,
  );

  const buildGroupStats = (subset: TitleRecord[]): VideoTypeStats => {
    if (subset.length === 0) {
      return {
        count: 0,
        meanLength: 0,
        medianLength: 0,
        totalImpressions: 0,
        totalViews: 0,
        averageCtr: 0,
        averageRetention: 0,
      };
    }

    const lengths = subset.map((r) => r.length);
    const meanLength = calculateMean(lengths);
    const medianLength = calculateMedian(lengths);

    let totalImpressions = 0;
    let totalViews = 0;
    const ctrValues: number[] = [];
    const retentionValues: number[] = [];

    for (const r of subset) {
      if (r.impressions !== undefined) totalImpressions += r.impressions;
      if (r.views !== undefined) totalViews += r.views;
      if (r.impressionsCtr !== undefined) {
        ctrValues.push(r.impressionsCtr);
      } else if (r.impressions && r.impressions > 0 && r.views !== undefined) {
        ctrValues.push((r.views / r.impressions) * 100);
      }
      if (r.averagePercentageViewed !== undefined) {
        retentionValues.push(r.averagePercentageViewed);
      }
    }

    return {
      count: subset.length,
      meanLength,
      medianLength,
      totalImpressions,
      totalViews,
      averageCtr: ctrValues.length > 0 ? calculateMean(ctrValues) : 0,
      averageRetention: retentionValues.length > 0 ? calculateMean(retentionValues) : 0,
    };
  };

  const longFormRecords = records.filter(
    (r) => (r.videoType ?? classifyVideoType(r.title, r.durationSeconds)) === 'long-form',
  );
  const shortsRecords = records.filter(
    (r) => (r.videoType ?? classifyVideoType(r.title, r.durationSeconds)) === 'shorts',
  );

  const overall = buildGroupStats(records);
  const longForm = buildGroupStats(longFormRecords);
  const shorts = buildGroupStats(shortsRecords);

  // Compute Length Tiers for CTR & Retention
  const lengthTiers: FunnelTierMetric[] = LENGTH_BINS.map((bin) => {
    const matching = records.filter((r) => r.length >= bin.min && r.length <= bin.max);
    let totalImpressions = 0;
    let totalViews = 0;
    const ctrs: number[] = [];
    const retentions: number[] = [];

    for (const r of matching) {
      if (r.impressions) totalImpressions += r.impressions;
      if (r.views) totalViews += r.views;
      if (r.impressionsCtr !== undefined) {
        ctrs.push(r.impressionsCtr);
      } else if (r.impressions && r.views !== undefined) {
        ctrs.push((r.views / r.impressions) * 100);
      }
      if (r.averagePercentageViewed !== undefined) {
        retentions.push(r.averagePercentageViewed);
      }
    }

    return {
      tierLabel: bin.label,
      minLen: bin.min,
      maxLen: bin.max,
      videoCount: matching.length,
      totalImpressions,
      totalViews,
      averageCtr: ctrs.length > 0 ? calculateMean(ctrs) : 0,
      averageRetention: retentions.length > 0 ? calculateMean(retentions) : 0,
      averageLength: matching.length > 0 ? calculateMean(matching.map((r) => r.length)) : 0,
    };
  }).filter((tier) => tier.videoCount > 0);

  // Best CTR tier (minimum 2 videos to avoid 1-off noise)
  const validTiers = lengthTiers.filter((t) => t.videoCount >= 2 && t.averageCtr > 0);
  const bestCtrTier =
    validTiers.length > 0
      ? [...validTiers].sort((a, b) => b.averageCtr - a.averageCtr)[0]
      : lengthTiers[0] ?? null;

  // Key actionable takeaways
  const keyTakeaways: string[] = [];

  if (shorts.count > 0 && longForm.count > 0) {
    keyTakeaways.push(
      `Dataset mix: ${longForm.count.toLocaleString()} Long-Form titles (avg ${longForm.meanLength.toFixed(0)} chars) vs ${shorts.count.toLocaleString()} Shorts (avg ${shorts.meanLength.toFixed(0)} chars).`,
    );
  }

  if (bestCtrTier && bestCtrTier.averageCtr > 0) {
    keyTakeaways.push(
      `Sweet spot: Titles in "${bestCtrTier.tierLabel}" deliver the highest average CTR (${bestCtrTier.averageCtr.toFixed(1)}%).`,
    );
  }

  if (longForm.meanLength > 65) {
    keyTakeaways.push(
      `Long-Form titles average ${longForm.meanLength.toFixed(0)} characters. Truncation risk is high on YouTube mobile home feeds (~50–60 chars).`,
    );
  }

  if (hasStudioMetrics && overall.averageRetention > 0) {
    keyTakeaways.push(
      `Average retention is ${overall.averageRetention.toFixed(1)}%. Pair punchy titles with matched opening hooks to keep early retention above 60%.`,
    );
  }

  if (keyTakeaways.length === 0) {
    keyTakeaways.push(
      'Shorts and Long-Form videos follow distinct title length sweet spots. Keep Shorts titles concise under 40 characters for maximum feed impact.',
    );
  }

  return {
    hasStudioMetrics,
    totalVideos: records.length,
    overall,
    longForm,
    shorts,
    lengthTiers,
    bestCtrTier,
    keyTakeaways,
  };
}

/**
 * Generates sample YouTube Studio CSV template content for testing or export.
 */
export function generateSampleYouTubeStudioCsv(): string {
  const headers = [
    'Video title',
    'Video publish time',
    'Impressions',
    'Impressions click-through rate (%)',
    'Views',
    'Average percentage viewed (%)',
    'Duration (seconds)',
  ];

  const samples = [
    ['How to Speed Up Postgres Queries by 10x', '2025-01-15', '45200', '8.4', '3796', '52.1', '840'],
    ['React 19 Server Actions in 15 Minutes', '2025-01-22', '38900', '9.2', '3578', '48.6', '910'],
    ['I Built a Fullstack App with Gemini 2.5', '2025-02-01', '62100', '7.8', '4843', '44.3', '1120'],
    ['Stop Using Redux for Local State! #shorts', '2025-02-05', '124000', '12.6', '15624', '74.2', '45'],
    ['The Hidden Cost of Microservices Nobody Mentions', '2025-02-12', '29400', '6.5', '1911', '51.0', '980'],
    ['TypeScript 5.8: Top 3 Features You Need to Know #shorts', '2025-02-18', '98500', '11.4', '11229', '68.5', '58'],
    ['Why Senior Engineers Hate PR Reviews (And How to Fix It)', '2025-02-25', '51300', '8.9', '4565', '47.8', '795'],
    ['Docker Compose Secrets Explained in 60 Seconds #shorts', '2025-03-01', '83000', '13.1', '10873', '76.0', '52'],
    ['How We Scaled to 10M Requests on a Single $20 VPS', '2025-03-08', '74200', '10.5', '7791', '53.4', '1240'],
    ['The 1 Habit That Made Me a 10x Engineer #shorts', '2025-03-15', '145000', '14.2', '20590', '72.1', '38'],
  ];

  return [headers.join(','), ...samples.map((r) => r.join(','))].join('\n');
}
