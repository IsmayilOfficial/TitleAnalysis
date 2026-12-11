export interface ParsedCsvResult {
  headers: string[];
  rows: string[][];
  suggestedTitleColumnIndex: number;
}

/**
 * Parses RFC-4180 style CSV text in the browser, handling quoted fields,
 * escaped quotes (""), and CRLF/LF line endings.
 */
export function parseCsvText(text: string, maxRows = 100000): ParsedCsvResult {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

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
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (i + 1 < len && text[i + 1] === '\n') {
        i++;
      }
      currentRow.push(currentField);
      if (currentRow.length > 1 || currentRow[0] !== '') {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
      if (rows.length >= maxRows + 1) break;
    } else if (ch === '\n') {
      currentRow.push(currentField);
      if (currentRow.length > 1 || currentRow[0] !== '') {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
      if (rows.length >= maxRows + 1) break;
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.length > 1 || currentRow[0] !== '') {
      rows.push(currentRow);
    }
  }

  if (rows.length === 0) {
    return { headers: [], rows: [], suggestedTitleColumnIndex: 0 };
  }

  const headers = rows[0].map((h, idx) => h.trim() || `column_${idx + 1}`);
  const dataRows = rows.slice(1);

  const preferredNames = ['title', 'video_title', 'name', 'headline', 'subject'];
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
  };
}

/**
 * Decodes an ArrayBuffer using either UTF-8 or ISO-8859-1 (latin1),
 * matching pandas.read_csv(..., encoding='latin1').
 */
export function decodeCsvBuffer(
  buffer: ArrayBuffer,
  encoding: 'utf-8' | 'iso-8859-1',
): string {
  const decoder = new TextDecoder(encoding);
  return decoder.decode(buffer);
}
