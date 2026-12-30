import {
  DatasetEntry,
  DatasetQualityReport,
  TitleRecord,
} from '../types/analysis';
import { MAX_CSV_ROWS } from './csvParser';
import { computeFullStats, getCodePointLength } from './titleAnalysis';

export interface SliceCleanOptions {
  keyword: string;
  minLen: number | null;
  maxLen: number | null;
  excludeOutliers: boolean;
  trimWhitespace: boolean;
  stripChannelTags: boolean;
  deduplicate: boolean;
}

export interface SliceCleanPreview {
  records: TitleRecord[];
  lengths: number[];
  beforeCount: number;
  afterCount: number;
  strippedTagCount: number;
  removedOutlierCount: number;
  removedDuplicateCount: number;
  removedFilterCount: number;
  lowerFence: number | null;
  upperFence: number | null;
  isLengthOnly: boolean;
}

/**
 * Strips a trailing channel/brand suffix separated by `|`, `—`, `–`, or ` - `.
 * Leaves short prefixes intact so titles like "A | B" aren't gutted.
 */
export function stripTrailingChannelTag(title: string): {
  cleaned: string;
  stripped: boolean;
} {
  const match = title.match(/^(.*?)\s*(?:\||—|–|\s-\s)\s*([^|—–]{1,60})$/);
  if (!match) {
    return { cleaned: title, stripped: false };
  }
  const prefix = match[1].trim();
  const suffix = match[2].trim();
  if (prefix.length < 3 || suffix.length === 0) {
    return { cleaned: title, stripped: false };
  }
  return { cleaned: prefix, stripped: true };
}

export function normalizeTitleWhitespace(title: string): string {
  return title.trim().replace(/\s+/g, ' ');
}

export function recomputeDatasetQuality(
  records: TitleRecord[],
  baseQuality: DatasetQualityReport,
): DatasetQualityReport {
  const seen = new Set<string>();
  let duplicateCount = 0;
  let datedRowCount = 0;
  let outcomeRowCount = 0;

  for (const r of records) {
    if (seen.has(r.title)) duplicateCount++;
    else seen.add(r.title);
    if (r.publishedAt) datedRowCount++;
    if (typeof r.views === 'number' && Number.isFinite(r.views)) outcomeRowCount++;
  }

  return {
    ...baseQuality,
    validCount: records.length,
    uniqueTitleCount: seen.size,
    duplicateCount,
    datedRowCount,
    outcomeRowCount,
  };
}

export function cleanAndSliceDataset(
  source: DatasetEntry,
  options: SliceCleanOptions,
): SliceCleanPreview {
  const stats = options.excludeOutliers
    ? computeFullStats(source.lengths)
    : null;
  const lowerFence = stats ? stats.outliers.lowerFence : null;
  const upperFence = stats ? stats.outliers.upperFence : null;
  const kw = options.keyword.trim().toLowerCase();

  // Handle synthetic length-only baseline datasets
  if (source.records.length === 0) {
    const beforeCount = source.lengths.length;
    let removedOutlierCount = 0;
    let removedFilterCount = 0;
    const lengths: number[] = [];

    for (const len of source.lengths) {
      if (options.minLen !== null && len < options.minLen) {
        removedFilterCount++;
        continue;
      }
      if (options.maxLen !== null && len > options.maxLen) {
        removedFilterCount++;
        continue;
      }
      if (
        options.excludeOutliers &&
        lowerFence !== null &&
        upperFence !== null &&
        (len < lowerFence || len > upperFence)
      ) {
        removedOutlierCount++;
        continue;
      }
      lengths.push(len);
    }

    return {
      records: [],
      lengths,
      beforeCount,
      afterCount: lengths.length,
      strippedTagCount: 0,
      removedOutlierCount,
      removedDuplicateCount: 0,
      removedFilterCount,
      lowerFence,
      upperFence,
      isLengthOnly: true,
    };
  }

  const beforeCount = source.records.length;
  let strippedTagCount = 0;
  let removedOutlierCount = 0;
  let removedDuplicateCount = 0;
  let removedFilterCount = 0;

  const seen = new Set<string>();
  const records: TitleRecord[] = [];

  for (const rec of source.records) {
    let title = rec.title;
    if (options.trimWhitespace) {
      title = normalizeTitleWhitespace(title);
    }
    if (options.stripChannelTags) {
      const res = stripTrailingChannelTag(title);
      if (res.stripped) {
        title = options.trimWhitespace ? normalizeTitleWhitespace(res.cleaned) : res.cleaned;
        strippedTagCount++;
      }
    }
    if (!title) {
      removedFilterCount++;
      continue;
    }

    const length = getCodePointLength(title);

    if (kw && !title.toLowerCase().includes(kw)) {
      removedFilterCount++;
      continue;
    }
    if (options.minLen !== null && length < options.minLen) {
      removedFilterCount++;
      continue;
    }
    if (options.maxLen !== null && length > options.maxLen) {
      removedFilterCount++;
      continue;
    }
    if (
      options.excludeOutliers &&
      lowerFence !== null &&
      upperFence !== null &&
      (length < lowerFence || length > upperFence)
    ) {
      removedOutlierCount++;
      continue;
    }
    if (options.deduplicate) {
      const key = title.toLowerCase();
      if (seen.has(key)) {
        removedDuplicateCount++;
        continue;
      }
      seen.add(key);
    }

    records.push({
      ...rec,
      id: records.length,
      title,
      length,
    });
  }

  return {
    records,
    lengths: records.map((r) => r.length),
    beforeCount,
    afterCount: records.length,
    strippedTagCount,
    removedOutlierCount,
    removedDuplicateCount,
    removedFilterCount,
    lowerFence,
    upperFence,
    isLengthOnly: false,
  };
}

export function buildSlicedDatasetEntry(
  source: DatasetEntry,
  preview: SliceCleanPreview,
  name: string,
): DatasetEntry {
  const now = new Date().toISOString();
  const notes: string[] = [];
  if (preview.strippedTagCount > 0) {
    notes.push(`${preview.strippedTagCount} channel tags stripped`);
  }
  if (preview.removedOutlierCount > 0) {
    notes.push(`${preview.removedOutlierCount} outliers excluded`);
  }
  if (preview.removedDuplicateCount > 0) {
    notes.push(`${preview.removedDuplicateCount} duplicates removed`);
  }
  const suffix = notes.length > 0 ? ` (${notes.join(', ')})` : '';

  const quality: DatasetQualityReport = preview.isLengthOnly
    ? {
        ...source.quality,
        totalRowsDetected: preview.beforeCount,
        validCount: preview.afterCount,
        duplicateCount: 0,
        uniqueTitleCount: 0,
      }
    : recomputeDatasetQuality(preview.records, {
        ...source.quality,
        totalRowsDetected: preview.beforeCount,
        deduplicatedRows: preview.removedDuplicateCount,
      });

  return {
    id: `slice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || `${source.name} (Cleaned)`,
    description: `Sliced from "${source.name}" (${preview.beforeCount.toLocaleString()} → ${preview.afterCount.toLocaleString()} rows)${suffix}.`,
    provenance: source.provenance === 'synthetic-baseline' ? 'synthetic-baseline' : 'imported-csv',
    isBuiltIn: false,
    createdAt: now,
    updatedAt: now,
    lengths: preview.lengths,
    records: preview.records,
    quality,
  };
}

export function mergeTwoDatasets(
  dsA: DatasetEntry,
  dsB: DatasetEntry,
  options: { name: string; deduplicate: boolean },
): { entry: DatasetEntry; removedDuplicates: number; isLengthOnly: boolean } {
  const now = new Date().toISOString();
  const bothHaveRecords = dsA.records.length > 0 && dsB.records.length > 0;

  if (!bothHaveRecords) {
    const lengths = [...dsA.lengths, ...dsB.lengths];
    return {
      isLengthOnly: true,
      removedDuplicates: 0,
      entry: {
        id: `merge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: options.name.trim() || `${dsA.name} + ${dsB.name}`,
        description: `Numeric-only merge of "${dsA.name}" (${dsA.lengths.length.toLocaleString()}) and "${dsB.name}" (${dsB.lengths.length.toLocaleString()}) — one or both sources lacked title text.`,
        provenance: 'synthetic-baseline',
        isBuiltIn: false,
        createdAt: now,
        updatedAt: now,
        lengths,
        records: [],
        quality: {
          totalRowsDetected: lengths.length,
          validCount: lengths.length,
          emptyRows: 0,
          invalidRows: 0,
          duplicateCount: 0,
          uniqueTitleCount: 0,
          truncated: false,
          maxRowLimit: MAX_CSV_ROWS,
          titleColumn: 'merged_lengths',
        },
      },
    };
  }

  const combinedRaw = [...dsA.records, ...dsB.records];
  const seen = new Set<string>();
  const records: TitleRecord[] = [];
  let removedDuplicates = 0;

  for (const rec of combinedRaw) {
    if (options.deduplicate) {
      const key = rec.title.trim().toLowerCase();
      if (seen.has(key)) {
        removedDuplicates++;
        continue;
      }
      seen.add(key);
    }
    records.push({
      ...rec,
      id: records.length,
    });
  }

  const outcomeColumn = dsA.quality.outcomeColumn || dsB.quality.outcomeColumn;
  const dateColumn = dsA.quality.dateColumn || dsB.quality.dateColumn;

  const baseQuality: DatasetQualityReport = {
    totalRowsDetected: combinedRaw.length,
    validCount: records.length,
    emptyRows: 0,
    invalidRows: 0,
    duplicateCount: 0,
    uniqueTitleCount: 0,
    truncated: false,
    maxRowLimit: MAX_CSV_ROWS,
    encoding: 'utf-8',
    titleColumn: `${dsA.quality.titleColumn ?? 'title'} + ${dsB.quality.titleColumn ?? 'title'}`,
    dateColumn,
    outcomeColumn,
    deduplicatedRows: removedDuplicates,
  };

  return {
    isLengthOnly: false,
    removedDuplicates,
    entry: {
      id: `merge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: options.name.trim() || `${dsA.name} + ${dsB.name}`,
      description: `Merged "${dsA.name}" (${dsA.records.length.toLocaleString()}) and "${dsB.name}" (${dsB.records.length.toLocaleString()})${removedDuplicates > 0 ? `; ${removedDuplicates.toLocaleString()} exact duplicates removed` : ''}.`,
      provenance: 'imported-csv',
      isBuiltIn: false,
      createdAt: now,
      updatedAt: now,
      lengths: records.map((r) => r.length),
      records,
      quality: recomputeDatasetQuality(records, baseQuality),
    },
  };
}

/**
 * Combines 2 or more saved datasets into a single dataset with optional exact-title deduplication.
 */
export function mergeMultipleDatasets(
  sources: DatasetEntry[],
  options: { name: string; deduplicate: boolean },
): { entry: DatasetEntry; removedDuplicates: number; isLengthOnly: boolean } {
  if (sources.length === 0) {
    throw new Error('At least one dataset is required to merge.');
  }
  if (sources.length === 1) {
    const solo = sources[0];
    return { entry: solo, removedDuplicates: 0, isLengthOnly: solo.records.length === 0 };
  }
  if (sources.length === 2) {
    return mergeTwoDatasets(sources[0], sources[1], options);
  }

  const now = new Date().toISOString();
  const allHaveRecords = sources.every((ds) => ds.records.length > 0);
  const defaultName = sources.map((s) => s.name).slice(0, 3).join(' + ') + (sources.length > 3 ? ` (+${sources.length - 3})` : '');

  if (!allHaveRecords) {
    const lengths = sources.flatMap((ds) => ds.lengths).slice(0, MAX_CSV_ROWS);
    return {
      isLengthOnly: true,
      removedDuplicates: 0,
      entry: {
        id: `merge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: options.name.trim() || defaultName,
        description: `Numeric-only merge across ${sources.length} datasets (${lengths.length.toLocaleString()} rows).`,
        provenance: 'synthetic-baseline',
        isBuiltIn: false,
        createdAt: now,
        updatedAt: now,
        lengths,
        records: [],
        quality: {
          totalRowsDetected: lengths.length,
          validCount: lengths.length,
          emptyRows: 0,
          invalidRows: 0,
          duplicateCount: 0,
          uniqueTitleCount: 0,
          truncated: false,
          maxRowLimit: MAX_CSV_ROWS,
          titleColumn: 'merged_lengths',
        },
      },
    };
  }

  const combinedRaw = sources.flatMap((ds) => ds.records);
  const seen = new Set<string>();
  const records: TitleRecord[] = [];
  let removedDuplicates = 0;

  for (const rec of combinedRaw) {
    if (records.length >= MAX_CSV_ROWS) break;
    if (options.deduplicate) {
      const key = rec.title.trim().toLowerCase();
      if (seen.has(key)) {
        removedDuplicates++;
        continue;
      }
      seen.add(key);
    }
    records.push({
      ...rec,
      id: records.length,
    });
  }

  const outcomeColumn = sources.find((s) => s.quality.outcomeColumn)?.quality.outcomeColumn;
  const dateColumn = sources.find((s) => s.quality.dateColumn)?.quality.dateColumn;

  const baseQuality: DatasetQualityReport = {
    totalRowsDetected: combinedRaw.length,
    validCount: records.length,
    emptyRows: 0,
    invalidRows: 0,
    duplicateCount: 0,
    uniqueTitleCount: 0,
    truncated: combinedRaw.length > MAX_CSV_ROWS,
    maxRowLimit: MAX_CSV_ROWS,
    encoding: 'utf-8',
    titleColumn: 'merged_titles',
    dateColumn,
    outcomeColumn,
    deduplicatedRows: removedDuplicates,
  };

  return {
    isLengthOnly: false,
    removedDuplicates,
    entry: {
      id: `merge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: options.name.trim() || defaultName,
      description: `Merged ${sources.length} datasets (${records.length.toLocaleString()} titles${removedDuplicates > 0 ? `; ${removedDuplicates.toLocaleString()} exact duplicates removed` : ''}).`,
      provenance: 'imported-csv',
      isBuiltIn: false,
      createdAt: now,
      updatedAt: now,
      lengths: records.map((r) => r.length),
      records,
      quality: recomputeDatasetQuality(records, baseQuality),
    },
  };
}

/**
 * Remaps a dataset's active outcome metric (`record.views` & `quality.outcomeColumn`)
 * to another pre-extracted numeric column without requiring CSV re-upload.
 */
export function switchDatasetOutcomeColumn(
  dataset: DatasetEntry,
  columnName: string,
): DatasetEntry {
  const columnValues = dataset.availableOutcomeColumns?.[columnName];
  if (!columnValues || columnValues.length !== dataset.records.length) {
    return dataset;
  }

  const nextRecords: TitleRecord[] = dataset.records.map((rec, idx) => {
    const val = columnValues[idx];
    if (val === null || val === undefined || !Number.isFinite(val)) {
      const rest = { ...rec };
      delete rest.views;
      return rest;
    }
    return { ...rec, views: val };
  });

  const nextQuality = recomputeDatasetQuality(nextRecords, {
    ...dataset.quality,
    outcomeColumn: columnName,
  });

  return {
    ...dataset,
    updatedAt: new Date().toISOString(),
    records: nextRecords,
    quality: nextQuality,
  };
}

