export type PageId =
  | 'overview'
  | 'analytics'
  | 'title-studio'
  | 'dataset-explorer'
  | 'reports'
  | 'settings';

export type ThemeMode = 'light' | 'dark' | 'system';

export type DatasetProvenance =
  | 'synthetic-baseline'
  | 'curated-sample'
  | 'imported-csv'
  | 'manual-text';

export interface TitleRecord {
  id: number;
  title: string;
  length: number;
}

export interface DatasetQualityReport {
  totalRowsDetected: number;
  validCount: number;
  emptyRows: number;
  invalidRows: number;
  duplicateCount: number;
  uniqueTitleCount: number;
  truncated: boolean;
  maxRowLimit: number;
  encoding?: 'utf-8' | 'iso-8859-1';
  delimiter?: string;
  titleColumn?: string;
}

export interface DatasetEntry {
  id: string;
  name: string;
  description: string;
  provenance: DatasetProvenance;
  isBuiltIn: boolean;
  createdAt: string;
  updatedAt: string;
  lengths: number[];
  records: TitleRecord[];
  quality: DatasetQualityReport;
  rawCsvPreview?: {
    headers: string[];
    rows: string[][];
    selectedColumnIndex: number;
  };
}

export interface PercentileEntry {
  percentile: number;
  label: string;
  value: number;
}

export interface OutlierSummary {
  lowerFence: number;
  upperFence: number;
  lowerOutlierCount: number;
  upperOutlierCount: number;
  totalOutlierCount: number;
  outlierPercentage: number;
  sampleOutliers: number[];
}

export interface FullStats {
  count: number;
  mean: number;
  median: number;
  modes: number[];
  modeFrequency: number;
  variance: number;
  std: number;
  min: number;
  max: number;
  range: number;
  q1: number;
  q3: number;
  iqr: number;
  skewness: number | null;
  percentiles: PercentileEntry[];
  outliers: OutlierSummary;
  sortedValues: number[];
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

export interface EcdfPoint {
  x: number;
  cumulativePct: number;
}

export interface SingleTitleAnalysis {
  title: string;
  charCount: number;
  charCountNoSpaces: number;
  wordCount: number;
  avgWordLength: number;
  longestWord: string;
  longestWordLength: number;
  percentileRank: number | null;
  zScore: number | null;
  deltaFromMean: number | null;
  deltaFromMedian: number | null;
  positionCategory: 'short' | 'lower-mid' | 'core' | 'upper' | 'extreme-long' | 'empty';
  positionLabel: string;
  positionDescription: string;
}

export interface TitleVariation {
  id: string;
  title: string;
  createdAt: string;
}

export interface TitleHistoryEntry {
  id: string;
  title: string;
  charCount: number;
  wordCount: number;
  percentileRank: number | null;
  datasetId: string;
  datasetName: string;
  analyzedAt: string;
}

export interface AppSettings {
  theme: ThemeMode;
  defaultDatasetId: string;
  defaultBinCount: number;
  defaultShowKde: boolean;
  defaultShowMarkers: boolean;
  defaultCsvEncoding: 'utf-8' | 'iso-8859-1';
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
