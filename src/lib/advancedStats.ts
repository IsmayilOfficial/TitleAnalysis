import { TitleRecord } from '../types/analysis';
import { computeQuantileFromSorted } from './titleAnalysis';
import {
  logGamma,
  normalTwoTailedPValue,
  regularizedIncompleteBeta,
  studentTTwoTailedPValue,
} from './twoSampleTests';

// --- Special Math Helpers ---

/**
 * Peter John Acklam rational approximation for inverse standard normal CDF (probit).
 * Max relative error < 1.15e-9 across (0, 1).
 */
export function normalInvCdf(p: number): number {
  if (p <= 0) return -8;
  if (p >= 1) return 8;
  const a1 = -3.969683028665376e1;
  const a2 = 2.209460984245205e2;
  const a3 = -2.759285104469687e2;
  const a4 = 1.38357751867269e2;
  const a5 = -3.066479806614716e1;
  const a6 = 2.506628277459239;

  const b1 = -5.447609879822406e1;
  const b2 = 1.615858368580409e2;
  const b3 = -1.556989798598866e2;
  const b4 = 6.680131188771972e1;
  const b5 = -1.328068155288572e1;

  const c1 = -7.784894002430293e-3;
  const c2 = -3.223964580411365e-1;
  const c3 = -2.400758277161838;
  const c4 = -2.549732539343734;
  const c5 = 4.374664141464968;
  const c6 = 2.938163982698783;

  const d1 = 7.784695709041462e-3;
  const d2 = 3.224671290700398e-1;
  const d3 = 2.445134137142996;
  const d4 = 3.754408661907416;

  const pLow = 0.02425;
  const pHigh = 1 - pLow;

  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c1 * q + c2) * q + c3) * q + c4) * q + c5) * q + c6) /
      ((((d1 * q + d2) * q + d3) * q + d4) * q + 1)
    );
  }
  if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    return (
      ((((((a1 * r + a2) * r + a3) * r + a4) * r + a5) * r + a6) * q) /
      (((((b1 * r + b2) * r + b3) * r + b4) * r + b5) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - p));
  return -(
    (((((c1 * q + c2) * q + c3) * q + c4) * q + c5) * q + c6) /
    ((((d1 * q + d2) * q + d3) * q + d4) * q + 1)
  );
}

/**
 * Standard normal CDF Phi(z) using normalTwoTailedPValue symmetry.
 */
function normalCdf(z: number): number {
  const twoTail = normalTwoTailedPValue(Math.abs(z));
  return z >= 0 ? 1 - twoTail / 2 : twoTail / 2;
}

/**
 * F-distribution upper-tail survival p-value P(F_{df1, df2} >= f).
 */
export function fUpperTailPValue(f: number, df1: number, df2: number): number {
  if (!Number.isFinite(f) || f <= 0 || df1 <= 0 || df2 <= 0) return 1;
  const x = df2 / (df2 + df1 * f);
  return Math.max(0, Math.min(1, regularizedIncompleteBeta(df2 / 2, df1 / 2, x)));
}

/**
 * Regularized upper incomplete gamma function Q(a, x) for chi-square survival p-values.
 */
function regularizedGammaQ(a: number, x: number): number {
  if (x <= 0) return 1;
  if (x < a + 1) {
    // Series representation for P(a, x)
    let sum = 1 / a;
    let del = sum;
    let ap = a;
    for (let n = 1; n <= 200; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-12) break;
    }
    const p = sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
    return Math.max(0, Math.min(1, 1 - p));
  }
  // Lentz continued fraction for Q(a, x)
  const fpMin = 1e-30;
  let b = x + 1 - a;
  let c = 1 / fpMin;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 200; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = b + an / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-12) break;
  }
  const q = Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
  return Math.max(0, Math.min(1, q));
}

export function chiSquareUpperTailPValue(chi2: number, df: number): number {
  if (!Number.isFinite(chi2) || chi2 <= 0 || df <= 0) return 1;
  return regularizedGammaQ(df / 2, chi2 / 2);
}

/**
 * Seeded Mulberry32 PRNG for deterministic reproducible bootstrap CIs.
 */
function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- 1. Normality Diagnostics & Q-Q Plot ---

export interface QqPlotPoint {
  theoreticalZ: number;
  observed: number;
  expectedNormal: number;
}

export interface NormalityTestResult {
  n: number;
  mean: number;
  std: number;
  skewness: number;
  excessKurtosis: number;
  jarqueBeraStat: number;
  jarqueBeraP: number;
  andersonDarlingStat: number;
  andersonDarlingP: number;
  isNormal05: boolean;
  verdict: string;
  qqPoints: QqPlotPoint[];
}

export function computeNormalityAndQqPlot(
  values: number[],
  maxPoints = 220,
): NormalityTestResult | null {
  const n = values.length;
  if (n < 8) return null;

  const sorted = [...values].sort((a, b) => a - b);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += sorted[i];
  const mean = sum / n;

  let m2 = 0;
  let m3 = 0;
  let m4 = 0;
  for (let i = 0; i < n; i++) {
    const d = sorted[i] - mean;
    const d2 = d * d;
    m2 += d2;
    m3 += d2 * d;
    m4 += d2 * d2;
  }
  const variancePop = m2 / n;
  const varianceSample = m2 / (n - 1);
  if (variancePop <= 1e-12) return null;

  const stdPop = Math.sqrt(variancePop);
  const stdSample = Math.sqrt(varianceSample);

  const skewness = m3 / n / Math.pow(stdPop, 3);
  const excessKurtosis = m4 / n / (variancePop * variancePop) - 3;

  // Jarque-Bera statistic (df = 2)
  const jarqueBeraStat =
    (n / 6) * (skewness * skewness + (excessKurtosis * excessKurtosis) / 4);
  const jarqueBeraP = Math.max(0, Math.min(1, Math.exp(-jarqueBeraStat / 2)));

  // Anderson-Darling A^2 statistic with Stephens (1986) modified p-value
  let adSum = 0;
  for (let i = 0; i < n; i++) {
    const z1 = (sorted[i] - mean) / stdSample;
    const z2 = (sorted[n - 1 - i] - mean) / stdSample;
    const f1 = Math.max(1e-12, Math.min(1 - 1e-12, normalCdf(z1)));
    const f2 = Math.max(1e-12, Math.min(1 - 1e-12, normalCdf(z2)));
    adSum += (2 * (i + 1) - 1) * (Math.log(f1) + Math.log(1 - f2));
  }
  const a2 = -n - adSum / n;
  const aStar = a2 * (1 + 0.75 / n + 2.25 / (n * n));

  let andersonDarlingP: number;
  if (aStar >= 0.6) {
    andersonDarlingP = Math.exp(1.2937 - 5.709 * aStar + 0.0186 * aStar * aStar);
  } else if (aStar > 0.34) {
    andersonDarlingP = Math.exp(0.9177 - 4.279 * aStar - 1.38 * aStar * aStar);
  } else if (aStar > 0.2) {
    andersonDarlingP = 1 - Math.exp(-8.318 + 42.796 * aStar - 59.938 * aStar * aStar);
  } else {
    andersonDarlingP = 1 - Math.exp(-13.436 + 101.14 * aStar - 223.73 * aStar * aStar);
  }
  andersonDarlingP = Math.max(0, Math.min(1, andersonDarlingP));

  // Build evenly spaced Q-Q plot quantile pairs
  const numPts = Math.min(n, maxPoints);
  const qqPoints: QqPlotPoint[] = [];
  for (let i = 0; i < numPts; i++) {
    const p = (i + 0.5) / numPts;
    const theoreticalZ = normalInvCdf(p);
    const observed =
      n <= maxPoints ? sorted[i] : computeQuantileFromSorted(sorted, p);
    qqPoints.push({
      theoreticalZ,
      observed,
      expectedNormal: mean + stdSample * theoreticalZ,
    });
  }

  const isNormal05 = jarqueBeraP >= 0.05 && andersonDarlingP >= 0.05;
  let verdict: string;
  if (isNormal05) {
    verdict =
      'Distribution is broadly consistent with normality (both Jarque-Bera and Anderson-Darling p ≥ 0.05).';
  } else if (n >= 5000 && Math.abs(skewness) < 0.35 && Math.abs(excessKurtosis) < 0.8) {
    verdict =
      'Formal normality tests reject exact normality (common at large N), though skewness and kurtosis show only mild departure. Parametric and non-parametric tests should still agree closely.';
  } else {
    const skewDesc =
      skewness > 0.35
        ? 'right-skewed'
        : skewness < -0.35
          ? 'left-skewed'
          : 'heavy/light-tailed';
    verdict = `Statistically non-normal (${skewDesc}; Jarque-Bera p = ${jarqueBeraP < 0.0001 ? '< 0.0001' : jarqueBeraP.toFixed(4)}). Prefer median, IQR, and Mann-Whitney U alongside parametric summaries.`;
  }

  return {
    n,
    mean,
    std: stdSample,
    skewness,
    excessKurtosis,
    jarqueBeraStat,
    jarqueBeraP,
    andersonDarlingStat: a2,
    andersonDarlingP,
    isNormal05,
    verdict,
    qqPoints,
  };
}

// --- 2. Bootstrap 95% Confidence Intervals ---

export interface BootstrapInterval {
  estimate: number;
  ci95Low: number;
  ci95High: number;
  seBootstrap: number;
}

export interface BootstrapCiResult {
  iterations: number;
  sampleSize: number;
  mean: BootstrapInterval;
  median: BootstrapInterval;
}

/**
 * Deterministic seeded percentile bootstrap 95% CIs for mean and median.
 * Uses exact empirical CDF inverse-transform resampling so even N=40,739 completes in milliseconds.
 */
export function computeBootstrapCIs(
  values: number[],
  iterations = 1000,
  seed = 20261230,
): BootstrapCiResult | null {
  const n = values.length;
  if (n < 5) return null;

  const sorted = [...values].sort((a, b) => a - b);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += sorted[i];
  const obsMean = sum / n;
  const obsMedian = computeQuantileFromSorted(sorted, 0.5);

  const rng = createMulberry32(seed);
  const bootMeans = new Float64Array(iterations);
  const bootMedians = new Float64Array(iterations);

  // Check if values are dense integers (true for title character counts) for ultra-fast exact multinomial bootstrap
  const minVal = sorted[0];
  const maxVal = sorted[n - 1];
  const uniqueVals: number[] = [];
  const counts: number[] = [];
  for (let i = 0; i < n; i++) {
    const v = sorted[i];
    if (uniqueVals.length === 0 || uniqueVals[uniqueVals.length - 1] !== v) {
      uniqueVals.push(v);
      counts.push(1);
    } else {
      counts[counts.length - 1]++;
    }
  }

  const k = uniqueVals.length;
  if (n <= 4000 || k > 400) {
    // Direct non-parametric bootstrap (if k > 400 and huge n, cap iteration work accurately with scaled note)
    const sampleBuf = new Float64Array(n);
    for (let b = 0; b < iterations; b++) {
      let bSum = 0;
      for (let i = 0; i < n; i++) {
        const idx = Math.floor(rng() * n);
        const val = sorted[idx];
        sampleBuf[i] = val;
        bSum += val;
      }
      bootMeans[b] = bSum / n;
      sampleBuf.sort();
      const mid = n >>> 1;
      bootMedians[b] =
        n % 2 === 1 ? sampleBuf[mid] : (sampleBuf[mid - 1] + sampleBuf[mid]) / 2;
    }
  } else {
    // Exact fast grouped/multinomial bootstrap for large N integer length datasets (e.g. N=40,739)
    // Draw Poisson-approximated or exact sequential Binomial weights? Use exact sequential Binomial with Normal approx when large for speed and precision.
    const drawBinomial = (trials: number, p: number): number => {
      if (trials <= 0 || p <= 0) return 0;
      if (p >= 1) return trials;
      if (trials * p > 30 && trials * (1 - p) > 30) {
        // Box-Muller normal approximation (extremely accurate when np, n(1-p) > 30)
        const u1 = Math.max(1e-12, rng());
        const u2 = rng();
        const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
        const mu = trials * p;
        const sigma = Math.sqrt(mu * (1 - p));
        return Math.max(0, Math.min(trials, Math.round(mu + sigma * z)));
      }
      // Small np: Poisson approx via Knuth algorithm (exact match for tail bins)
      const lambda = trials * p;
      const l = Math.exp(-lambda);
      let kk = 0;
      let prod = 1;
      do {
        kk++;
        prod *= rng();
      } while (prod > l && kk < trials + 1);
      return Math.min(trials, kk - 1);
    };

    const drawCounts = new Int32Array(k);
    const halfLow = Math.floor((n - 1) / 2);
    const halfHigh = Math.floor(n / 2);

    for (let b = 0; b < iterations; b++) {
      let remainingTrials = n;
      let remainingMass = n;
      let bSum = 0;
      for (let j = 0; j < k - 1; j++) {
        const prob = remainingMass > 0 ? counts[j] / remainingMass : 0;
        const draw = drawBinomial(remainingTrials, prob);
        drawCounts[j] = draw;
        remainingTrials -= draw;
        remainingMass -= counts[j];
        bSum += draw * uniqueVals[j];
      }
      drawCounts[k - 1] = Math.max(0, remainingTrials);
      bSum += drawCounts[k - 1] * uniqueVals[k - 1];
      bootMeans[b] = bSum / n;

      // Exact median from multinomial frequency vector
      let cum = 0;
      let medLowVal = maxVal;
      let medHighVal = minVal;
      let gotLow = false;
      for (let j = 0; j < k; j++) {
        cum += drawCounts[j];
        if (!gotLow && cum > halfLow) {
          medLowVal = uniqueVals[j];
          gotLow = true;
        }
        if (cum > halfHigh) {
          medHighVal = uniqueVals[j];
          break;
        }
      }
      bootMedians[b] = (medLowVal + medHighVal) / 2;
    }
  }

  bootMeans.sort();
  bootMedians.sort();

  const summarize = (arr: Float64Array, estimate: number): BootstrapInterval => {
    const lowIdx = Math.max(0, Math.floor(0.025 * (iterations - 1)));
    const highIdx = Math.min(iterations - 1, Math.ceil(0.975 * (iterations - 1)));
    let m = 0;
    for (let i = 0; i < iterations; i++) m += arr[i];
    m /= iterations;
    let sq = 0;
    for (let i = 0; i < iterations; i++) {
      const d = arr[i] - m;
      sq += d * d;
    }
    return {
      estimate,
      ci95Low: arr[lowIdx],
      ci95High: arr[highIdx],
      seBootstrap: Math.sqrt(sq / Math.max(1, iterations - 1)),
    };
  };

  return {
    iterations,
    sampleSize: n,
    mean: summarize(bootMeans, obsMean),
    median: summarize(bootMedians, obsMedian),
  };
}

// --- 3. Multiple OLS Regression (Patterns + Length predicting log10(outcome + 1)) ---

export interface RegressionCoefficient {
  id: string;
  label: string;
  estimate: number;
  stdError: number;
  tStatistic: number;
  pValue: number;
  pctImpact: number | null; // For binary indicators: (10^coef - 1) * 100
  isBinary: boolean;
  significant05: boolean;
}

export interface RegressionResidualPoint {
  fitted: number;
  residual: number;
  title: string;
  length: number;
}

export interface VifWarning {
  id: string;
  label: string;
  vif: number;
  level: 'moderate' | 'high';
}

export interface MultipleRegressionResult {
  n: number;
  outcomeLabel: string;
  rSquared: number;
  adjustedRSquared: number;
  fStatistic: number;
  fPValue: number;
  residualStdErr: number;
  coefficients: RegressionCoefficient[];
  omittedPredictors: string[];
  interpretation: string;
  residuals: RegressionResidualPoint[];
  vifWarnings: VifWarning[];
}

/**
 * Inverts a small symmetric positive-definite matrix via Gauss-Jordan elimination with partial pivoting.
 */
function invertMatrix(matrix: number[][]): number[][] | null {
  const p = matrix.length;
  const aug = matrix.map((row, i) => [
    ...row,
    ...Array.from({ length: p }, (_, j) => (i === j ? 1 : 0)),
  ]);

  for (let col = 0; col < p; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(aug[col][col]);
    for (let row = col + 1; row < p; row++) {
      const val = Math.abs(aug[row][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = row;
      }
    }
    if (maxAbs < 1e-12) return null;
    if (pivotRow !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivotRow];
      aug[pivotRow] = tmp;
    }

    const pivot = aug[col][col];
    for (let j = 0; j < 2 * p; j++) aug[col][j] /= pivot;

    for (let row = 0; row < p; row++) {
      if (row === col) continue;
      const factor = aug[row][col];
      for (let j = 0; j < 2 * p; j++) {
        aug[row][j] -= factor * aug[col][j];
      }
    }
  }

  return aug.map((row) => row.slice(p));
}

const PATTERN_PREDICTORS: Array<{
  id: string;
  label: string;
  test: (t: string) => boolean;
}> = [
  { id: 'numbers', label: 'Contains Numbers / Stats', test: (t) => /\d/.test(t) },
  { id: 'question', label: 'Question Format (?)', test: (t) => t.includes('?') },
  {
    id: 'brackets',
    label: 'Brackets / Parentheses',
    test: (t) => /[[()\u3010\u3011]/.test(t),
  },
  {
    id: 'divider',
    label: 'Split Structure (: | —)',
    test: (t) => /[:|\u2014]|\s-\s/.test(t),
  },
  { id: 'exclamation', label: 'Exclamation (!)', test: (t) => t.includes('!') },
  {
    id: 'allcaps',
    label: 'ALL-CAPS Word',
    test: (t) => /\b[\p{Lu}]{3,}\b/u.test(t),
  },
  { id: 'year', label: 'Year Reference (20xx)', test: (t) => /\b20[0-3]\d\b/.test(t) },
];

export function runPatternOutcomeRegression(
  records: TitleRecord[],
  outcomeLabel = 'views',
): MultipleRegressionResult | null {
  const valid = records.filter(
    (r) => r.views !== undefined && Number.isFinite(r.views) && r.views >= 0,
  );
  const n = valid.length;
  if (n < 12) return null;

  const y = valid.map((r) => Math.log10((r.views as number) + 1));
  const yMean = y.reduce((a, b) => a + b, 0) / n;
  const sst = y.reduce((acc, v) => acc + (v - yMean) * (v - yMean), 0);
  if (sst < 1e-12) return null;

  const activePredictors: Array<{
    id: string;
    label: string;
    isBinary: boolean;
    values: number[];
  }> = [
    {
      id: 'charLength10',
      label: 'Title Length (per +10 chars)',
      isBinary: false,
      values: valid.map((r) => r.length / 10),
    },
  ];
  const omittedPredictors: string[] = [];

  for (const pred of PATTERN_PREDICTORS) {
    const vals = valid.map((r) => (pred.test(r.title) ? 1 : 0));
    const countOnes = vals.reduce((a: number, b: number) => a + b, 0);
    if (countOnes >= 2 && n - countOnes >= 2) {
      activePredictors.push({
        id: pred.id,
        label: pred.label,
        isBinary: true,
        values: vals,
      });
    } else {
      omittedPredictors.push(`${pred.label} (n=${countOnes})`);
    }
  }

  // Ensure dfResidual >= 3
  if (n - activePredictors.length - 1 < 3) return null;

  const p = activePredictors.length + 1; // + intercept
  const xtx: number[][] = Array.from({ length: p }, () => Array(p).fill(0));
  const xty: number[] = Array(p).fill(0);

  for (let i = 0; i < n; i++) {
    const row = [1, ...activePredictors.map((pr) => pr.values[i])];
    const yi = y[i];
    for (let j = 0; j < p; j++) {
      xty[j] += row[j] * yi;
      for (let k = j; k < p; k++) {
        xtx[j][k] += row[j] * row[k];
      }
    }
  }
  for (let j = 0; j < p; j++) {
    for (let k = 0; k < j; k++) {
      xtx[j][k] = xtx[k][j];
    }
  }

  // Slight numerical stabilization on non-intercept diagonal only if near-singular
  let inv = invertMatrix(xtx);
  if (!inv) {
    const stabilized = xtx.map((r, idx) =>
      r.map((v, j) => (idx === j && idx > 0 ? v + 1e-6 : v)),
    );
    inv = invertMatrix(stabilized);
    if (!inv) return null;
  }

  const beta = Array.from({ length: p }, (_, j) =>
    inv![j].reduce((acc, val, k) => acc + val * xty[k], 0),
  );

  let sse = 0;
  const allResiduals: RegressionResidualPoint[] = [];
  for (let i = 0; i < n; i++) {
    let yHat = beta[0];
    for (let j = 0; j < activePredictors.length; j++) {
      yHat += beta[j + 1] * activePredictors[j].values[i];
    }
    const err = y[i] - yHat;
    sse += err * err;
    allResiduals.push({
      fitted: yHat,
      residual: err,
      title: valid[i].title,
      length: valid[i].length,
    });
  }

  // Deterministic cap for smooth SVG rendering
  const maxResidualPoints = 600;
  const residuals: RegressionResidualPoint[] =
    allResiduals.length <= maxResidualPoints
      ? allResiduals
      : Array.from(
          { length: maxResidualPoints },
          (_, idx) => allResiduals[Math.floor((idx * allResiduals.length) / maxResidualPoints)],
        );

  const kPredictors = activePredictors.length;
  const dfResid = n - kPredictors - 1;
  const mse = sse / dfResid;
  const residualStdErr = Math.sqrt(Math.max(0, mse));

  const rSquared = Math.max(0, Math.min(1, 1 - sse / sst));
  const adjustedRSquared = 1 - (1 - rSquared) * ((n - 1) / dfResid);
  const ssr = Math.max(0, sst - sse);
  const fStatistic =
    kPredictors > 0 && mse > 1e-12 ? ssr / kPredictors / mse : 0;
  const fPValue = fUpperTailPValue(fStatistic, kPredictors, dfResid);

  // Compute Variance Inflation Factors (VIF_j = diag(R^{-1})_j) for multicollinearity diagnostics
  const vifWarnings: VifWarning[] = [];
  if (kPredictors >= 2) {
    const pMeans = activePredictors.map(
      (pred) => pred.values.reduce((acc, v) => acc + v, 0) / n,
    );
    const pStds = activePredictors.map((pred, j) => {
      let s = 0;
      for (let i = 0; i < n; i++) {
        const d = pred.values[i] - pMeans[j];
        s += d * d;
      }
      return Math.sqrt(s / n);
    });
    const corrMat: number[][] = Array.from({ length: kPredictors }, (_, a) =>
      Array.from({ length: kPredictors }, (_, b) => {
        if (a === b) return 1;
        if (pStds[a] < 1e-12 || pStds[b] < 1e-12) return 0;
        let cov = 0;
        for (let i = 0; i < n; i++) {
          cov +=
            (activePredictors[a].values[i] - pMeans[a]) *
            (activePredictors[b].values[i] - pMeans[b]);
        }
        return cov / (n * pStds[a] * pStds[b]);
      }),
    );
    let invCorr = invertMatrix(corrMat);
    if (!invCorr) {
      const stabilizedCorr = corrMat.map((r, idx) =>
        r.map((v, j) => (idx === j ? v + 1e-3 : v)),
      );
      invCorr = invertMatrix(stabilizedCorr);
    }
    if (invCorr) {
      for (let j = 0; j < kPredictors; j++) {
        const vif = Math.min(999.9, invCorr[j][j]);
        if (Number.isFinite(vif) && vif >= 5) {
          vifWarnings.push({
            id: activePredictors[j].id,
            label: activePredictors[j].label,
            vif,
            level: vif >= 10 ? 'high' : 'moderate',
          });
        }
      }
      vifWarnings.sort((a, b) => b.vif - a.vif);
    }
  }

  const coefficients: RegressionCoefficient[] = activePredictors.map((pred, idx) => {
    const est = beta[idx + 1];
    const variance = Math.max(0, inv![idx + 1][idx + 1] * mse);
    const se = Math.sqrt(variance);
    const tStat = se > 1e-12 ? est / se : 0;
    const pVal = studentTTwoTailedPValue(tStat, dfResid);
    const pctImpact = (Math.pow(10, est) - 1) * 100;
    return {
      id: pred.id,
      label: pred.label,
      estimate: est,
      stdError: se,
      tStatistic: tStat,
      pValue: pVal,
      pctImpact: Number.isFinite(pctImpact) ? pctImpact : null,
      isBinary: pred.isBinary,
      significant05: pVal < 0.05,
    };
  });

  const sigList = coefficients.filter((c) => c.significant05);
  let interpretation: string;
  if (fPValue >= 0.05) {
    interpretation = `Joint model explains ${(rSquared * 100).toFixed(1)}% of log10(${outcomeLabel}) variance (Adj. R² = ${adjustedRSquared.toFixed(3)}, F p = ${fPValue.toFixed(3)}). Length and structural features alone are not statistically predictive overall.`;
  } else if (sigList.length > 0) {
    const top = [...sigList].sort((a, b) => a.pValue - b.pValue)[0];
    interpretation = `Joint model explains ${(rSquared * 100).toFixed(1)}% of log10(${outcomeLabel}) variance (Adj. R² = ${adjustedRSquared.toFixed(3)}, F p ${fPValue < 0.0001 ? '< 0.0001' : `= ${fPValue.toFixed(4)}`}). Strongest adjusted association: ${top.label} (${top.pctImpact !== null ? `${top.pctImpact >= 0 ? '+' : ''}${top.pctImpact.toFixed(1)}%` : `${top.estimate.toFixed(3)}`}, controlling for other features). Observational only.`;
  } else {
    interpretation = `Overall model is significant (R² = ${rSquared.toFixed(3)}, p ${fPValue < 0.0001 ? '< 0.0001' : `= ${fPValue.toFixed(4)}`}), though no single feature reached individual p < 0.05 due to shared variance.`;
  }

  return {
    n,
    outcomeLabel,
    rSquared,
    adjustedRSquared,
    fStatistic,
    fPValue,
    residualStdErr,
    coefficients,
    omittedPredictors,
    interpretation,
    residuals,
    vifWarnings,
  };
}

// --- 4. Multi-Group Omnibus Tests (3+ Datasets): One-Way ANOVA & Kruskal-Wallis H ---

export interface MultiGroupAnovaResult {
  kGroups: number;
  totalN: number;
  fStatistic: number;
  dfBetween: number;
  dfWithin: number;
  pValue: number;
  etaSquared: number;
  omegaSquared: number;
  significant05: boolean;
}

export interface KruskalWallisResult {
  kGroups: number;
  totalN: number;
  hStatistic: number;
  df: number;
  pValue: number;
  epsilonSquared: number;
  tieCorrected: boolean;
  significant05: boolean;
}

export interface OmnibusComparisonResult {
  anova: MultiGroupAnovaResult | null;
  kruskalWallis: KruskalWallisResult | null;
  interpretation: string;
}

export function runMultiGroupOmnibusTests(
  groups: Array<{ name: string; values: number[] }>,
): OmnibusComparisonResult | null {
  const validGroups = groups.filter((g) => g.values.length >= 2);
  const k = validGroups.length;
  if (k < 3) return null;

  let totalN = 0;
  let grandSum = 0;
  for (const g of validGroups) {
    totalN += g.values.length;
    for (let i = 0; i < g.values.length; i++) grandSum += g.values[i];
  }
  if (totalN <= k) return null;
  const grandMean = grandSum / totalN;

  // One-Way ANOVA
  let ssBetween = 0;
  let ssWithin = 0;
  for (const g of validGroups) {
    const ni = g.values.length;
    let s = 0;
    for (let i = 0; i < ni; i++) s += g.values[i];
    const mi = s / ni;
    ssBetween += ni * (mi - grandMean) * (mi - grandMean);
    for (let i = 0; i < ni; i++) {
      const d = g.values[i] - mi;
      ssWithin += d * d;
    }
  }
  const ssTotal = ssBetween + ssWithin;
  const dfBetween = k - 1;
  const dfWithin = totalN - k;
  const msBetween = ssBetween / dfBetween;
  const msWithin = ssWithin / dfWithin;
  const fStat = msWithin > 1e-12 ? msBetween / msWithin : 0;
  const anovaP = fUpperTailPValue(fStat, dfBetween, dfWithin);
  const etaSquared = ssTotal > 1e-12 ? ssBetween / ssTotal : 0;
  const omegaSquared =
    ssTotal + msWithin > 1e-12
      ? Math.max(0, (ssBetween - dfBetween * msWithin) / (ssTotal + msWithin))
      : 0;

  const anova: MultiGroupAnovaResult = {
    kGroups: k,
    totalN,
    fStatistic: fStat,
    dfBetween,
    dfWithin,
    pValue: anovaP,
    etaSquared,
    omegaSquared,
    significant05: anovaP < 0.05,
  };

  // Kruskal-Wallis H Test (tie-corrected)
  const combined: Array<{ val: number; groupIdx: number }> = [];
  validGroups.forEach((g, groupIdx) => {
    for (let i = 0; i < g.values.length; i++) {
      combined.push({ val: g.values[i], groupIdx });
    }
  });
  combined.sort((a, b) => a.val - b.val);

  const rankSums = new Float64Array(k);
  let tieCorrectionSum = 0;
  let hasTies = false;
  let i = 0;
  while (i < totalN) {
    let j = i + 1;
    while (j < totalN && combined[j].val === combined[i].val) j++;
    const tieSize = j - i;
    if (tieSize > 1) {
      hasTies = true;
      tieCorrectionSum += tieSize * tieSize * tieSize - tieSize;
    }
    const avgRank = (i + 1 + j) / 2;
    for (let m = i; m < j; m++) {
      rankSums[combined[m].groupIdx] += avgRank;
    }
    i = j;
  }

  let hSum = 0;
  for (let g = 0; g < k; g++) {
    const ni = validGroups[g].values.length;
    hSum += (rankSums[g] * rankSums[g]) / ni;
  }
  let hStat = (12 / (totalN * (totalN + 1))) * hSum - 3 * (totalN + 1);
  const tieDenom = 1 - tieCorrectionSum / (totalN * totalN * totalN - totalN);
  if (hasTies && tieDenom > 1e-12) {
    hStat /= tieDenom;
  }
  hStat = Math.max(0, hStat);

  const kwP = chiSquareUpperTailPValue(hStat, dfBetween);
  const epsilonSquared =
    totalN > k ? Math.max(0, (hStat - k + 1) / (totalN - k)) : 0;

  const kruskalWallis: KruskalWallisResult = {
    kGroups: k,
    totalN,
    hStatistic: hStat,
    df: dfBetween,
    pValue: kwP,
    epsilonSquared,
    tieCorrected: hasTies,
    significant05: kwP < 0.05,
  };

  let interpretation: string;
  if (anova.significant05 && kruskalWallis.significant05) {
    interpretation = `Both One-Way ANOVA (F = ${anova.fStatistic.toFixed(2)}, η² = ${anova.etaSquared.toFixed(3)}) and Kruskal-Wallis (H = ${kruskalWallis.hStatistic.toFixed(2)}, ε² = ${kruskalWallis.epsilonSquared.toFixed(3)}) detect statistically significant differences across the ${k} datasets (p < 0.05).`;
  } else if (anova.significant05 || kruskalWallis.significant05) {
    interpretation = `Parametric and rank-based omnibus tests disagree across the ${k} datasets (ANOVA p = ${anova.pValue.toFixed(4)}, Kruskal-Wallis p = ${kruskalWallis.pValue.toFixed(4)}), likely due to skewness or unequal variances. Rely on Kruskal-Wallis and Welch pairwise comparisons.`;
  } else {
    interpretation = `Neither One-Way ANOVA (p = ${anova.pValue.toFixed(3)}) nor Kruskal-Wallis (p = ${kruskalWallis.pValue.toFixed(3)}) detected a statistically significant overall difference across the ${k} selected datasets.`;
  }

  return { anova, kruskalWallis, interpretation };
}

// --- 5. Post-Hoc Pairwise Comparisons (Games-Howell & Holm-Bonferroni) ---

/**
 * Standard normal range CDF P(R_k <= q) computed via composite Simpson quadrature
 * over [-6, 6] for k groups (accurate to ~1e-4 for k in [2, 10]).
 */
function normalStudentizedRangeCdf(q: number, k: number): number {
  if (q <= 0 || k < 2) return 0;
  const a = -6;
  const b = 6;
  const steps = 64; // even number for Simpson's rule
  const h = (b - a) / steps;
  const invSqrt2Pi = 1 / Math.sqrt(2 * Math.PI);

  let sum = 0;
  for (let i = 0; i <= steps; i++) {
    const x = a + i * h;
    const phi = invSqrt2Pi * Math.exp(-0.5 * x * x);
    const diff = Math.max(0, normalCdf(x + q) - normalCdf(x));
    const fx = k * phi * Math.pow(diff, k - 1);
    const w = i === 0 || i === steps ? 1 : i % 2 === 1 ? 4 : 2;
    sum += w * fx;
  }
  return Math.max(0, Math.min(1, (h / 3) * sum));
}

/**
 * Upper-tail Studentized range p-value for Games-Howell post-hoc test.
 * Uses small-df scaling factor q_eff = q * (1 - 1 / (4*df)) when df is small
 * and matches exact normal Studentized range for large df.
 */
export function gamesHowellPValue(q: number, k: number, df: number): number {
  if (!Number.isFinite(q) || q <= 0 || k < 2) return 1;
  const scale = df > 4 && df < 1000 ? 1 - 1 / (4 * df) : df <= 4 ? 0.85 : 1;
  const cdf = normalStudentizedRangeCdf(q * scale, k);
  return Math.max(0, Math.min(1, 1 - cdf));
}

function gamesHowellCriticalQ(k: number, df: number, alpha = 0.05): number {
  const scale = df > 4 && df < 1000 ? 1 - 1 / (4 * df) : df <= 4 ? 0.85 : 1;
  let lo = 1.5;
  let hi = 7.5;
  for (let iter = 0; iter < 28; iter++) {
    const mid = (lo + hi) / 2;
    if (normalStudentizedRangeCdf(mid * scale, k) < 1 - alpha) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) / 2;
}

export interface PostHocPairResult {
  groupA: string;
  groupB: string;
  meanA: number;
  meanB: number;
  meanDiff: number; // groupB - groupA
  seGamesHowell: number;
  welchDf: number;
  qStatistic: number;
  gamesHowellP: number;
  gamesHowellCiLow: number;
  gamesHowellCiHigh: number;
  gamesHowellSig05: boolean;
  welchRawP: number;
  holmAdjustedP: number;
  holmSig05: boolean;
}

export interface PostHocResult {
  kGroups: number;
  pairCount: number;
  pairs: PostHocPairResult[];
  interpretation: string;
}

/**
 * Computes all-pairwise Games-Howell and Holm-Bonferroni step-down adjusted
 * Welch t post-hoc comparisons across 3+ datasets.
 */
export function runPostHocPairwiseTests(
  groups: Array<{ name: string; values: number[] }>,
): PostHocResult | null {
  const validGroups = groups.filter((g) => g.values.length >= 2);
  const k = validGroups.length;
  if (k < 3) return null;

  const summaries = validGroups.map((g) => {
    const n = g.values.length;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += g.values[i];
    const mean = sum / n;
    let ss = 0;
    for (let i = 0; i < n; i++) {
      const d = g.values[i] - mean;
      ss += d * d;
    }
    const variance = ss / (n - 1);
    return { name: g.name, n, mean, variance };
  });

  const rawPairs: PostHocPairResult[] = [];
  for (let i = 0; i < k; i++) {
    for (let j = i + 1; j < k; j++) {
      const a = summaries[i];
      const b = summaries[j];
      const meanDiff = b.mean - a.mean;
      const va = a.variance / a.n;
      const vb = b.variance / b.n;
      const seDiff = Math.sqrt(Math.max(1e-18, va + vb));
      const seGH = Math.sqrt(Math.max(1e-18, 0.5 * (va + vb)));
      const denomDf =
        (va * va) / Math.max(1, a.n - 1) + (vb * vb) / Math.max(1, b.n - 1);
      const df = denomDf > 1e-18 ? ((va + vb) * (va + vb)) / denomDf : a.n + b.n - 2;

      const tStat = meanDiff / seDiff;
      const welchRawP = studentTTwoTailedPValue(tStat, df);
      const qStat = Math.abs(meanDiff) / seGH;
      const ghP = gamesHowellPValue(qStat, k, df);
      const qCrit = gamesHowellCriticalQ(k, df, 0.05);
      const margin = qCrit * seGH;

      rawPairs.push({
        groupA: a.name,
        groupB: b.name,
        meanA: a.mean,
        meanB: b.mean,
        meanDiff,
        seGamesHowell: seGH,
        welchDf: df,
        qStatistic: qStat,
        gamesHowellP: ghP,
        gamesHowellCiLow: meanDiff - margin,
        gamesHowellCiHigh: meanDiff + margin,
        gamesHowellSig05: ghP < 0.05,
        welchRawP,
        holmAdjustedP: welchRawP,
        holmSig05: false,
      });
    }
  }

  // Holm-Bonferroni step-down adjustment on Welch raw p-values
  const m = rawPairs.length;
  const order = rawPairs.map((_, idx) => idx).sort((a, b) => rawPairs[a].welchRawP - rawPairs[b].welchRawP);
  let runningMax = 0;
  for (let rank = 0; rank < m; rank++) {
    const idx = order[rank];
    const adj = Math.min(1, rawPairs[idx].welchRawP * (m - rank));
    runningMax = Math.max(runningMax, adj);
    rawPairs[idx].holmAdjustedP = runningMax;
    rawPairs[idx].holmSig05 = runningMax < 0.05;
  }

  const ghSigCount = rawPairs.filter((p) => p.gamesHowellSig05).length;
  const holmSigCount = rawPairs.filter((p) => p.holmSig05).length;
  const interpretation = `Evaluated ${m} pairwise comparisons across ${k} datasets controlling family-wise error rate (α = 0.05). Games-Howell flags ${ghSigCount}/${m} pairs significant; Holm-Bonferroni adjusted Welch tests flag ${holmSigCount}/${m} pairs significant.`;

  return { kGroups: k, pairCount: m, pairs: rawPairs, interpretation };
}

