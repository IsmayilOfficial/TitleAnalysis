import {
  DatasetEntry,
  EcdfPoint,
  FullStats,
  HistogramBin,
  KdePoint,
  SingleTitleAnalysis,
  TitleRecord,
} from '../types/analysis';

export const DEFAULT_PERCENTILES = [0.10, 0.15, 0.25, 0.30, 0.50, 0.65, 0.75, 0.80, 0.90, 0.95];
export const CORE_PERCENTILES = [0.10, 0.25, 0.50, 0.75, 0.90, 0.95];

/**
 * Reference output recorded directly in Title Analysis.ipynb for russia.csv (N = 40,739).
 */
export const NOTEBOOK_REFERENCE_VALUES: Record<string, number> = {
  count: 40739,
  mean: 89.449643,
  std: 38.504074,
  min: 3,
  '15%': 49,
  '30%': 66,
  '50%': 85,
  '65%': 102,
  '80%': 124,
  '95%': 161,
  max: 197,
};

/**
 * Counts Unicode code points (matching Python 3 len(str)) rather than UTF-16 code units.
 */
export function getCodePointLength(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        i++;
      }
    }
    count++;
  }
  return count;
}

/**
 * Deterministically reconstructs a synthetic 40,739-element title_length distribution
 * matching the summary quantiles and histogram shape recorded in Title Analysis.ipynb.
 * Clearly labeled as synthetic baseline observations (not raw original title strings).
 */
export function buildNotebookBaselineLengths(): number[] {
  const n = 40739;
  const anchors: Array<[number, number]> = [
    [0.0, 3],
    [0.02, 34],
    [0.15, 49],
    [0.30, 66],
    [0.50, 85],
    [0.65, 102],
    [0.80, 124],
    [0.95, 161],
    [0.988, 173],
    [1.0, 197],
  ];

  const lengths = new Array<number>(n);

  let seed = 133742;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < n; i++) {
    const p = i / (n - 1);
    let segIdx = 0;
    while (segIdx < anchors.length - 2 && p > anchors[segIdx + 1][0]) {
      segIdx++;
    }
    const [p0, v0] = anchors[segIdx];
    const [p1, v1] = anchors[segIdx + 1];
    const t = p1 === p0 ? 0 : (p - p0) / (p1 - p0);

    let val = v0 + t * (v1 - v0);
    if (i > 0 && i < n - 1) {
      val += (nextRand() - 0.5) * 0.6;
    }
    lengths[i] = Math.max(3, Math.min(197, Math.round(val)));
  }

  const exactPins: Array<[number, number]> = [
    [0, 3],
    [Math.round(0.15 * (n - 1)), 49],
    [Math.round(0.30 * (n - 1)), 66],
    [Math.round(0.50 * (n - 1)), 85],
    [Math.round(0.65 * (n - 1)), 102],
    [Math.round(0.80 * (n - 1)), 124],
    [Math.round(0.95 * (n - 1)), 161],
    [n - 1, 197],
  ];

  lengths.sort((a, b) => a - b);
  for (const [idx, val] of exactPins) {
    lengths[idx] = val;
  }

  return lengths;
}

/**
 * Linear interpolation quantile matching pandas Series.quantile(q, interpolation='linear')
 * and NumPy default percentile calculation: index = q * (n - 1).
 */
export function computeQuantileFromSorted(sorted: number[], q: number): number {
  const n = sorted.length;
  if (n === 0) return 0;
  if (n === 1) return sorted[0];
  const clamped = Math.max(0, Math.min(1, q));
  const pos = clamped * (n - 1);
  const lower = Math.floor(pos);
  const upper = Math.ceil(pos);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (pos - lower) * (sorted[upper] - sorted[lower]);
}

/**
 * Computes complete, edge-case-safe descriptive statistics for a numeric length array.
 */
export function computeFullStats(
  values: number[],
  percentiles: number[] = DEFAULT_PERCENTILES,
): FullStats | null {
  const validValues = values.filter(
    (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0,
  );
  const count = validValues.length;
  if (count === 0) return null;

  const sorted = [...validValues].sort((a, b) => a - b);

  let sum = 0;
  const freqMap = new Map<number, number>();
  for (let i = 0; i < count; i++) {
    const v = sorted[i];
    sum += v;
    freqMap.set(v, (freqMap.get(v) ?? 0) + 1);
  }
  const mean = sum / count;

  let sqDiffSum = 0;
  let cubeDiffSum = 0;
  for (let i = 0; i < count; i++) {
    const diff = sorted[i] - mean;
    const sq = diff * diff;
    sqDiffSum += sq;
    cubeDiffSum += sq * diff;
  }

  const variance = count > 1 ? sqDiffSum / (count - 1) : 0;
  const std = Math.sqrt(variance);

  // Adjusted Fisher-Pearson sample skewness G1 (matches scipy.stats.skew(..., bias=False) / pandas .skew())
  let skewness: number | null = null;
  if (count >= 3 && std > 0) {
    const m3 = cubeDiffSum / Math.pow(std, 3);
    skewness = (count / ((count - 1) * (count - 2))) * m3;
  }

  // Mode detection
  let maxFreq = 0;
  for (const freq of freqMap.values()) {
    if (freq > maxFreq) maxFreq = freq;
  }
  const modes: number[] = [];
  if (maxFreq > 1) {
    for (const [val, freq] of freqMap.entries()) {
      if (freq === maxFreq) modes.push(val);
    }
    modes.sort((a, b) => a - b);
  } else if (count === 1) {
    modes.push(sorted[0]);
    maxFreq = 1;
  }

  const min = sorted[0];
  const max = sorted[count - 1];
  const q1 = computeQuantileFromSorted(sorted, 0.25);
  const median = computeQuantileFromSorted(sorted, 0.5);
  const q3 = computeQuantileFromSorted(sorted, 0.75);
  const iqr = q3 - q1;

  // Tukey 1.5 * IQR fences
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;

  let lowerOutlierCount = 0;
  let upperOutlierCount = 0;
  const outlierSampleSet: number[] = [];

  for (let i = 0; i < count; i++) {
    const v = sorted[i];
    if (v < lowerFence) {
      lowerOutlierCount++;
      if (outlierSampleSet.length < 12) outlierSampleSet.push(v);
    } else if (v > upperFence) {
      upperOutlierCount++;
    }
  }

  if (upperOutlierCount > 0) {
    for (let i = count - 1; i >= 0 && outlierSampleSet.length < 18; i--) {
      if (sorted[i] > upperFence) {
        outlierSampleSet.push(sorted[i]);
      } else {
        break;
      }
    }
  }

  const totalOutlierCount = lowerOutlierCount + upperOutlierCount;

  const uniquePercentiles = Array.from(
    new Set(percentiles.map((p) => Math.round(p * 1000) / 1000)),
  )
    .filter((p) => p > 0 && p < 1)
    .sort((a, b) => a - b);

  return {
    count,
    mean,
    median,
    modes,
    modeFrequency: maxFreq,
    variance,
    std,
    min,
    max,
    range: max - min,
    q1,
    q3,
    iqr,
    skewness,
    percentiles: uniquePercentiles.map((p) => ({
      percentile: p,
      label: `P${Math.round(p * 100)}`,
      value: computeQuantileFromSorted(sorted, p),
    })),
    outliers: {
      lowerFence,
      upperFence,
      lowerOutlierCount,
      upperOutlierCount,
      totalOutlierCount,
      outlierPercentage: (totalOutlierCount / count) * 100,
      sampleOutliers: outlierSampleSet,
    },
    sortedValues: sorted,
  };
}

/**
 * Equal-width histogram matching matplotlib.pyplot.hist / seaborn distplot.
 */
export function computeHistogram(
  values: number[],
  binCount: number,
): HistogramBin[] {
  if (values.length === 0 || binCount < 1) return [];

  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < values.length; i++) {
    if (values[i] < min) min = values[i];
    if (values[i] > max) max = values[i];
  }

  if (min === max) {
    return [
      {
        index: 0,
        x0: Math.max(0, min - 0.5),
        x1: max + 0.5,
        count: values.length,
        percentage: 100,
        density: 1,
      },
    ];
  }

  const width = (max - min) / binCount;
  const counts = new Array<number>(binCount).fill(0);

  for (let i = 0; i < values.length; i++) {
    const rawIdx = Math.floor((values[i] - min) / width);
    const idx = rawIdx >= binCount ? binCount - 1 : Math.max(0, rawIdx);
    counts[idx]++;
  }

  return counts.map((count, index) => {
    const x0 = min + index * width;
    const x1 = min + (index + 1) * width;
    const percentage = (count / values.length) * 100;
    const density = count / (values.length * width);
    return { index, x0, x1, count, percentage, density };
  });
}

/**
 * Computes Gaussian KDE curve using Silverman's rule of thumb bandwidth.
 */
export function computeGaussianKde(
  values: number[],
  min: number,
  max: number,
  steps = 90,
): KdePoint[] {
  if (values.length < 2 || min >= max) return [];

  const maxSample = 1500;
  const stride = Math.max(1, Math.floor(values.length / maxSample));
  const sample: number[] = [];
  for (let i = 0; i < values.length; i += stride) {
    sample.push(values[i]);
  }

  const n = sample.length;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += sample[i];
  const mean = sum / n;

  let sqSum = 0;
  for (let i = 0; i < n; i++) {
    const d = sample[i] - mean;
    sqSum += d * d;
  }
  const std = Math.sqrt(sqSum / Math.max(1, n - 1));
  if (std === 0) return [];

  const bandwidth = Math.max(1.25, 1.06 * std * Math.pow(n, -0.2));
  const norm = 1 / (n * bandwidth * Math.sqrt(2 * Math.PI));
  const points: KdePoint[] = [];

  for (let s = 0; s <= steps; s++) {
    const x = min + (s / steps) * (max - min);
    let kernelSum = 0;
    for (let i = 0; i < n; i++) {
      const z = (x - sample[i]) / bandwidth;
      kernelSum += Math.exp(-0.5 * z * z);
    }
    points.push({ x, density: kernelSum * norm });
  }

  return points;
}

/**
 * Computes Empirical Cumulative Distribution Function (ECDF) points from sorted values.
 */
export function computeEcdf(sortedValues: number[], steps = 80): EcdfPoint[] {
  const n = sortedValues.length;
  if (n === 0) return [];
  const min = sortedValues[0];
  const max = sortedValues[n - 1];
  if (min === max) {
    return [{ x: min, cumulativePct: 100 }];
  }

  const points: EcdfPoint[] = [];
  for (let s = 0; s <= steps; s++) {
    const x = min + (s / steps) * (max - min);
    const pct = computePercentileRank(sortedValues, x);
    points.push({ x, cumulativePct: pct });
  }
  return points;
}

/**
 * Binary-search percentile rank (% of dataset observations <= targetLength).
 * Consistent across Dashboard, Analytics, and Title Studio.
 */
export function computePercentileRank(
  sortedValues: number[],
  targetLength: number,
): number {
  const n = sortedValues.length;
  if (n === 0) return 0;

  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sortedValues[mid] <= targetLength) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return (lo / n) * 100;
}

/**
 * Comprehensive single-title analyzer for Title Studio.
 */
export function analyzeSingleTitle(
  title: string,
  stats: FullStats | null,
): SingleTitleAnalysis {
  const charCount = getCodePointLength(title);
  const charCountNoSpaces = getCodePointLength(title.replace(/\s+/g, ''));
  const words = title.trim() ? title.trim().split(/\s+/) : [];
  const wordCount = words.length;

  let totalWordChars = 0;
  let longestWord = '';
  let longestWordLength = 0;

  for (const word of words) {
    const wLen = getCodePointLength(word);
    totalWordChars += wLen;
    if (wLen > longestWordLength) {
      longestWordLength = wLen;
      longestWord = word;
    }
  }

  const avgWordLength = wordCount > 0 ? totalWordChars / wordCount : 0;

  if (charCount === 0) {
    return {
      title,
      charCount: 0,
      charCountNoSpaces: 0,
      wordCount: 0,
      avgWordLength: 0,
      longestWord: '',
      longestWordLength: 0,
      percentileRank: null,
      zScore: null,
      deltaFromMean: null,
      deltaFromMedian: null,
      positionCategory: 'empty',
      positionLabel: 'Awaiting title input',
      positionDescription:
        'Enter a title above to measure character length and compare it against the active dataset.',
    };
  }

  if (!stats || stats.count === 0) {
    return {
      title,
      charCount,
      charCountNoSpaces,
      wordCount,
      avgWordLength,
      longestWord,
      longestWordLength,
      percentileRank: null,
      zScore: null,
      deltaFromMean: null,
      deltaFromMedian: null,
      positionCategory: 'empty',
      positionLabel: 'No dataset active',
      positionDescription:
        'Load or select a dataset to compute percentile position.',
    };
  }

  const percentileRank = computePercentileRank(stats.sortedValues, charCount);
  const deltaFromMean = charCount - stats.mean;
  const deltaFromMedian = charCount - stats.median;
  const zScore = stats.std > 0 ? deltaFromMean / stats.std : 0;

  let positionCategory: SingleTitleAnalysis['positionCategory'] = 'core';
  let positionLabel = 'Around the median';
  let positionDescription = `Falls near the dataset median (${stats.median.toFixed(1)} chars).`;

  if (percentileRank < 20) {
    positionCategory = 'short';
    positionLabel = 'Shorter than most titles in the dataset';
    positionDescription = `Shorter than ${(100 - percentileRank).toFixed(1)}% of titles in the active dataset (below P20).`;
  } else if (percentileRank < 40) {
    positionCategory = 'lower-mid';
    positionLabel = 'Below median length';
    positionDescription = `Sits in the lower-middle band (20th–40th percentile), ${Math.abs(deltaFromMedian).toFixed(1)} chars below the median.`;
  } else if (percentileRank <= 65) {
    positionCategory = 'core';
    positionLabel = 'Around the median';
    positionDescription = `Sits squarely in the central distribution band around the median of ${stats.median.toFixed(1)} chars.`;
  } else if (percentileRank <= 90) {
    positionCategory = 'upper';
    positionLabel = 'Longer than most titles in the dataset';
    positionDescription = `Exceeds ${percentileRank.toFixed(1)}% of titles in the active dataset (65th–90th percentile).`;
  } else {
    positionCategory = 'extreme-long';
    positionLabel = 'Within the upper percentile range';
    positionDescription = `In the top 10% longest titles (above P90 = ${computeQuantileFromSorted(stats.sortedValues, 0.9).toFixed(1)} chars).`;
  }

  return {
    title,
    charCount,
    charCountNoSpaces,
    wordCount,
    avgWordLength,
    longestWord,
    longestWordLength,
    percentileRank,
    zScore,
    deltaFromMean,
    deltaFromMedian,
    positionCategory,
    positionLabel,
    positionDescription,
  };
}

export const SAMPLE_YOUTUBE_TITLES: string[] = [
  '24 Hours in Tokyo',
  'Why Everyone Is Switching to Minimalist Setups in 2026',
  'I Built a Mechanical Keyboard from Scratch — Sound Test & Full Breakdown',
  'How This One Algorithm Changed Video Compression Forever',
  'Morning Routine | Calm Productivity & Deep Focus',
  '100 Days Building an Off-Grid Cabin in the Mountains (Full Documentary)',
  'React vs Svelte Performance Benchmark: Real-World Bundle Size & Rendering Analysis',
  'Street Food Tour in Istanbul: 12 Hidden Local Spots You Need to Try',
  'Making Fresh Pasta Without Any Fancy Equipment',
  'The Physics Behind Noise-Canceling Headphones Explained Visually',
  'Unboxing the New Studio Monitor Setup + Color Calibration Guide',
  'Top 5 Mistakes Beginners Make When Analyzing Large CSV Datasets in Python',
  'A Brief History of Typographic Grids & Editorial Layout Design',
  'Weekend VLOG: Hiking the Ridge Trail Before Sunrise',
  'Testing 7 Budget Microphones Under $100 — Blind Audio Comparison',
  'Short Film: Neon Rain',
  'Why Titles Between 50 and 90 Characters Consistently Hold Viewer Attention',
  'Complete Guide to Cleaning Messy Latin-1 Encoded CSV Files with Pandas',
  'Building a Zero-Latency Audio Interface from Salvaged Studio Gear',
  'Q&A: Answering Your Most Asked Questions About Data Visualization',
];

export function createBuiltInDatasets(): DatasetEntry[] {
  const baselineLengths = buildNotebookBaselineLengths();
  const sampleRecords: TitleRecord[] = SAMPLE_YOUTUBE_TITLES.map(
    (title, id) => ({
      id,
      title,
      length: getCodePointLength(title),
    }),
  );
  const sampleUnique = new Set(SAMPLE_YOUTUBE_TITLES).size;

  return [
    {
      id: 'builtin-russia-baseline',
      name: 'russia.csv (Synthetic Notebook Baseline)',
      description:
        'Synthetic 40,739-value distribution reconstructed from the summary statistics and percentiles recorded in Title Analysis.ipynb (raw CSV was absent from repo).',
      provenance: 'synthetic-baseline',
      isBuiltIn: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      lengths: baselineLengths,
      records: [],
      quality: {
        totalRowsDetected: baselineLengths.length,
        validCount: baselineLengths.length,
        emptyRows: 0,
        invalidRows: 0,
        duplicateCount: 0,
        uniqueTitleCount: 0,
        truncated: false,
        maxRowLimit: baselineLengths.length,
        encoding: 'iso-8859-1',
        titleColumn: 'title (reconstructed lengths)',
      },
    },
    {
      id: 'builtin-sample-titles',
      name: 'Curated YouTube Sample (20 Titles)',
      description:
        'Representative set of 20 real-format English YouTube titles spanning short, median, and descriptive long-form lengths.',
      provenance: 'curated-sample',
      isBuiltIn: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      lengths: sampleRecords.map((r) => r.length),
      records: sampleRecords,
      quality: {
        totalRowsDetected: sampleRecords.length,
        validCount: sampleRecords.length,
        emptyRows: 0,
        invalidRows: 0,
        duplicateCount: sampleRecords.length - sampleUnique,
        uniqueTitleCount: sampleUnique,
        truncated: false,
        maxRowLimit: 250000,
        encoding: 'utf-8',
        titleColumn: 'title',
      },
    },
  ];
}
