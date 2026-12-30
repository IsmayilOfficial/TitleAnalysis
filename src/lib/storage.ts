import {
  AbExperimentEntry,
  AnalystMessage,
  AnalyticsFilterPreset,
  AppSettings,
  BrandVoiceRules,
  DatasetEntry,
  ExplorerFilterPreset,
  MetricSnapshotEntry,
  SavedTitleCollection,
  ThumbnailDraft,
  TitleHistoryEntry,
  TitleScoringWeights,
  TitleVariation,
  TrackedCompetitorChannel,
  PackagingPipelineItem,
} from '../types/analysis';

const SETTINGS_KEY = 'ta_studio_settings_v1';
const HISTORY_KEY = 'ta_studio_history_v1';
const VARIATIONS_KEY = 'ta_studio_variations_v1';
const DATASETS_KEY = 'ta_studio_datasets_v1';
const STOPWORDS_CUSTOM_KEY = 'ta_studio_custom_stopwords_v1';
const STOPWORDS_DISABLED_KEY = 'ta_studio_disabled_stopwords_v1';
const COLLECTIONS_KEY = 'ta_studio_collections_v1';
const SCORING_WEIGHTS_KEY = 'ta_studio_scoring_weights_v1';
const AB_EXPERIMENTS_KEY = 'ta_studio_ab_experiments_v1';
const ANALYST_HISTORY_KEY = 'ta_studio_analyst_history_v1';
const BRAND_VOICE_KEY = 'ta_studio_brand_voice_v1';
const ANALYTICS_PRESETS_KEY = 'ta_studio_analytics_presets_v1';
const EXPLORER_PRESETS_KEY = 'ta_studio_explorer_presets_v1';
const METRIC_SNAPSHOTS_KEY = 'ta_studio_metric_snapshots_v1';
const THUMBNAIL_DRAFTS_KEY = 'ta_studio_thumbnail_drafts_v1';
const TRACKED_CHANNELS_KEY = 'ta_studio_tracked_channels_v1';
const PIPELINE_ITEMS_KEY = 'ta_studio_packaging_pipeline_v1';

export const DEFAULT_BRAND_VOICE: BrandVoiceRules = {
  bannedWords: [],
  requiredKeyword: '',
  channelSuffix: '',
  maxChars: 70,
  avoidAllCaps: false,
  avoidExclamation: false,
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  defaultDatasetId: 'builtin-russia-baseline',
  defaultBinCount: 12,
  defaultShowKde: false,
  defaultShowMarkers: true,
  defaultCsvEncoding: 'iso-8859-1',
};

export const DEFAULT_SCORING_WEIGHTS: TitleScoringWeights = {
  lengthSuitability: 35,
  readability: 25,
  keywordRelevance: 20,
  structuralDiversity: 10,
  referenceSimilarity: 10,
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage failures
  }
}

export function loadTitleHistory(): TitleHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTitleHistory(entries: TitleHistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, 60)));
  } catch {
    // ignore
  }
}

export function loadVariations(): TitleVariation[] {
  try {
    const raw = localStorage.getItem(VARIATIONS_KEY);
    if (!raw) {
      return [
        {
          id: 'var-1',
          title: 'I Analyzed 40,739 YouTube Titles to Find Patterns',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'var-2',
          title: 'YouTube Title Length Distribution Explained',
          createdAt: new Date().toISOString(),
        },
      ];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveVariations(variations: TitleVariation[]): void {
  try {
    localStorage.setItem(VARIATIONS_KEY, JSON.stringify(variations.slice(0, 40)));
  } catch {
    // ignore
  }
}

export function loadCustomDatasets(): DatasetEntry[] {
  try {
    const raw = localStorage.getItem(DATASETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Fallback persistence in localStorage for small datasets or when IndexedDB is unavailable.
 */
export function saveCustomDatasets(datasets: DatasetEntry[]): boolean {
  try {
    const customOnly = datasets
      .filter((d) => !d.isBuiltIn)
      .map((d) => ({
        ...d,
        rawCsvPreview: d.rawCsvPreview
          ? {
              ...d.rawCsvPreview,
              rows: d.rawCsvPreview.rows.slice(0, 25),
            }
          : undefined,
      }));
    localStorage.setItem(DATASETS_KEY, JSON.stringify(customOnly));
    return true;
  } catch {
    return false;
  }
}

export function loadCustomStopWords(): string[] {
  try {
    const raw = localStorage.getItem(STOPWORDS_CUSTOM_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function saveCustomStopWords(words: string[]): void {
  try {
    localStorage.setItem(STOPWORDS_CUSTOM_KEY, JSON.stringify(words));
  } catch {
    // ignore
  }
}

export function loadDisabledDefaultStopWords(): string[] {
  try {
    const raw = localStorage.getItem(STOPWORDS_DISABLED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function saveDisabledDefaultStopWords(words: string[]): void {
  try {
    localStorage.setItem(STOPWORDS_DISABLED_KEY, JSON.stringify(words));
  } catch {
    // ignore
  }
}

export function loadTitleCollections(): SavedTitleCollection[] {
  try {
    const raw = localStorage.getItem(COLLECTIONS_KEY);
    if (!raw) {
      const now = new Date().toISOString();
      return [
        {
          id: 'col-launch-bench',
          name: 'Channel Benchmark Drafts',
          description: 'Starter collection for comparing short vs. descriptive title formats.',
          titles: [
            'How Creators Test YouTube Title Lengths Using Real Benchmarks',
            'I Analyzed 40,739 YouTube Titles — Here Is the Data',
          ],
          createdAt: now,
          updatedAt: now,
        },
      ];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTitleCollections(collections: SavedTitleCollection[]): void {
  try {
    localStorage.setItem(COLLECTIONS_KEY, JSON.stringify(collections.slice(0, 30)));
  } catch {
    // ignore
  }
}

export function loadScoringWeights(): TitleScoringWeights {
  try {
    const raw = localStorage.getItem(SCORING_WEIGHTS_KEY);
    if (!raw) return DEFAULT_SCORING_WEIGHTS;
    return { ...DEFAULT_SCORING_WEIGHTS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SCORING_WEIGHTS;
  }
}

export function saveScoringWeights(weights: TitleScoringWeights): void {
  try {
    localStorage.setItem(SCORING_WEIGHTS_KEY, JSON.stringify(weights));
  } catch {
    // ignore
  }
}

export function loadAbExperiments(): AbExperimentEntry[] {
  try {
    const raw = localStorage.getItem(AB_EXPERIMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAbExperiments(entries: AbExperimentEntry[]): void {
  try {
    localStorage.setItem(AB_EXPERIMENTS_KEY, JSON.stringify(entries.slice(0, 100)));
  } catch {
    // ignore
  }
}

export function loadAnalystHistory(datasetId: string): AnalystMessage[] {
  try {
    const raw = localStorage.getItem(ANALYST_HISTORY_KEY);
    if (!raw) return [];
    const map = JSON.parse(raw) as Record<string, AnalystMessage[]>;
    const list = map?.[datasetId];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveAnalystHistory(datasetId: string, messages: AnalystMessage[]): void {
  try {
    const raw = localStorage.getItem(ANALYST_HISTORY_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, AnalystMessage[]>) : {};
    map[datasetId] = messages.slice(-40);
    // Keep at most 15 dataset threads to avoid filling localStorage
    const keys = Object.keys(map);
    if (keys.length > 15) {
      for (const oldKey of keys.slice(0, keys.length - 15)) {
        delete map[oldKey];
      }
    }
    localStorage.setItem(ANALYST_HISTORY_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function loadBrandVoiceRules(): BrandVoiceRules {
  try {
    const raw = localStorage.getItem(BRAND_VOICE_KEY);
    if (!raw) return DEFAULT_BRAND_VOICE;
    return { ...DEFAULT_BRAND_VOICE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_BRAND_VOICE;
  }
}

export function saveBrandVoiceRules(rules: BrandVoiceRules): void {
  try {
    localStorage.setItem(BRAND_VOICE_KEY, JSON.stringify(rules));
  } catch {
    // ignore
  }
}

export function loadAnalyticsPresets(): AnalyticsFilterPreset[] {
  try {
    const raw = localStorage.getItem(ANALYTICS_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAnalyticsPresets(presets: AnalyticsFilterPreset[]): void {
  try {
    localStorage.setItem(ANALYTICS_PRESETS_KEY, JSON.stringify(presets.slice(0, 30)));
  } catch {
    // ignore
  }
}

export function loadExplorerPresets(): ExplorerFilterPreset[] {
  try {
    const raw = localStorage.getItem(EXPLORER_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveExplorerPresets(presets: ExplorerFilterPreset[]): void {
  try {
    localStorage.setItem(EXPLORER_PRESETS_KEY, JSON.stringify(presets.slice(0, 30)));
  } catch {
    // ignore
  }
}

export function loadMetricSnapshots(): MetricSnapshotEntry[] {
  try {
    const raw = localStorage.getItem(METRIC_SNAPSHOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMetricSnapshots(entries: MetricSnapshotEntry[]): void {
  try {
    localStorage.setItem(METRIC_SNAPSHOTS_KEY, JSON.stringify(entries.slice(0, 100)));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ta-snapshots-updated'));
    }
  } catch {
    // ignore
  }
}

export function loadThumbnailDrafts(): ThumbnailDraft[] {
  try {
    const raw = localStorage.getItem(THUMBNAIL_DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveThumbnailDrafts(drafts: ThumbnailDraft[]): void {
  try {
    localStorage.setItem(THUMBNAIL_DRAFTS_KEY, JSON.stringify(drafts.slice(0, 12)));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ta-thumbnails-updated'));
    }
  } catch {
    // ignore quota errors for large image data URLs
  }
}

export function loadTrackedChannels(): TrackedCompetitorChannel[] {
  try {
    const raw = localStorage.getItem(TRACKED_CHANNELS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTrackedChannels(channels: TrackedCompetitorChannel[]): void {
  try {
    localStorage.setItem(TRACKED_CHANNELS_KEY, JSON.stringify(channels.slice(0, 30)));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ta-channels-updated'));
    }
  } catch {
    // ignore
  }
}

export function loadPipelineItems(): PackagingPipelineItem[] {
  try {
    const raw = localStorage.getItem(PIPELINE_ITEMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePipelineItems(items: PackagingPipelineItem[]): void {
  try {
    localStorage.setItem(PIPELINE_ITEMS_KEY, JSON.stringify(items.slice(0, 80)));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ta-pipeline-updated'));
    }
  } catch {
    // ignore
  }
}

