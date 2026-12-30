export type PageId =
  | 'overview'
  | 'analytics'
  | 'comparison'
  | 'keywords'
  | 'title-studio'
  | 'ai-analyst'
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
  publishedAt?: string;
  views?: number;
  impressions?: number;
  impressionsCtr?: number;
  averagePercentageViewed?: number;
  durationSeconds?: number;
  videoType?: 'shorts' | 'long-form';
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
  dateColumn?: string;
  datedRowCount?: number;
  outcomeColumn?: string;
  outcomeRowCount?: number;
  deduplicatedRows?: number;
  deduplicationStrategy?: 'first' | 'highest-outcome' | 'latest-date';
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
  storageBackend?: 'builtin' | 'indexeddb' | 'localstorage' | 'session';
  availableOutcomeColumns?: Record<string, Array<number | null>>;
  notes?: string;
  tags?: string[];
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

export interface SavedTitleCollection {
  id: string;
  name: string;
  description: string;
  titles: string[];
  createdAt: string;
  updatedAt: string;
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

// --- Keyword Intelligence ---
export interface KeywordEntry {
  term: string;
  count: number;
  documentCount: number;
  documentPct: number;
  avgTitleLength: number;
  avgOutcome: number | null;
  medianOutcome: number | null;
  outcomeCount: number;
}

export interface KeywordDiffEntry {
  term: string;
  primaryCount: number;
  primaryPct: number;
  secondaryCount: number;
  secondaryPct: number;
  deltaPct: number; // primaryPct - secondaryPct
}

export interface KeywordDiffResult {
  shared: KeywordDiffEntry[];
  overIndexedPrimary: KeywordDiffEntry[];
  overIndexedSecondary: KeywordDiffEntry[];
  onlyInPrimary: KeywordEntry[];
  onlyInSecondary: KeywordEntry[];
}

export interface NgramEntry {
  phrase: string;
  count: number;
  pct: number;
}

export interface WordLengthBucket {
  label: string;
  minLen: number;
  maxLen: number;
  count: number;
  pct: number;
}

export interface TitlePatternStat {
  id: string;
  label: string;
  description: string;
  count: number;
  pct: number;
  meanLength: number;
  withOutcomeCount: number;
  withMeanOutcome: number | null;
  withMedianOutcome: number | null;
  withoutMeanOutcome: number | null;
  withoutMedianOutcome: number | null;
  meanDiffPct: number | null;
  medianDiffPct: number | null;
  outcomePValue: number | null;
}

export interface KeywordIntelligenceResult {
  totalTitlesAnalyzed: number;
  totalTokens: number;
  uniqueTokens: number;
  unigrams: KeywordEntry[];
  bigrams: NgramEntry[];
  trigrams: NgramEntry[];
  wordLengthDistribution: WordLengthBucket[];
  patterns: TitlePatternStat[];
  activeStopWords: string[];
}

// --- Readability & Transparent Title Scoring ---
export interface ReadabilityAnalysis {
  score: number;
  band: 'Very Easy' | 'Clear & Scannable' | 'Moderate' | 'Dense';
  avgSyllablesPerWord: number;
  totalSyllables: number;
  lexicalDiversity: number;
  uppercaseRatio: number;
  punctuationCount: number;
  hasNumbers: boolean;
  hasQuestion: boolean;
  hasBrackets: boolean;
}

export interface TitleScoringWeights {
  lengthSuitability: number;
  readability: number;
  keywordRelevance: number;
  structuralDiversity: number;
  referenceSimilarity: number;
}

export interface TitleScoreCriterion {
  id: keyof TitleScoringWeights;
  label: string;
  rawScore: number | null;
  weightPct: number;
  weightedPoints: number;
  explanation: string;
  active: boolean;
}

export interface TitleScoreBreakdown {
  overallScore: number;
  recommendedRange: { min: number; max: number; median: number } | null;
  criteria: TitleScoreCriterion[];
  matchedKeywords: string[];
  suggestions: string[];
  hasOutcomeReference: boolean;
}

// --- Trend Analysis ---
export interface TrendPeriodBucket {
  periodKey: string;
  label: string;
  count: number;
  meanLength: number;
  medianLength: number;
  movingAverageMean: number | null;
  meanOutcome: number | null;
  medianOutcome: number | null;
  questionPct: number;
  numberPct: number;
}

export interface TrendAnalysisResult {
  hasDates: boolean;
  granularity: 'day' | 'month';
  datedCount: number;
  totalCount: number;
  buckets: TrendPeriodBucket[];
  earlierPeriod: { label: string; count: number; mean: number; median: number } | null;
  recentPeriod: { label: string; count: number; mean: number; median: number } | null;
  meanShift: number | null;
  medianShift: number | null;
  patternShifts: string[];
}

// --- AI Data Analyst ---
export interface AnalystResponsePayload {
  answer: string;
  factualEvidence: string[];
  suggestions: string[];
  caveats: string[];
}

export interface AnalystMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  payload?: AnalystResponsePayload;
  error?: string;
  createdAt: string;
  isOfflineSummary?: boolean;
}

export interface AbExperimentCheckpoint {
  id: string;
  recordedAt: string;
  label?: string;
  viewsA?: number;
  viewsB?: number;
  ctrA?: number;
  ctrB?: number;
  watchShareA?: number;
  watchShareB?: number;
  note?: string;
}

export interface AbExperimentEntry {
  id: string;
  label: string;
  variantA: string;
  variantB: string;
  startDate: string;
  endDate?: string;
  status: 'running' | 'completed';
  viewsA?: number;
  viewsB?: number;
  ctrA?: number;
  ctrB?: number;
  watchShareA?: number;
  watchShareB?: number;
  winner?: 'A' | 'B' | 'tie';
  notes?: string;
  checkpoints?: AbExperimentCheckpoint[];
  createdAt: string;
  updatedAt: string;
}

export interface BrandVoiceRules {
  bannedWords: string[];
  requiredKeyword: string;
  channelSuffix: string;
  maxChars: number;
  avoidAllCaps: boolean;
  avoidExclamation: boolean;
}

export interface AnalyticsFilterPreset {
  id: string;
  name: string;
  minLen: string;
  maxLen: string;
  keyword: string;
  patternId: string;
  dateFrom: string;
  dateTo: string;
  createdAt: string;
}

export interface ExplorerFilterPreset {
  id: string;
  name: string;
  globalSearch: string;
  sliceKeyword: string;
  sliceMinLen: string;
  sliceMaxLen: string;
  sliceExcludeOutliers: boolean;
  sliceTrimWhitespace: boolean;
  sliceStripTags: boolean;
  sliceDeduplicate: boolean;
  createdAt: string;
}

export interface MetricSnapshotEntry {
  id: string;
  datasetId: string;
  datasetName: string;
  label: string;
  capturedAt: string;
  count: number;
  mean: number;
  median: number;
  std: number;
  q1: number;
  q3: number;
  iqr: number;
  outlierPct: number;
  outcomeLabel?: string;
  medianOutcome?: number;
  meanOutcome?: number;
}

export interface ThumbnailDraft {
  id: string;
  name: string;
  overlayText: string;
  dataUrl: string;
  theme?: string;
  font?: string;
  accentColor?: string;
  sticker?: string;
  createdAt: string;
}

export interface TrackedCompetitorChannel {
  id: string;
  channelTitle: string;
  feedInput: string;
  channelId?: string | null;
  feedUrl: string;
  datasetId: string;
  videoCount: number;
  lastFetchedAt: string;
}

export type PackagingStage = 'idea' | 'drafting' | 'ready' | 'ab-testing' | 'published';

export interface PackagingPipelineItem {
  id: string;
  topic: string;
  titleDraft: string;
  altTitleDraft?: string;
  thumbnailId?: string;
  thumbnailName?: string;
  targetSlot?: string;
  stage: PackagingStage;
  readabilityScore?: number;
  abExperimentId?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiThumbnailConcept {
  conceptName: string;
  overlayText: string;
  visualScene: string;
  colorDirection: string;
  synergyNote: string;
}

