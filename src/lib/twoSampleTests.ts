export type EffectMagnitude = 'Negligible' | 'Small' | 'Medium' | 'Large';

export interface WelchTTestResult {
  meanDiff: number; // mean(sampleB) - mean(sampleA)
  tStatistic: number;
  df: number;
  pValue: number;
  ci95Low: number;
  ci95High: number;
  cohensD: number; // standardized mean difference (B - A) / s_pooled
  hedgesG: number; // small-sample bias-corrected Cohen's d
  magnitude: EffectMagnitude;
  significant05: boolean;
  significant01: boolean;
}

export interface MannWhitneyResult {
  uStatistic: number; // min(U1, U2)
  u1: number; // A rank-sum U
  u2: number; // B rank-sum U
  zScore: number; // tie-corrected & continuity-corrected z (direction: B vs A)
  pValue: number; // two-tailed asymptotic normal p-value
  rankBiserialR: number; // positive when B tends greater than A
  magnitude: EffectMagnitude;
  tieCorrected: boolean;
  significant05: boolean;
  significant01: boolean;
}

export interface TwoSampleComparisonResult {
  referenceName: string;
  targetName: string;
  nRef: number;
  nTarget: number;
  welch: WelchTTestResult | null;
  mannWhitney: MannWhitneyResult | null;
  interpretation: string;
}

/**
 * Lanczos approximation for ln(Gamma(z)) for z > 0.
 */
export function logGamma(z: number): number {
  const coeffs = [
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return (
      Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z)
    );
  }
  let x = 0.99999999999980993;
  const zm = z - 1;
  for (let i = 0; i < coeffs.length; i++) {
    x += coeffs[i] / (zm + i + 1);
  }
  const t = zm + coeffs.length - 0.5;
  return (
    0.5 * Math.log(2 * Math.PI) +
    (zm + 0.5) * Math.log(t) -
    t +
    Math.log(x)
  );
}

/**
 * Continued fraction evaluation for regularized incomplete beta function I_x(a, b).
 */
function betaContinuedFraction(a: number, b: number, x: number): number {
  const maxIter = 200;
  const eps = 3e-12;
  const fpMin = 1e-30;

  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpMin) d = fpMin;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= maxIter; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    h *= d * c;

    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    const del = d * c;
    h *= del;

    if (Math.abs(del - 1) < eps) break;
  }

  return h;
}

/**
 * Regularized incomplete beta function I_x(a, b).
 */
export function regularizedIncompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  const bt = Math.exp(
    logGamma(a + b) -
      logGamma(a) -
      logGamma(b) +
      a * Math.log(x) +
      b * Math.log(1 - x),
  );

  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betaContinuedFraction(a, b, x)) / a;
  }
  return 1 - (bt * betaContinuedFraction(b, a, 1 - x)) / b;
}

/**
 * Two-tailed Student's t-distribution p-value for statistic t and degrees of freedom df.
 */
export function studentTTwoTailedPValue(t: number, df: number): number {
  if (!Number.isFinite(t) || !Number.isFinite(df) || df <= 0) return 1;
  const x = df / (df + t * t);
  const p = regularizedIncompleteBeta(df / 2, 0.5, x);
  return Math.max(0, Math.min(1, p));
}

/**
 * Approximate inverse Student's t critical value for 95% two-tailed confidence interval.
 */
function tCritical95(df: number): number {
  if (df >= 1000) return 1.96;
  // Binary search using regularizedIncompleteBeta for precision
  let low = 1.95;
  let high = 12.71; // df = 1 is ~12.706
  if (df < 1) return 12.71;
  for (let i = 0; i < 42; i++) {
    const mid = (low + high) / 2;
    const p = studentTTwoTailedPValue(mid, df);
    if (p > 0.05) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/**
 * Complementary error function erfc(x) via Abramowitz & Stegun 7.1.26.
 */
function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const ans =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t *
                                  (1.48851587 +
                                    t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? ans : 2 - ans;
}

export function normalTwoTailedPValue(z: number): number {
  if (!Number.isFinite(z)) return 1;
  return Math.max(0, Math.min(1, erfc(Math.abs(z) / Math.SQRT2)));
}

function sampleMeanAndVar(values: number[]): { mean: number; variance: number } {
  const n = values.length;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += values[i];
  const mean = sum / n;
  let sq = 0;
  for (let i = 0; i < n; i++) {
    const d = values[i] - mean;
    sq += d * d;
  }
  return { mean, variance: n > 1 ? sq / (n - 1) : 0 };
}

function classifyCohensD(absD: number): EffectMagnitude {
  if (absD < 0.2) return 'Negligible';
  if (absD < 0.5) return 'Small';
  if (absD < 0.8) return 'Medium';
  return 'Large';
}

function classifyRankBiserial(absR: number): EffectMagnitude {
  if (absR < 0.1) return 'Negligible';
  if (absR < 0.3) return 'Small';
  if (absR < 0.5) return 'Medium';
  return 'Large';
}

export function runWelchTTest(
  reference: number[],
  target: number[],
): WelchTTestResult | null {
  const n1 = reference.length;
  const n2 = target.length;
  if (n1 < 2 || n2 < 2) return null;

  const { mean: m1, variance: v1 } = sampleMeanAndVar(reference);
  const { mean: m2, variance: v2 } = sampleMeanAndVar(target);
  const meanDiff = m2 - m1;

  const se1 = v1 / n1;
  const se2 = v2 / n2;
  const seTotal = se1 + se2;

  if (seTotal === 0) {
    return {
      meanDiff,
      tStatistic: meanDiff === 0 ? 0 : Math.sign(meanDiff) * Infinity,
      df: n1 + n2 - 2,
      pValue: meanDiff === 0 ? 1 : 0,
      ci95Low: meanDiff,
      ci95High: meanDiff,
      cohensD: 0,
      hedgesG: 0,
      magnitude: 'Negligible',
      significant05: meanDiff !== 0,
      significant01: meanDiff !== 0,
    };
  }

  const se = Math.sqrt(seTotal);
  const tStatistic = meanDiff / se;

  const dfNum = seTotal * seTotal;
  const dfDen =
    (se1 * se1) / (n1 - 1) + (se2 * se2) / (n2 - 1);
  const df = dfDen > 0 ? dfNum / dfDen : n1 + n2 - 2;

  const pValue = studentTTwoTailedPValue(tStatistic, df);
  const tCrit = tCritical95(df);

  // Pooled standard deviation for Cohen's d & Hedges' g
  const pooledVar =
    ((n1 - 1) * v1 + (n2 - 1) * v2) / (n1 + n2 - 2);
  const pooledSd = Math.sqrt(Math.max(0, pooledVar));
  const cohensD = pooledSd > 0 ? meanDiff / pooledSd : 0;
  const jCorrection = 1 - 3 / (4 * (n1 + n2 - 2) - 1);
  const hedgesG = cohensD * jCorrection;

  return {
    meanDiff,
    tStatistic,
    df,
    pValue,
    ci95Low: meanDiff - tCrit * se,
    ci95High: meanDiff + tCrit * se,
    cohensD,
    hedgesG,
    magnitude: classifyCohensD(Math.abs(hedgesG)),
    significant05: pValue < 0.05,
    significant01: pValue < 0.01,
  };
}

export function runMannWhitneyUTest(
  reference: number[],
  target: number[],
): MannWhitneyResult | null {
  const n1 = reference.length;
  const n2 = target.length;
  if (n1 < 1 || n2 < 1) return null;

  const nTotal = n1 + n2;
  // Combine into sortable array: [value, group (0 = ref, 1 = target)]
  const combined: Array<{ v: number; g: 0 | 1 }> = new Array(nTotal);
  for (let i = 0; i < n1; i++) combined[i] = { v: reference[i], g: 0 };
  for (let i = 0; i < n2; i++) combined[n1 + i] = { v: target[i], g: 1 };

  combined.sort((a, b) => a.v - b.v);

  let rankSumTarget = 0;
  let tieSum = 0;
  let hasTies = false;

  let i = 0;
  while (i < nTotal) {
    let j = i + 1;
    while (j < nTotal && combined[j].v === combined[i].v) {
      j++;
    }
    const tieSize = j - i;
    if (tieSize > 1) {
      hasTies = true;
      tieSum += tieSize * tieSize * tieSize - tieSize;
    }
    // 1-based average rank for [i..j-1]
    const avgRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) {
      if (combined[k].g === 1) {
        rankSumTarget += avgRank;
      }
    }
    i = j;
  }

  const maxU = n1 * n2;
  const u2 = rankSumTarget - (n2 * (n2 + 1)) / 2;
  const u1 = maxU - u2;
  const uStatistic = Math.min(u1, u2);

  const muU = maxU / 2;
  const tieCorrection =
    nTotal > 1 ? 1 - tieSum / (nTotal * (nTotal * nTotal - 1)) : 1;
  const varU = (maxU * (nTotal + 1) * Math.max(0, tieCorrection)) / 12;

  let zScore = 0;
  let pValue = 1;
  if (varU > 0) {
    const diff = u2 - muU;
    // Continuity correction of 0.5 toward zero
    const adjusted =
      Math.abs(diff) > 0.5 ? diff - Math.sign(diff) * 0.5 : 0;
    zScore = adjusted / Math.sqrt(varU);
    pValue = normalTwoTailedPValue(zScore);
  }

  // Rank-biserial correlation signed so positive = target tends longer than reference
  const rankBiserialR = (2 * u2) / maxU - 1;

  return {
    uStatistic,
    u1,
    u2,
    zScore,
    pValue,
    rankBiserialR,
    magnitude: classifyRankBiserial(Math.abs(rankBiserialR)),
    tieCorrected: hasTies,
    significant05: pValue < 0.05,
    significant01: pValue < 0.01,
  };
}

export function formatPValue(p: number): string {
  if (!Number.isFinite(p)) return 'N/A';
  if (p < 0.0001) return '< 0.0001';
  if (p < 0.001) return p.toFixed(4);
  if (p < 0.01) return p.toFixed(4);
  return p.toFixed(3);
}

export function compareTwoSamples(
  referenceName: string,
  reference: number[],
  targetName: string,
  target: number[],
): TwoSampleComparisonResult {
  const welch = runWelchTTest(reference, target);
  const mannWhitney = runMannWhitneyUTest(reference, target);

  let interpretation = 'Insufficient observations to compute two-sample hypothesis tests.';
  if (welch && mannWhitney) {
    const direction =
      welch.meanDiff > 0 ? 'longer' : welch.meanDiff < 0 ? 'shorter' : 'identical in average length';
    if (welch.significant05 && welch.magnitude === 'Negligible') {
      interpretation = `${targetName} is statistically different from ${referenceName} (Welch p = ${formatPValue(welch.pValue)}), yet the practical effect size is negligible (Hedges' g = ${welch.hedgesG.toFixed(2)}). Large sample sizes can surface tiny shifts as statistically significant.`;
    } else if (welch.significant05) {
      interpretation = `${targetName} titles average ${Math.abs(welch.meanDiff).toFixed(1)} chars ${direction} than ${referenceName} with a ${welch.magnitude.toLowerCase()} effect size (Hedges' g = ${welch.hedgesG.toFixed(2)}, Welch p = ${formatPValue(welch.pValue)}, Mann-Whitney p = ${formatPValue(mannWhitney.pValue)}).`;
    } else {
      interpretation = `No statistically significant difference in mean length was detected between ${targetName} and ${referenceName} at α = 0.05 (Welch p = ${formatPValue(welch.pValue)}, Mann-Whitney p = ${formatPValue(mannWhitney.pValue)}).`;
    }
  }

  return {
    referenceName,
    targetName,
    nRef: reference.length,
    nTarget: target.length,
    welch,
    mannWhitney,
    interpretation,
  };
}
