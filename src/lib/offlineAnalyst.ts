import { AnalystResponsePayload } from '../types/analysis';

export interface OfflineAnalystContext {
  datasetName: string;
  provenance: string;
  rowCount: number;
  mean: number;
  median: number;
  std: number;
  min: number;
  max: number;
  q1: number;
  q3: number;
  iqr: number;
  skewness: number | null;
  outliers: {
    lowerFence: number;
    upperFence: number;
    lowerOutlierCount: number;
    upperOutlierCount: number;
    totalOutlierCount: number;
  };
  topKeywords: Array<{ term: string; count: number; pct: number }>;
  patterns: Array<{ label: string; count: number; pct: number; meanLength: number }>;
  outcomeSummary?: {
    outcomeColumn: string;
    validOutcomeCount: number;
    pearsonR: number | null;
    spearmanRho: number | null;
    logRSquared: number | null;
    topOutcomeKeywords: Array<{ term: string; medianOutcome: number; outcomeCount: number }>;
  };
  regressionSummary?: {
    rSquared: number;
    adjustedRSquared: number;
    fPValue: number;
    outcomeLabel: string;
    vifWarnings?: Array<{ label: string; vif: number; level: string }>;
  };
  heatmapSummary?: {
    hasTimeOfDay: boolean;
    topDayLabel?: string;
    topDayCount?: number;
    topHourUtc?: number;
    topCellCount?: number;
  };
  keywordTrendsSummary?: {
    risingTerms: Array<{ term: string; deltaPp: number }>;
    fadingTerms: Array<{ term: string; deltaPp: number }>;
  };
  pillarsSummary?: {
    clusteredCount: number;
    totalTitles: number;
    pillars: Array<{
      label: string;
      count: number;
      sharePct: number;
      meanLength: number;
      medianOutcome: number | null;
    }>;
  };
  hooksSummary?: {
    outcomeLabel: string;
    archetypes: Array<{
      label: string;
      count: number;
      sharePct: number;
      meanLength: number;
      medianOutcome: number | null;
      liftVsRestPct: number | null;
    }>;
  };
  projectionSummary?: {
    snapshotCount: number;
    spanDays: number;
    sameDayWarning: boolean;
    lengthMetricLabel?: string;
    latestLength?: number;
    projectedDay30Length?: number;
    projectedDelta30Chars?: number;
    outcomeMetricLabel?: string;
    latestOutcome?: number;
    projectedDay30Outcome?: number;
    summaryText: string;
  };
  comparisonDataset?: {
    name: string;
    mean: number;
    median: number;
    welch: { meanDiff: number; pValue: number; significant05: boolean } | null;
  };
}

/**
 * Generates a deterministic, statistics-grounded summary locally in the browser
 * when the server-side AI endpoint is unavailable or unconfigured.
 */
export function buildOfflineAnalystBriefing(
  question: string,
  ctx: OfflineAnalystContext,
): AnalystResponsePayload {
  const q = question.toLowerCase();
  const facts: string[] = [
    `Sample size: ${ctx.rowCount.toLocaleString()} titles | Mean: ${ctx.mean.toFixed(1)} chars | Median: ${ctx.median.toFixed(1)} chars | SD: ${ctx.std.toFixed(1)}.`,
    `Middle 50% (IQR): ${ctx.q1.toFixed(0)}–${ctx.q3.toFixed(0)} chars (IQR = ${ctx.iqr.toFixed(1)}, range ${ctx.min}–${ctx.max}).`,
    `Tukey outliers (1.5×IQR): ${ctx.outliers.totalOutlierCount.toLocaleString()} total (${ctx.outliers.lowerOutlierCount} short < ${ctx.outliers.lowerFence.toFixed(1)}, ${ctx.outliers.upperOutlierCount} long > ${ctx.outliers.upperFence.toFixed(1)}).`,
  ];

  const paragraphs: string[] = [
    `Offline statistical summary for "${ctx.datasetName}" (no external AI key required). Titles average ${ctx.mean.toFixed(1)} characters with a median of ${ctx.median.toFixed(1)} and an interquartile range of ${ctx.q1.toFixed(0)}–${ctx.q3.toFixed(0)} characters.`,
  ];

  const suggestions: string[] = [
    `Use the IQR band (${Math.round(ctx.q1)}–${Math.round(ctx.q3)} chars) as a descriptive reference point rather than a hard publishing rule.`,
  ];

  const caveats: string[] = [
    'Generated deterministically from computed browser statistics because the server AI service is unconfigured or offline.',
  ];

  if (ctx.provenance === 'synthetic-baseline') {
    caveats.push('This dataset is a synthetic baseline reconstructed from summary metrics and contains no raw title text.');
  }

  if (ctx.skewness !== null) {
    const shape =
      ctx.skewness > 0.5 ? 'right-skewed' : ctx.skewness < -0.5 ? 'left-skewed' : 'approximately symmetric';
    facts.push(`Skewness: ${ctx.skewness >= 0 ? '+' : ''}${ctx.skewness.toFixed(3)} (${shape}).`);
  }

  if (ctx.outcomeSummary && (q.includes('view') || q.includes('outcome') || q.includes('correl') || q.includes('like') || q.includes('pattern') || !q.includes('outlier'))) {
    const os = ctx.outcomeSummary;
    const rhoStr = os.spearmanRho !== null ? os.spearmanRho.toFixed(3) : 'n/a';
    const rStr = os.pearsonR !== null ? os.pearsonR.toFixed(3) : 'n/a';
    paragraphs.push(
      `Across ${os.validOutcomeCount.toLocaleString()} records with "${os.outcomeColumn}", length shows Spearman rho = ${rhoStr} and Pearson r = ${rStr}${os.logRSquared !== null ? ` (log10 R² = ${os.logRSquared.toFixed(3)})` : ''}.`,
    );
    facts.push(`Outcome (${os.outcomeColumn}): Spearman rho = ${rhoStr}, Pearson r = ${rStr}.`);
    if (os.topOutcomeKeywords.length > 0) {
      facts.push(
        `Highest-median outcome terms: ${os.topOutcomeKeywords.slice(0, 4).map((k) => `${k.term} (${Math.round(k.medianOutcome).toLocaleString()})`).join(', ')}.`,
      );
    }
    caveats.push('Observed correlations and median differences are descriptive associations only and do not imply causality.');
  }

  if (ctx.regressionSummary) {
    const rs = ctx.regressionSummary;
    facts.push(
      `Multiple OLS regression (log10 ${rs.outcomeLabel}): R² = ${rs.rSquared.toFixed(3)}, Adj. R² = ${rs.adjustedRSquared.toFixed(3)}, F p = ${rs.fPValue < 0.0001 ? '< 0.0001' : rs.fPValue.toFixed(4)}.`,
    );
    if (rs.vifWarnings && rs.vifWarnings.length > 0) {
      facts.push(
        `Multicollinearity warnings (VIF ≥ 5): ${rs.vifWarnings.map((w) => `${w.label} (${w.vif.toFixed(1)})`).join(', ')}.`,
      );
      suggestions.push('Interpret individual regression coefficients cautiously when multicollinearity warnings are active.');
    }
  }

  if (ctx.heatmapSummary?.topDayLabel) {
    const h = ctx.heatmapSummary;
    facts.push(
      h.hasTimeOfDay && h.topHourUtc !== undefined
        ? `Peak publishing slot: ${h.topDayLabel} ${String(h.topHourUtc).padStart(2, '0')}:00 UTC (${h.topCellCount ?? 0} titles).`
        : `Peak publishing day: ${h.topDayLabel} (${h.topDayCount ?? 0} titles; date-only timestamps).`,
    );
  }

  if (ctx.keywordTrendsSummary) {
    const kt = ctx.keywordTrendsSummary;
    if (kt.risingTerms.length > 0) {
      facts.push(
        `Rising keywords: ${kt.risingTerms.slice(0, 4).map((t) => `${t.term} (+${t.deltaPp.toFixed(1)} pp)`).join(', ')}.`,
      );
    }
    if (kt.fadingTerms.length > 0) {
      facts.push(
        `Fading keywords: ${kt.fadingTerms.slice(0, 4).map((t) => `${t.term} (${t.deltaPp.toFixed(1)} pp)`).join(', ')}.`,
      );
    }
  }

  if (ctx.pillarsSummary && ctx.pillarsSummary.pillars.length > 0) {
    const topPillar = ctx.pillarsSummary.pillars[0];
    facts.push(
      `Content pillars (${ctx.pillarsSummary.clusteredCount}/${ctx.pillarsSummary.totalTitles} clustered): top cluster "${topPillar.label}" (${topPillar.count} titles, ${topPillar.sharePct.toFixed(1)}%${topPillar.medianOutcome !== null ? `, median outcome ${Math.round(topPillar.medianOutcome).toLocaleString()}` : ''}).`,
    );
  }

  if (ctx.hooksSummary && ctx.hooksSummary.archetypes.length > 0) {
    const topHook =
      ctx.hooksSummary.archetypes.find((a) => a.liftVsRestPct !== null) ??
      ctx.hooksSummary.archetypes[0];
    if (topHook) {
      facts.push(
        `Hook archetypes: "${topHook.label}" appears in ${topHook.count} titles (${topHook.sharePct.toFixed(1)}%${topHook.liftVsRestPct !== null ? `, ${topHook.liftVsRestPct >= 0 ? '+' : ''}${topHook.liftVsRestPct.toFixed(1)}% median ${ctx.hooksSummary.outcomeLabel} lift vs. rest` : ''}).`,
      );
    }
  }

  if (ctx.projectionSummary) {
    const ps = ctx.projectionSummary;
    facts.push(
      `30-day Snapshot Projection (${ps.snapshotCount} snapshots over ${ps.spanDays.toFixed(1)}d): ${ps.summaryText}`,
    );
    paragraphs.push(ps.summaryText);
  }

  if (ctx.comparisonDataset) {
    const cd = ctx.comparisonDataset;
    paragraphs.push(
      `Compared against "${cd.name}" (mean ${cd.mean.toFixed(1)}, median ${cd.median.toFixed(1)}), the active dataset differs by ${(ctx.mean - cd.mean >= 0 ? '+' : '')}${(ctx.mean - cd.mean).toFixed(1)} mean characters${cd.welch ? ` (Welch p = ${cd.welch.pValue < 0.0001 ? '< 0.0001' : cd.welch.pValue.toFixed(4)})` : ''}.`,
    );
  }

  if (ctx.topKeywords.length > 0) {
    suggestions.push(
      `Most frequent terms include ${ctx.topKeywords.slice(0, 5).map((k) => `"${k.term}"`).join(', ')} — inspect their matching titles in Keywords before drafting.`,
    );
  }

  return {
    answer: paragraphs.join(' '),
    factualEvidence: facts,
    suggestions,
    caveats,
  };
}
