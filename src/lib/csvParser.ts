import { DatasetQualityReport, TitleRecord } from '../types/analysis';
import { getCodePointLength } from './titleAnalysis';

export const MAX_CSV_ROWS = 250000;

export interface ParsedCsvResult {
  headers: string[];
  rows: string[][];
  suggestedTitleColumnIndex: number;
  delimiter: string;
  totalRowsDetected: number;
  emptyRows: number;
  truncated: boolean;
}

export interface ExtractedColumnData {
  records: TitleRecord[];
  lengths: number[];
  quality: DatasetQualityReport;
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

  return {
    headers,
    rows: dataRows,
    suggestedTitleColumnIndex,
    delimiter,
    totalRowsDetected,
    emptyRows,
    truncated,
  };
}

/**
 * Extracts title records, duplicate counts, and invalid/missing values for a mapped column.
 */
export function extractTitlesFromParsedCsv(
  parsed: ParsedCsvResult,
  columnIndex: number,
  encoding: 'utf-8' | 'iso-8859-1',
): ExtractedColumnData {
  const records: TitleRecord[] = [];
  const lengths: number[] = [];
  const seen = new Set<string>();
  let invalidRows = 0;
  let duplicateCount = 0;

  for (let i = 0; i < parsed.rows.length; i++) {
    const rawCell = parsed.rows[i][columnIndex];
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

    const len = getCodePointLength(trimmed);
    records.push({
      id: records.length,
      title: trimmed,
      length: len,
    });
    lengths.push(len);
  }

  return {
    records,
    lengths,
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
