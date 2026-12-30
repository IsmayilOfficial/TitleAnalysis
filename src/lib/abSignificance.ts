// Statistical significance (two-proportion z-test) and sample size calculator for A/B title experiments

function normalCdf(z: number): number {
  // Abramowitz & Stegun approximation for standard normal CDF
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p =
    d *
    t *
    (0.3193815 +
      t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z >= 0 ? 1 - p : p;
}

function zForConfidence(confidenceLevel: number): number {
  if (confidenceLevel >= 0.99) return 2.5758;
  if (confidenceLevel >= 0.95) return 1.96;
  return 1.6449;
}

function zForPower(power: number): number {
  if (power >= 0.95) return 1.6449;
  if (power >= 0.9) return 1.2816;
  return 0.8416;
}

export interface TwoProportionTestResult {
  ctrA: number; // %
  ctrB: number; // %
  clicksA: number;
  clicksB: number;
  absLiftPp: number; // ctrB - ctrA in percentage points
  relLiftPct: number | null; // (ctrB - ctrA)/ctrA * 100
  zStatistic: number;
  pValue: number;
  ci95LowPp: number;
  ci95HighPp: number;
  significant05: boolean;
  leader: 'A' | 'B' | 'tie';
  verdict: string;
}

/**
 * Computes a two-sided two-proportion z-test comparing CTR rates of Variant A and Variant B
 * given impressions and CTR percentages (0..100).
 */
export function testAbCtrSignificance(
  impressionsA: number,
  ctrPctA: number,
  impressionsB: number,
  ctrPctB: number,
): TwoProportionTestResult | null {
  if (
    !Number.isFinite(impressionsA) ||
    !Number.isFinite(impressionsB) ||
    !Number.isFinite(ctrPctA) ||
    !Number.isFinite(ctrPctB) ||
    impressionsA < 20 ||
    impressionsB < 20 ||
    ctrPctA < 0 ||
    ctrPctA > 100 ||
    ctrPctB < 0 ||
    ctrPctB > 100
  ) {
    return null;
  }

  const pA = ctrPctA / 100;
  const pB = ctrPctB / 100;
  const xA = Math.round(impressionsA * pA);
  const xB = Math.round(impressionsB * pB);

  const pooled = (xA + xB) / (impressionsA + impressionsB);
  const sePooled = Math.sqrt(
    Math.max(1e-12, pooled * (1 - pooled) * (1 / impressionsA + 1 / impressionsB)),
  );
  const seUnpooled = Math.sqrt(
    Math.max(1e-12, (pA * (1 - pA)) / impressionsA + (pB * (1 - pB)) / impressionsB),
  );

  const diff = pB - pA;
  const z = diff / sePooled;
  const pValue = Math.max(0, Math.min(1, 2 * (1 - normalCdf(Math.abs(z)))));
  const ciLow = (diff - 1.96 * seUnpooled) * 100;
  const ciHigh = (diff + 1.96 * seUnpooled) * 100;
  const absLiftPp = diff * 100;
  const relLiftPct = ctrPctA > 0 ? ((ctrPctB - ctrPctA) / ctrPctA) * 100 : null;
  const significant05 = pValue < 0.05;
  const leader: 'A' | 'B' | 'tie' =
    Math.abs(absLiftPp) < 0.01 ? 'tie' : absLiftPp > 0 ? 'B' : 'A';

  const verdict = !significant05
    ? `Not statistically significant (p = ${pValue.toFixed(4)}). Keep testing or treat as inconclusive.`
    : leader === 'B'
      ? `Variant B leads significantly by +${absLiftPp.toFixed(2)} pp (p = ${pValue < 0.0001 ? '< 0.0001' : pValue.toFixed(4)}).`
      : `Variant A leads significantly by +${Math.abs(absLiftPp).toFixed(2)} pp (p = ${pValue < 0.0001 ? '< 0.0001' : pValue.toFixed(4)}).`;

  return {
    ctrA: ctrPctA,
    ctrB: ctrPctB,
    clicksA: xA,
    clicksB: xB,
    absLiftPp,
    relLiftPct,
    zStatistic: z,
    pValue,
    ci95LowPp: ciLow,
    ci95HighPp: ciHigh,
    significant05,
    leader,
    verdict,
  };
}

export interface SampleSizeEstimate {
  baselineCtrPct: number;
  targetCtrPct: number;
  relativeLiftPct: number;
  perVariantImpressions: number;
  totalImpressions: number;
}

/**
 * Estimates required impressions per variant for a two-sided A/B CTR test
 * at the given confidence level (0.90, 0.95, 0.99) and statistical power (0.80, 0.90, 0.95).
 */
export function calculateAbSampleSize(
  baselineCtrPct: number,
  relativeLiftPct: number,
  confidenceLevel = 0.95,
  power = 0.8,
): SampleSizeEstimate | null {
  if (
    !Number.isFinite(baselineCtrPct) ||
    !Number.isFinite(relativeLiftPct) ||
    baselineCtrPct <= 0 ||
    baselineCtrPct >= 100 ||
    relativeLiftPct <= 0
  ) {
    return null;
  }

  const p1 = baselineCtrPct / 100;
  const p2 = Math.min(0.999, p1 * (1 + relativeLiftPct / 100));
  if (Math.abs(p2 - p1) < 1e-6) return null;

  const zAlpha = zForConfidence(confidenceLevel);
  const zBeta = zForPower(power);
  const pBar = (p1 + p2) / 2;

  const term1 = zAlpha * Math.sqrt(2 * pBar * (1 - pBar));
  const term2 = zBeta * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2));
  const nPerVariant = Math.ceil(((term1 + term2) / (p2 - p1)) ** 2);

  return {
    baselineCtrPct,
    targetCtrPct: p2 * 100,
    relativeLiftPct,
    perVariantImpressions: nPerVariant,
    totalImpressions: nPerVariant * 2,
  };
}

import type { AbExperimentEntry } from '../types/analysis';

export interface AbTimelinePoint {
  id: string;
  index: number;
  recordedAt: string;
  label: string;
  viewsA?: number;
  viewsB?: number;
  ctrA?: number;
  ctrB?: number;
  watchShareA?: number;
  watchShareB?: number;
  absLiftPp: number | null; // ctrB - ctrA
  watchDiffPp: number | null; // watchShareB - watchShareA
  pValue: number | null;
  significant05: boolean;
  leader: 'A' | 'B' | 'tie' | null;
  note?: string;
}

/**
 * Normalizes an experiment's time-series checkpoints in chronological order
 * and computes per-checkpoint lift & z-test significance.
 */
export function buildExperimentTimeline(
  exp: AbExperimentEntry,
): AbTimelinePoint[] {
  const rawCheckpoints =
    exp.checkpoints && exp.checkpoints.length > 0
      ? [...exp.checkpoints].sort((a, b) =>
          a.recordedAt.localeCompare(b.recordedAt),
        )
      : exp.ctrA !== undefined ||
          exp.ctrB !== undefined ||
          exp.watchShareA !== undefined ||
          exp.watchShareB !== undefined ||
          exp.viewsA !== undefined ||
          exp.viewsB !== undefined
        ? [
            {
              id: `${exp.id}-snapshot`,
              recordedAt: exp.updatedAt.slice(0, 10) || exp.startDate,
              label: 'Latest',
              viewsA: exp.viewsA,
              viewsB: exp.viewsB,
              ctrA: exp.ctrA,
              ctrB: exp.ctrB,
              watchShareA: exp.watchShareA,
              watchShareB: exp.watchShareB,
            },
          ]
        : [];

  return rawCheckpoints.map((cp, idx) => {
    const absLiftPp =
      cp.ctrA !== undefined && cp.ctrB !== undefined
        ? Number((cp.ctrB - cp.ctrA).toFixed(3))
        : null;
    const watchDiffPp =
      cp.watchShareA !== undefined && cp.watchShareB !== undefined
        ? Number((cp.watchShareB - cp.watchShareA).toFixed(3))
        : null;

    const sig =
      cp.viewsA !== undefined &&
      cp.viewsB !== undefined &&
      cp.ctrA !== undefined &&
      cp.ctrB !== undefined
        ? testAbCtrSignificance(cp.viewsA, cp.ctrA, cp.viewsB, cp.ctrB)
        : null;

    let leader: 'A' | 'B' | 'tie' | null = sig?.leader ?? null;
    if (!leader && absLiftPp !== null) {
      leader = Math.abs(absLiftPp) < 0.05 ? 'tie' : absLiftPp > 0 ? 'B' : 'A';
    } else if (!leader && watchDiffPp !== null) {
      leader = Math.abs(watchDiffPp) < 0.1 ? 'tie' : watchDiffPp > 0 ? 'B' : 'A';
    }

    return {
      id: cp.id,
      index: idx,
      recordedAt: cp.recordedAt,
      label: cp.label?.trim() || `Check-in ${idx + 1}`,
      viewsA: cp.viewsA,
      viewsB: cp.viewsB,
      ctrA: cp.ctrA,
      ctrB: cp.ctrB,
      watchShareA: cp.watchShareA,
      watchShareB: cp.watchShareB,
      absLiftPp,
      watchDiffPp,
      pValue: sig ? sig.pValue : null,
      significant05: sig ? sig.significant05 : false,
      leader,
      note: cp.note,
    };
  });
}

export interface AbPortfolioRow {
  id: string;
  label: string;
  startDate: string;
  status: 'running' | 'completed';
  checkpointCount: number;
  lenA: number;
  lenB: number;
  ctrA?: number;
  ctrB?: number;
  watchShareA?: number;
  watchShareB?: number;
  absLiftPp: number | null;
  pValue: number | null;
  significant05: boolean;
  effectiveWinner: 'A' | 'B' | 'tie' | null;
}

export interface AbPortfolioSummary {
  totalCount: number;
  runningCount: number;
  completedCount: number;
  significantCount: number;
  winnerACount: number;
  winnerBCount: number;
  tieCount: number;
  avgWinningLiftPp: number | null;
  avgWinnerLength: number | null;
  avgLoserLength: number | null;
  rowsChronological: AbPortfolioRow[];
}

export function summarizeAbExperiments(
  experiments: AbExperimentEntry[],
): AbPortfolioSummary {
  const rows: AbPortfolioRow[] = [...experiments]
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((exp) => {
      const timeline = buildExperimentTimeline(exp);
      const latest = timeline[timeline.length - 1];
      const ctrA = latest?.ctrA ?? exp.ctrA;
      const ctrB = latest?.ctrB ?? exp.ctrB;
      const viewsA = latest?.viewsA ?? exp.viewsA;
      const viewsB = latest?.viewsB ?? exp.viewsB;
      const watchShareA = latest?.watchShareA ?? exp.watchShareA;
      const watchShareB = latest?.watchShareB ?? exp.watchShareB;

      const sig =
        viewsA !== undefined &&
        viewsB !== undefined &&
        ctrA !== undefined &&
        ctrB !== undefined
          ? testAbCtrSignificance(viewsA, ctrA, viewsB, ctrB)
          : null;

      const absLiftPp =
        ctrA !== undefined && ctrB !== undefined
          ? Number((ctrB - ctrA).toFixed(3))
          : null;

      const effectiveWinner: 'A' | 'B' | 'tie' | null =
        exp.winner ??
        (sig?.significant05 ? sig.leader : null);

      return {
        id: exp.id,
        label: exp.label,
        startDate: exp.startDate,
        status: exp.status,
        checkpointCount: timeline.length,
        lenA: [...exp.variantA.trim()].length,
        lenB: [...exp.variantB.trim()].length,
        ctrA,
        ctrB,
        watchShareA,
        watchShareB,
        absLiftPp,
        pValue: sig?.pValue ?? null,
        significant05: sig?.significant05 ?? false,
        effectiveWinner,
      };
    });

  const winnerLifts: number[] = [];
  const winnerLens: number[] = [];
  const loserLens: number[] = [];
  let winnerACount = 0;
  let winnerBCount = 0;
  let tieCount = 0;

  for (const r of rows) {
    if (r.effectiveWinner === 'A') {
      winnerACount++;
      winnerLens.push(r.lenA);
      loserLens.push(r.lenB);
      if (r.absLiftPp !== null) winnerLifts.push(Math.abs(r.absLiftPp));
    } else if (r.effectiveWinner === 'B') {
      winnerBCount++;
      winnerLens.push(r.lenB);
      loserLens.push(r.lenA);
      if (r.absLiftPp !== null) winnerLifts.push(Math.abs(r.absLiftPp));
    } else if (r.effectiveWinner === 'tie') {
      tieCount++;
    }
  }

  return {
    totalCount: rows.length,
    runningCount: rows.filter((r) => r.status === 'running').length,
    completedCount: rows.filter((r) => r.status === 'completed').length,
    significantCount: rows.filter((r) => r.significant05).length,
    winnerACount,
    winnerBCount,
    tieCount,
    avgWinningLiftPp:
      winnerLifts.length > 0
        ? winnerLifts.reduce((a, b) => a + b, 0) / winnerLifts.length
        : null,
    avgWinnerLength:
      winnerLens.length > 0
        ? winnerLens.reduce((a, b) => a + b, 0) / winnerLens.length
        : null,
    avgLoserLength:
      loserLens.length > 0
        ? loserLens.reduce((a, b) => a + b, 0) / loserLens.length
        : null,
    rowsChronological: rows,
  };
}
