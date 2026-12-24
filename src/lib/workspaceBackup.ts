import {
  AppSettings,
  DatasetEntry,
  SavedTitleCollection,
  TitleHistoryEntry,
  TitleScoringWeights,
  TitleVariation,
} from '../types/analysis';
import { DEFAULT_SCORING_WEIGHTS, DEFAULT_SETTINGS } from './storage';
import { DEFAULT_PERCENTILES } from './titleAnalysis';
import { triggerFileDownload } from './exportUtils';

export const WORKSPACE_BACKUP_FORMAT = 'titleanalysis-studio-backup' as const;
export const WORKSPACE_BACKUP_VERSION = 1 as const;

export interface WorkspaceBackupPayload {
  format: typeof WORKSPACE_BACKUP_FORMAT;
  version: typeof WORKSPACE_BACKUP_VERSION;
  exportedAt: string;
  settings: AppSettings;
  percentiles: number[];
  scoringWeights: TitleScoringWeights;
  customStopWords: string[];
  disabledDefaultStopWords: string[];
  variations: TitleVariation[];
  history: TitleHistoryEntry[];
  collections: SavedTitleCollection[];
  customDatasets: DatasetEntry[];
}

export interface WorkspaceBackupInput {
  settings: AppSettings;
  percentiles: number[];
  scoringWeights: TitleScoringWeights;
  customStopWords: string[];
  disabledDefaultStopWords: string[];
  variations: TitleVariation[];
  history: TitleHistoryEntry[];
  collections: SavedTitleCollection[];
  customDatasets: DatasetEntry[];
}

export function buildWorkspaceBackupPayload(
  input: WorkspaceBackupInput,
): WorkspaceBackupPayload {
  return {
    format: WORKSPACE_BACKUP_FORMAT,
    version: WORKSPACE_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    settings: input.settings,
    percentiles: input.percentiles,
    scoringWeights: input.scoringWeights,
    customStopWords: input.customStopWords,
    disabledDefaultStopWords: input.disabledDefaultStopWords,
    variations: input.variations,
    history: input.history,
    collections: input.collections,
    customDatasets: input.customDatasets
      .filter((d) => !d.isBuiltIn)
      .map((d) => ({
        ...d,
        rawCsvPreview: d.rawCsvPreview
          ? {
              ...d.rawCsvPreview,
              rows: d.rawCsvPreview.rows.slice(0, 25),
            }
          : undefined,
      })),
  };
}

export function exportWorkspaceBackupFile(input: WorkspaceBackupInput): string {
  const payload = buildWorkspaceBackupPayload(input);
  const dateStamp = payload.exportedAt.slice(0, 10);
  const filename = `titleanalysis_workspace_backup_${dateStamp}.json`;
  triggerFileDownload(
    JSON.stringify(payload, null, 2),
    filename,
    'application/json;charset=utf-8;',
  );
  return filename;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isValidNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isValidDatasetEntry(v: unknown): v is DatasetEntry {
  if (!isPlainObject(v)) return false;
  if (typeof v.id !== 'string' || v.id.trim().length === 0) return false;
  if (typeof v.name !== 'string' || v.name.trim().length === 0) return false;
  if (!Array.isArray(v.lengths) || !v.lengths.every((n) => isValidNumber(n) && n >= 0)) {
    return false;
  }
  if (!Array.isArray(v.records)) return false;
  if (!isPlainObject(v.quality)) return false;
  return true;
}

export type ParseBackupResult =
  | { ok: true; data: WorkspaceBackupPayload }
  | { ok: false; error: string };

export function validateAndParseWorkspaceBackup(rawJson: string): ParseBackupResult {
  if (!rawJson || !rawJson.trim()) {
    return { ok: false, error: 'Backup file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Please choose a valid backup file.' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  if (parsed.format !== WORKSPACE_BACKUP_FORMAT) {
    return {
      ok: false,
      error: `Unrecognized backup format. Expected "${WORKSPACE_BACKUP_FORMAT}".`,
    };
  }

  if (parsed.version !== WORKSPACE_BACKUP_VERSION) {
    return {
      ok: false,
      error: `Unsupported backup version (${String(parsed.version)}). Expected version ${WORKSPACE_BACKUP_VERSION}.`,
    };
  }

  // Validate settings
  const rawSettings = isPlainObject(parsed.settings) ? parsed.settings : {};
  const validThemes = new Set(['light', 'dark', 'system']);
  const validEncodings = new Set(['utf-8', 'iso-8859-1']);
  const settings: AppSettings = {
    theme:
      typeof rawSettings.theme === 'string' && validThemes.has(rawSettings.theme)
        ? (rawSettings.theme as AppSettings['theme'])
        : DEFAULT_SETTINGS.theme,
    defaultDatasetId:
      typeof rawSettings.defaultDatasetId === 'string' && rawSettings.defaultDatasetId.trim()
        ? rawSettings.defaultDatasetId
        : DEFAULT_SETTINGS.defaultDatasetId,
    defaultBinCount:
      isValidNumber(rawSettings.defaultBinCount)
        ? Math.max(5, Math.min(40, Math.round(rawSettings.defaultBinCount)))
        : DEFAULT_SETTINGS.defaultBinCount,
    defaultShowKde:
      typeof rawSettings.defaultShowKde === 'boolean'
        ? rawSettings.defaultShowKde
        : DEFAULT_SETTINGS.defaultShowKde,
    defaultShowMarkers:
      typeof rawSettings.defaultShowMarkers === 'boolean'
        ? rawSettings.defaultShowMarkers
        : DEFAULT_SETTINGS.defaultShowMarkers,
    defaultCsvEncoding:
      typeof rawSettings.defaultCsvEncoding === 'string' &&
      validEncodings.has(rawSettings.defaultCsvEncoding)
        ? (rawSettings.defaultCsvEncoding as AppSettings['defaultCsvEncoding'])
        : DEFAULT_SETTINGS.defaultCsvEncoding,
  };

  // Validate percentiles
  const percentiles =
    Array.isArray(parsed.percentiles) &&
    parsed.percentiles.length > 0 &&
    parsed.percentiles.every((p) => isValidNumber(p) && p > 0 && p < 1)
      ? parsed.percentiles
      : [...DEFAULT_PERCENTILES];

  // Validate scoring weights
  const rawWeights = isPlainObject(parsed.scoringWeights) ? parsed.scoringWeights : {};
  const scoringWeights: TitleScoringWeights = {
    lengthSuitability:
      isValidNumber(rawWeights.lengthSuitability) && rawWeights.lengthSuitability >= 0
        ? rawWeights.lengthSuitability
        : DEFAULT_SCORING_WEIGHTS.lengthSuitability,
    readability:
      isValidNumber(rawWeights.readability) && rawWeights.readability >= 0
        ? rawWeights.readability
        : DEFAULT_SCORING_WEIGHTS.readability,
    keywordRelevance:
      isValidNumber(rawWeights.keywordRelevance) && rawWeights.keywordRelevance >= 0
        ? rawWeights.keywordRelevance
        : DEFAULT_SCORING_WEIGHTS.keywordRelevance,
    structuralDiversity:
      isValidNumber(rawWeights.structuralDiversity) && rawWeights.structuralDiversity >= 0
        ? rawWeights.structuralDiversity
        : DEFAULT_SCORING_WEIGHTS.structuralDiversity,
    referenceSimilarity:
      isValidNumber(rawWeights.referenceSimilarity) && rawWeights.referenceSimilarity >= 0
        ? rawWeights.referenceSimilarity
        : DEFAULT_SCORING_WEIGHTS.referenceSimilarity,
  };

  // Validate string lists
  const customStopWords = Array.isArray(parsed.customStopWords)
    ? parsed.customStopWords
        .filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
        .map((w) => w.trim().toLowerCase())
    : [];
  const disabledDefaultStopWords = Array.isArray(parsed.disabledDefaultStopWords)
    ? parsed.disabledDefaultStopWords
        .filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
        .map((w) => w.trim().toLowerCase())
    : [];

  // Validate variations
  if (parsed.variations !== undefined && !Array.isArray(parsed.variations)) {
    return { ok: false, error: 'Backup field "variations" must be an array.' };
  }
  const variations: TitleVariation[] = (Array.isArray(parsed.variations) ? parsed.variations : [])
    .filter(
      (v): v is TitleVariation =>
        isPlainObject(v) &&
        typeof v.id === 'string' &&
        typeof v.title === 'string' &&
        v.title.trim().length > 0,
    )
    .map((v) => ({
      id: v.id,
      title: v.title,
      createdAt: typeof v.createdAt === 'string' ? v.createdAt : new Date().toISOString(),
    }));

  // Validate history
  if (parsed.history !== undefined && !Array.isArray(parsed.history)) {
    return { ok: false, error: 'Backup field "history" must be an array.' };
  }
  const history: TitleHistoryEntry[] = (Array.isArray(parsed.history) ? parsed.history : []).filter(
    (h): h is TitleHistoryEntry =>
      isPlainObject(h) &&
      typeof h.id === 'string' &&
      typeof h.title === 'string' &&
      isValidNumber(h.charCount) &&
      isValidNumber(h.wordCount),
  );

  // Validate collections
  if (parsed.collections !== undefined && !Array.isArray(parsed.collections)) {
    return { ok: false, error: 'Backup field "collections" must be an array.' };
  }
  const collections: SavedTitleCollection[] = (
    Array.isArray(parsed.collections) ? parsed.collections : []
  )
    .filter(
      (c): c is SavedTitleCollection =>
        isPlainObject(c) &&
        typeof c.id === 'string' &&
        typeof c.name === 'string' &&
        Array.isArray(c.titles),
    )
    .map((c) => ({
      id: c.id,
      name: c.name,
      description: typeof c.description === 'string' ? c.description : '',
      titles: c.titles.filter((t): t is string => typeof t === 'string'),
      createdAt: typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
      updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : new Date().toISOString(),
    }));

  // Validate custom datasets
  if (parsed.customDatasets !== undefined && !Array.isArray(parsed.customDatasets)) {
    return { ok: false, error: 'Backup field "customDatasets" must be an array.' };
  }
  const rawDatasets = Array.isArray(parsed.customDatasets) ? parsed.customDatasets : [];
  const customDatasets: DatasetEntry[] = [];
  for (const ds of rawDatasets) {
    if (!isValidDatasetEntry(ds)) {
      return {
        ok: false,
        error: 'One or more custom datasets in the backup file failed schema validation.',
      };
    }
    customDatasets.push({
      ...ds,
      isBuiltIn: false,
      storageBackend: 'indexeddb',
      description: typeof ds.description === 'string' ? ds.description : '',
      createdAt: typeof ds.createdAt === 'string' ? ds.createdAt : new Date().toISOString(),
      updatedAt: typeof ds.updatedAt === 'string' ? ds.updatedAt : new Date().toISOString(),
    });
  }

  return {
    ok: true,
    data: {
      format: WORKSPACE_BACKUP_FORMAT,
      version: WORKSPACE_BACKUP_VERSION,
      exportedAt:
        typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      settings,
      percentiles,
      scoringWeights,
      customStopWords,
      disabledDefaultStopWords,
      variations,
      history,
      collections,
      customDatasets,
    },
  };
}
