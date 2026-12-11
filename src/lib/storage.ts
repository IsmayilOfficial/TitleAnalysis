import {
  AppSettings,
  DatasetEntry,
  TitleHistoryEntry,
  TitleVariation,
} from '../types/analysis';

const SETTINGS_KEY = 'ta_studio_settings_v1';
const HISTORY_KEY = 'ta_studio_history_v1';
const VARIATIONS_KEY = 'ta_studio_variations_v1';
const DATASETS_KEY = 'ta_studio_datasets_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  defaultDatasetId: 'builtin-russia-baseline',
  defaultBinCount: 12,
  defaultShowKde: false,
  defaultShowMarkers: true,
  defaultCsvEncoding: 'iso-8859-1',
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
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, 50)));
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
 * Attempts to persist user-imported datasets locally.
 * Returns true if persisted, false if browser localStorage quota was exceeded.
 */
export function saveCustomDatasets(datasets: DatasetEntry[]): boolean {
  try {
    const customOnly = datasets
      .filter((d) => !d.isBuiltIn)
      .map((d) => ({
        ...d,
        // Cap persisted raw preview to keep localStorage lightweight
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
