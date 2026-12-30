import { DatasetQualityReport, TitleRecord } from '../types/analysis';
import { getCodePointLength } from './titleAnalysis';

export const MAX_CSV_ROWS = 250000;

export interface ParsedCsvResult {
  headers: string[];
  rows: string[][];
  suggestedTitleColumnIndex: number;
  suggestedDateColumnIndex: number | null;
  suggestedOutcomeColumnIndex: number | null;
  delimiter: string;
  totalRowsDetected: number;
  emptyRows: number;
  truncated: boolean;
}

export interface ExtractedColumnData {
  records: TitleRecord[];
  lengths: number[];
  quality: DatasetQualityReport;
  availableOutcomeColumns?: Record<string, Array<number | null>>;
}

export type DeduplicationStrategy = 'first' | 'highest-outcome' | 'latest-date';

export interface ExtractColumnOptions {
  dateColumnIndex?: number | null;
  outcomeColumnIndex?: number | null;
  deduplicateByTitle?: boolean;
  deduplicationStrategy?: DeduplicationStrategy;
}

/**
 * Heuristically detects the CSV delimiter from the header line.
 */
export function detectCsvDelimiter(sampleText: string): string {
  const firstNewline = sampleText.search(/\r?\n/);
  const firstLine =
    firstNewline === -1 ? sampleText.slice(0, 2000) : sampleText.slice(0, firstNewline);

  const candidates = [',', ';', '\t'];
  let bestDelim = ',';
  let bestCount = -1;

  for (const delim of candidates) {
    let count = 0;
    let inQuotes = false;
    for (let i = 0; i < firstLine.length; i++) {
      const ch = firstLine[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && ch === delim) count++;
    }
    if (count > bestCount) {
      bestCount = count;
      bestDelim = delim;
    }
  }
  return bestDelim;
}

/**
 * Parses common ISO dates, YouTube export dates, and Kaggle YY.DD.MM trending dates.
 */
export function parseFlexibleDateToIso(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  // Kaggle YouTube trending format: YY.DD.MM (e.g., 17.14.11 -> 2017-11-14)
  const kaggleMatch = /^(\d{2})\.(\d{2})\.(\d{2})$/.exec(trimmed);
  if (kaggleMatch) {
    const year = 2000 + Number(kaggleMatch[1]);
    const day = Number(kaggleMatch[2]);
    const month = Number(kaggleMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(Date.UTC(year, month - 1, day));
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    }
  }

  // Standard ISO / RFC date strings (require at least year digits)
  if (!/\d{4}/.test(trimmed)) return undefined;
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return undefined;
  const dateObj = new Date(parsed);
  const yr = dateObj.getUTCFullYear();
  if (yr < 2000 || yr > 2100) return undefined;
  return dateObj.toISOString();
}

/**
 * Parses RFC-4180 CSV text in the browser, tracking empty rows and communicating
 * explicitly if MAX_CSV_ROWS is reached (never silently truncating).
 */
export function parseCsvText(
  text: string,
  delimiterOverride?: string,
  maxRows = MAX_CSV_ROWS,
): ParsedCsvResult {
  const delimiter = delimiterOverride || detectCsvDelimiter(text);
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;
  let emptyRows = 0;
  let totalRowsDetected = 0;
  let truncated = false;

  const len = text.length;
  for (let i = 0; i < len; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < len && text[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && i + 1 < len && text[i + 1] === '\n') {
        i++;
      }
      currentRow.push(currentField);
      const isRowEmpty = currentRow.every((cell) => cell.trim() === '');
      if (isRowEmpty) {
        if (rows.length > 0) emptyRows++;
      } else {
        if (rows.length > 0) totalRowsDetected++;
        if (rows.length < maxRows + 1) {
          rows.push(currentRow);
        } else {
          truncated = true;
        }
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    const isRowEmpty = currentRow.every((cell) => cell.trim() === '');
    if (isRowEmpty) {
      if (rows.length > 0) emptyRows++;
    } else {
      if (rows.length > 0) totalRowsDetected++;
      if (rows.length < maxRows + 1) {
        rows.push(currentRow);
      } else {
        truncated = true;
      }
    }
  }

  if (rows.length === 0) {
    return {
      headers: [],
      rows: [],
      suggestedTitleColumnIndex: 0,
      suggestedDateColumnIndex: null,
      suggestedOutcomeColumnIndex: null,
      delimiter,
      totalRowsDetected: 0,
      emptyRows,
      truncated: false,
    };
  }

  const headers = rows[0].map((h, idx) =>
    h.replace(/^\uFEFF/, '').trim() || `column_${idx + 1}`,
  );
  const dataRows = rows.slice(1);

  const preferredNames = [
    'title',
    'video_title',
    'name',
    'headline',
    'subject',
    'caption',
  ];
  let suggestedTitleColumnIndex = headers.findIndex((h) =>
    preferredNames.includes(h.toLowerCase()),
  );
  if (suggestedTitleColumnIndex === -1) {
    suggestedTitleColumnIndex = headers.findIndex((h) =>
      h.toLowerCase().includes('title'),
    );
  }
  if (suggestedTitleColumnIndex === -1) {
    suggestedTitleColumnIndex = 0;
  }

  const dateColCandidates = [
    'publish_time',
    'published_at',
    'trending_date',
    'date',
    'upload_date',
    'created_at',
    'published',
  ];
  const foundDateIdx = headers.findIndex(
    (h, idx) =>
      idx !== suggestedTitleColumnIndex &&
      (dateColCandidates.includes(h.toLowerCase()) ||
        h.toLowerCase().includes('date') ||
        h.toLowerCase().includes('publish')),
  );

  const outcomeColCandidates = ['views', 'view_count', 'likes', 'score', 'impressions'];
  const foundOutcomeIdx = headers.findIndex(
    (h, idx) =>
      idx !== suggestedTitleColumnIndex &&
      idx !== foundDateIdx &&
      outcomeColCandidates.includes(h.toLowerCase()),
  );

  return {
    headers,
    rows: dataRows,
    suggestedTitleColumnIndex,
    suggestedDateColumnIndex: foundDateIdx >= 0 ? foundDateIdx : null,
    suggestedOutcomeColumnIndex: foundOutcomeIdx >= 0 ? foundOutcomeIdx : null,
    delimiter,
    totalRowsDetected,
    emptyRows,
    truncated,
  };
}

/**
 * Extracts title records, optional dates, optional numeric outcomes, duplicate counts,
 * and invalid/missing values for a mapped column.
 */
export function extractTitlesFromParsedCsv(
  parsed: ParsedCsvResult,
  columnIndex: number,
  encoding: 'utf-8' | 'iso-8859-1',
  options?: ExtractColumnOptions,
): ExtractedColumnData {
  const records: TitleRecord[] = [];
  const lengths: number[] = [];
  const keptOrigRowIndices: number[] = [];
  const seen = new Set<string>();
  let invalidRows = 0;
  let duplicateCount = 0;
  let datedRowCount = 0;
  let outcomeRowCount = 0;

  const dateColIdx =
    options?.dateColumnIndex !== undefined
      ? options.dateColumnIndex
      : parsed.suggestedDateColumnIndex;
  const outcomeColIdx =
    options?.outcomeColumnIndex !== undefined
      ? options.outcomeColumnIndex
      : parsed.suggestedOutcomeColumnIndex;

  // Detect YouTube Studio metrics columns
  const lowerHeaders = parsed.headers.map((h) => h.toLowerCase());
  const impressionsColIdx = lowerHeaders.findIndex(
    (h, idx) =>
      idx !== columnIndex &&
      idx !== dateColIdx &&
      h.includes('impression') &&
      !h.includes('ctr') &&
      !h.includes('click') &&
      !h.includes('rate'),
  );

  const ctrColIdx = lowerHeaders.findIndex(
    (h, idx) =>
      idx !== columnIndex &&
      idx !== dateColIdx &&
      (h.includes('ctr') ||
        (h.includes('click') && h.includes('rate')) ||
        (h.includes('impression') && (h.includes('rate') || h.includes('click')))),
  );

  const retentionColIdx = lowerHeaders.findIndex(
    (h, idx) =>
      idx !== columnIndex &&
      idx !== dateColIdx &&
      (h.includes('retention') ||
        h.includes('percentage viewed') ||
        (h.includes('average') && h.includes('percent'))),
  );

  const durationColIdx = lowerHeaders.findIndex(
    (h, idx) =>
      idx !== columnIndex &&
      idx !== dateColIdx &&
      (h.includes('duration') || (h.includes('video') && h.includes('length'))),
  );

  for (let i = 0; i < parsed.rows.length; i++) {
    const row = parsed.rows[i];
    const rawCell = row[columnIndex];
    if (rawCell === undefined || rawCell === null) {
      invalidRows++;
      continue;
    }
    const trimmed = rawCell.trim();
    if (trimmed.length === 0) {
      invalidRows++;
      continue;
    }
    if (seen.has(trimmed)) {
      duplicateCount++;
    } else {
      seen.add(trimmed);
    }

    let publishedAt: string | undefined;
    if (dateColIdx !== null && dateColIdx !== undefined && dateColIdx >= 0) {
      publishedAt = parseFlexibleDateToIso(row[dateColIdx]);
      if (publishedAt) datedRowCount++;
    }

    let views: number | undefined;
    if (outcomeColIdx !== null && outcomeColIdx !== undefined && outcomeColIdx >= 0) {
      const rawOutcome = (row[outcomeColIdx] ?? '').replace(/,/g, '').trim();
      if (rawOutcome.length > 0) {
        const parsedNum = Number(rawOutcome);
        if (Number.isFinite(parsedNum) && parsedNum >= 0) {
          views = parsedNum;
          outcomeRowCount++;
        }
      }
    }

    let impressions: number | undefined;
    if (impressionsColIdx >= 0) {
      const rawImp = (row[impressionsColIdx] ?? '').replace(/,/g, '').trim();
      const num = Number(rawImp);
      if (Number.isFinite(num) && num >= 0) impressions = num;
    }

    let impressionsCtr: number | undefined;
    if (ctrColIdx >= 0) {
      const rawCtr = (row[ctrColIdx] ?? '').replace(/[%,\s]/g, '').trim();
      const num = Number(rawCtr);
      if (Number.isFinite(num) && num >= 0) impressionsCtr = num;
    }

    let averagePercentageViewed: number | undefined;
    if (retentionColIdx >= 0) {
      const rawRet = (row[retentionColIdx] ?? '').replace(/[%,\s]/g, '').trim();
      const num = Number(rawRet);
      if (Number.isFinite(num) && num >= 0) averagePercentageViewed = num;
    }

    let durationSeconds: number | undefined;
    if (durationColIdx >= 0) {
      const rawDur = (row[durationColIdx] ?? '').trim();
      if (rawDur) {
        if (/^\d+(\.\d+)?$/.test(rawDur)) {
          durationSeconds = Number(rawDur);
        } else {
          const parts = rawDur.split(':').map((p) => Number(p));
          if (parts.length === 2 && parts.every((p) => Number.isFinite(p))) {
            durationSeconds = parts[0] * 60 + parts[1];
          } else if (parts.length === 3 && parts.every((p) => Number.isFinite(p))) {
            durationSeconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
          }
        }
      }
    }

    const isShorts =
      /#shorts?\b/i.test(trimmed) ||
      /\b(shorts?)\b/i.test(trimmed) ||
      (durationSeconds !== undefined && durationSeconds > 0 && durationSeconds <= 60);

    const videoType: 'shorts' | 'long-form' = isShorts ? 'shorts' : 'long-form';

    const len = getCodePointLength(trimmed);
    records.push({
      id: records.length,
      title: trimmed,
      length: len,
      ...(publishedAt ? { publishedAt } : {}),
      ...(views !== undefined ? { views } : {}),
      ...(impressions !== undefined ? { impressions } : {}),
      ...(impressionsCtr !== undefined ? { impressionsCtr } : {}),
      ...(averagePercentageViewed !== undefined ? { averagePercentageViewed } : {}),
      ...(durationSeconds !== undefined ? { durationSeconds } : {}),
      videoType,
    });
    lengths.push(len);
    keptOrigRowIndices.push(i);
  }

  const buildAvailableOutcomeColumns = (
    finalOrigIndices: number[],
  ): Record<string, Array<number | null>> | undefined => {
    const result: Record<string, Array<number | null>> = {};
    let addedCount = 0;

    for (let colIdx = 0; colIdx < parsed.headers.length; colIdx++) {
      if (addedCount >= 8) break;
      if (colIdx === columnIndex || colIdx === dateColIdx) continue;
      const headerName = parsed.headers[colIdx];
      if (!headerName) continue;

      const isMappedOutcome = outcomeColIdx !== null && outcomeColIdx !== undefined && colIdx === outcomeColIdx;
      const lowerHeader = headerName.toLowerCase();
      // Skip obvious ID columns unless explicitly mapped as outcome
      if (!isMappedOutcome && (lowerHeader === 'id' || lowerHeader === 'video_id' || lowerHeader.endsWith('_id'))) {
        continue;
      }

      const values: Array<number | null> = new Array(finalOrigIndices.length);
      let validNumCount = 0;
      let nonEmptyCount = 0;

      for (let k = 0; k < finalOrigIndices.length; k++) {
        const rawVal = (parsed.rows[finalOrigIndices[k]]?.[colIdx] ?? '').replace(/,/g, '').trim();
        if (rawVal.length === 0) {
          values[k] = null;
          continue;
        }
        nonEmptyCount++;
        const num = Number(rawVal);
        if (Number.isFinite(num) && num >= 0) {
          values[k] = num;
          validNumCount++;
        } else {
          values[k] = null;
        }
      }

      const qualifies = isMappedOutcome
        ? validNumCount >= 1
        : validNumCount >= 2 && nonEmptyCount > 0 && validNumCount / nonEmptyCount >= 0.5;

      if (qualifies) {
        result[headerName] = values;
        addedCount++;
      }
    }

    return addedCount > 0 ? result : undefined;
  };

  const deduplicateByTitle = Boolean(options?.deduplicateByTitle);
  const strategy: DeduplicationStrategy = options?.deduplicationStrategy ?? 'first';

  if (deduplicateByTitle) {
    const dedupMap = new Map<string, { rec: TitleRecord; origIdx: number }>();
    for (let idx = 0; idx < records.length; idx++) {
      const rec = records[idx];
      const origIdx = keptOrigRowIndices[idx];
      const existing = dedupMap.get(rec.title);
      if (!existing) {
        dedupMap.set(rec.title, { rec, origIdx });
        continue;
      }
      if (strategy === 'highest-outcome') {
        const curViews = rec.views ?? -1;
        const prevViews = existing.rec.views ?? -1;
        if (curViews > prevViews) {
          dedupMap.set(rec.title, { rec, origIdx });
        }
      } else if (strategy === 'latest-date') {
        const curTs = rec.publishedAt ? Date.parse(rec.publishedAt) : -Infinity;
        const prevTs = existing.rec.publishedAt ? Date.parse(existing.rec.publishedAt) : -Infinity;
        if (curTs > prevTs) {
          dedupMap.set(rec.title, { rec, origIdx });
        }
      }
    }

    const dedupedRecords: TitleRecord[] = [];
    const dedupedLengths: number[] = [];
    const dedupedOrigIndices: number[] = [];
    let dedupDatedCount = 0;
    let dedupOutcomeCount = 0;
    for (const item of dedupMap.values()) {
      const reindexed: TitleRecord = {
        ...item.rec,
        id: dedupedRecords.length,
      };
      if (reindexed.publishedAt) dedupDatedCount++;
      if (reindexed.views !== undefined) dedupOutcomeCount++;
      dedupedRecords.push(reindexed);
      dedupedLengths.push(reindexed.length);
      dedupedOrigIndices.push(item.origIdx);
    }

    const deduplicatedRows = records.length - dedupedRecords.length;
    const availableOutcomeColumns = buildAvailableOutcomeColumns(dedupedOrigIndices);

    return {
      records: dedupedRecords,
      lengths: dedupedLengths,
      availableOutcomeColumns,
      quality: {
        totalRowsDetected: parsed.totalRowsDetected,
        validCount: dedupedRecords.length,
        emptyRows: parsed.emptyRows,
        invalidRows,
        duplicateCount,
        uniqueTitleCount: seen.size,
        truncated: parsed.truncated,
        maxRowLimit: MAX_CSV_ROWS,
        encoding,
        delimiter: parsed.delimiter,
        titleColumn: parsed.headers[columnIndex] ?? `column_${columnIndex + 1}`,
        dateColumn:
          dateColIdx !== null && dateColIdx !== undefined && dateColIdx >= 0
            ? parsed.headers[dateColIdx]
            : undefined,
        datedRowCount: dedupDatedCount > 0 ? dedupDatedCount : undefined,
        outcomeColumn:
          outcomeColIdx !== null && outcomeColIdx !== undefined && outcomeColIdx >= 0
            ? parsed.headers[outcomeColIdx]
            : undefined,
        outcomeRowCount: dedupOutcomeCount > 0 ? dedupOutcomeCount : undefined,
        deduplicatedRows,
        deduplicationStrategy: strategy,
      },
    };
  }

  const availableOutcomeColumns = buildAvailableOutcomeColumns(keptOrigRowIndices);

  return {
    records,
    lengths,
    availableOutcomeColumns,
    quality: {
      totalRowsDetected: parsed.totalRowsDetected,
      validCount: records.length,
      emptyRows: parsed.emptyRows,
      invalidRows,
      duplicateCount,
      uniqueTitleCount: seen.size,
      truncated: parsed.truncated,
      maxRowLimit: MAX_CSV_ROWS,
      encoding,
      delimiter: parsed.delimiter,
      titleColumn: parsed.headers[columnIndex] ?? `column_${columnIndex + 1}`,
      dateColumn:
        dateColIdx !== null && dateColIdx !== undefined && dateColIdx >= 0
          ? parsed.headers[dateColIdx]
          : undefined,
      datedRowCount: datedRowCount > 0 ? datedRowCount : undefined,
      outcomeColumn:
        outcomeColIdx !== null && outcomeColIdx !== undefined && outcomeColIdx >= 0
          ? parsed.headers[outcomeColIdx]
          : undefined,
      outcomeRowCount: outcomeRowCount > 0 ? outcomeRowCount : undefined,
    },
  };
}

/**
 * Decodes an ArrayBuffer using UTF-8 or ISO-8859-1 (latin1).
 */
export function decodeCsvBuffer(
  buffer: ArrayBuffer,
  encoding: 'utf-8' | 'iso-8859-1',
): string {
  const decoder = new TextDecoder(encoding);
  return decoder.decode(buffer);
}
