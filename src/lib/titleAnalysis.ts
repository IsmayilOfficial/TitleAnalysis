export interface PercentileEntry {
  percentile: number;
  label: string;
  value: number;
}

export interface DescribeStats {
  count: number;
  mean: number;
  std: number;
  min: number;
  max: number;
  percentiles: PercentileEntry[];
}

export interface HistogramBin {
  index: number;
  x0: number;
  x1: number;
  count: number;
  percentage: number;
  density: number;
}

export interface KdePoint {
  x: number;
  density: number;
}

export interface TitleRecord {
  id: number;
  title: string;
  length: number;
}

export const DEFAULT_PERCENTILES = [0.15, 0.30, 0.50, 0.65, 0.80, 0.95];

/**
 * Reference output recorded directly in Title Analysis.ipynb for russia.csv (N = 40,739).
 */
export const NOTEBOOK_REFERENCE_STATS: DescribeStats = {
  count: 40739,
  mean: 89.449643,
  std: 38.504074,
  min: 3,
  max: 197,
  percentiles: [
    { percentile: 0.15, label: '15%', value: 49 },
    { percentile: 0.30, label: '30%', value: 66 },
    { percentile: 0.50, label: '50%', value: 85 },
    { percentile: 0.65, label: '65%', value: 102 },
    { percentile: 0.80, label: '80%', value: 124 },
    { percentile: 0.95, label: '95%', value: 161 },
  ],
};

/**
 * Deterministically reconstructs the 40,739-element title_length distribution
 * matching the notebook's quantile anchors and histogram shape (russia.csv).
 */
export function buildNotebookBaselineLengths(): number[] {
  const n = 40739;
  const anchors: Array<[number, number]> = [
    [0.0, 3],
    [0.03, 27],
    [0.15, 49],
    [0.30, 66],
    [0.50, 85],
    [0.65, 102],
    [0.80, 124],
    [0.95, 161],
    [0.992, 185],
    [1.0, 197],
  ];

  const lengths = new Array<number>(n);

  // Deterministic LCG for slight natural variation within quantile buckets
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

    // Slight smooth easing on tails so density peaks around 60–100 chars like the notebook plot
    let val = v0 + t * (v1 - v0);
    if (i > 0 && i < n - 1) {
      val += (nextRand() - 0.5) * 0.6;
    }
    lengths[i] = Math.max(3, Math.min(197, Math.round(val)));
  }

  // Pin exact quantile indices to match pandas describe() percentiles precisely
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
 * Computes pandas-compatible Series.describe(percentiles=...) statistics.
 * Uses linear interpolation for percentiles and ddof=1 for sample std.
 */
export function computeDescribeStats(
  values: number[],
  percentiles: number[] = DEFAULT_PERCENTILES,
): DescribeStats | null {
  const count = values.length;
  if (count === 0) return null;

  const sorted = [...values].sort((a, b) => a - b);
  let sum = 0;
  for (let i = 0; i < count; i++) {
    sum += sorted[i];
  }
  const mean = sum / count;

  let sqDiffSum = 0;
  for (let i = 0; i < count; i++) {
    const diff = sorted[i] - mean;
    sqDiffSum += diff * diff;
  }
  const std = count > 1 ? Math.sqrt(sqDiffSum / (count - 1)) : 0;

  const computeQuantile = (p: number): number => {
    if (count === 1) return sorted[0];
    const pos = p * (count - 1);
    const lower = Math.floor(pos);
    const upper = Math.ceil(pos);
    if (lower === upper) return sorted[lower];
    return sorted[lower] + (pos - lower) * (sorted[upper] - sorted[lower]);
  };

  return {
    count,
    mean,
    std,
    min: sorted[0],
    max: sorted[count - 1],
    percentiles: percentiles.map((p) => ({
      percentile: p,
      label: `${Math.round(p * 100)}%`,
      value: computeQuantile(p),
    })),
  };
}

/**
 * Computes equal-width histogram bins matching matplotlib/seaborn distplot(kde=False).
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
        x0: min - 0.5,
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
    return {
      index,
      x0,
      x1,
      count,
      percentage,
      density,
    };
  });
}

/**
 * Computes Gaussian KDE curve for optional overlay on the histogram.
 */
export function computeGaussianKde(
  values: number[],
  min: number,
  max: number,
  steps = 80,
): KdePoint[] {
  if (values.length < 2 || min === max) return [];

  // Downsample deterministically for fast O(steps * sample) evaluation on 40k+ datasets
  const maxSample = 1200;
  const stride = Math.max(1, Math.floor(values.length / maxSample));
  const sample: number[] = [];
  for (let i = 0; i < values.length; i += stride) {
    sample.push(values[i]);
  }

  const n = sample.length;
  const mean = sample.reduce((a, b) => a + b, 0) / n;
  const variance = sample.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1);
  const std = Math.sqrt(variance) || 1;
  // Silverman's rule of thumb
  const bandwidth = Math.max(1.5, 1.06 * std * Math.pow(n, -0.2));

  const points: KdePoint[] = [];
  const norm = 1 / (n * bandwidth * Math.sqrt(2 * Math.PI));

  for (let s = 0; s <= steps; s++) {
    const x = min + (s / steps) * (max - min);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const z = (x - sample[i]) / bandwidth;
      sum += Math.exp(-0.5 * z * z);
    }
    points.push({ x, density: sum * norm });
  }

  return points;
}

/**
 * Computes what percentile rank a given title length falls at in the active distribution.
 */
export function computePercentileRank(values: number[], targetLength: number): number {
  if (values.length === 0) return 0;
  let belowOrEqual = 0;
  for (let i = 0; i < values.length; i++) {
    if (values[i] <= targetLength) belowOrEqual++;
  }
  return (belowOrEqual / values.length) * 100;
}

/**
 * Representative sample YouTube titles spanning short, median, and long ranges
 * so users can inspect concrete examples or edit them in the sandbox.
 */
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
