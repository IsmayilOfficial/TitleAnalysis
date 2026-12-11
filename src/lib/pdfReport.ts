import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  DatasetEntry,
  FullStats,
  HistogramBin,
  KeywordIntelligenceResult,
  ReadabilityAnalysis,
  SingleTitleAnalysis,
  TitleScoreBreakdown,
} from '../types/analysis';

export interface PdfReportInput {
  dataset: DatasetEntry;
  stats: FullStats;
  bins: HistogramBin[];
  keywordIntel: KeywordIntelligenceResult | null;
  scoredVariations: Array<{
    analysis: SingleTitleAnalysis;
    readability: ReadabilityAnalysis;
    score: TitleScoreBreakdown;
  }>;
  comparisonEntries: Array<{ dataset: DatasetEntry; stats: FullStats }>;
}

function sanitizePdfText(input: string): string {
  return input
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u00D7/g, 'x')
    .replace(/\u2022|\u00B7/g, '|')
    // Keep ASCII + Latin-1 range supported by built-in PDF Helvetica font
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

function formatProvenance(provenance: DatasetEntry['provenance']): string {
  switch (provenance) {
    case 'synthetic-baseline':
      return 'Synthetic Notebook Baseline (Calibrated)';
    case 'curated-sample':
      return 'Curated Sample Dataset';
    case 'imported-csv':
      return 'User-Imported CSV Dataset';
    case 'manual-text':
      return 'Manual Batch Text Dataset';
  }
}

function formatDateDisplay(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleString();
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'dataset'
  );
}

function getLastTableY(doc: jsPDF, fallbackY: number): number {
  const withTable = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return withTable.lastAutoTable?.finalY ?? fallbackY;
}

function ensureRoom(doc: jsPDF, y: number, neededHeight: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (y + neededHeight > pageHeight - 20) {
    doc.addPage();
    return 18;
  }
  return y;
}

function drawSectionHeading(doc: jsPDF, title: string, y: number): number {
  const nextY = ensureRoom(doc, y, 22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(30, 41, 59);
  doc.text(sanitizePdfText(title), 14, nextY);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(14, nextY + 2, 196, nextY + 2);
  return nextY + 6;
}

export function buildStatisticalPdfDocument(input: PdfReportInput): jsPDF {
  const { dataset, stats, bins, keywordIntel, scoredVariations, comparisonEntries } =
    input;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const generatedAt = new Date().toLocaleString();

  // Top Header Banner
  doc.setFillColor(79, 70, 229); // Indigo-600
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(224, 231, 255);
  doc.text('TITLEANALYSIS STUDIO  |  STATISTICAL & INTELLIGENCE REPORT', 14, 11);

  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text(sanitizePdfText(dataset.name), 14, 20, { maxWidth: 182 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(224, 231, 255);
  doc.text(
    sanitizePdfText(
      `Provenance: ${formatProvenance(dataset.provenance)}  |  Generated: ${generatedAt}`,
    ),
    14,
    28,
  );

  // KPI Highlight Strip
  let y = 41;
  const kpis = [
    { label: 'TOTAL TITLES (N)', value: stats.count.toLocaleString() },
    { label: 'MEAN / MEDIAN', value: `${stats.mean.toFixed(1)} / ${stats.median.toFixed(1)}` },
    { label: 'STD DEV / IQR', value: `${stats.std.toFixed(1)} / ${stats.iqr.toFixed(1)}` },
    { label: 'MIN / MAX RANGE', value: `${stats.min} - ${stats.max} ch` },
  ];
  const cardW = (pageWidth - 28 - 9) / 4;
  kpis.forEach((kpi, idx) => {
    const x = 14 + idx * (cardW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, cardW, 16, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 3, y + 5.5);

    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(sanitizePdfText(kpi.value), x + 3, y + 12.2);
  });

  y += 23;

  // 1. Active Dataset Metadata & Data Quality Table
  y = drawSectionHeading(doc, '1. Active Dataset Metadata & Provenance', y);
  const q = dataset.quality;
  const metadataRows: Array<[string, string, string, string]> = [
    [
      'Dataset Name',
      sanitizePdfText(dataset.name),
      'Dataset ID',
      sanitizePdfText(dataset.id),
    ],
    [
      'Provenance',
      sanitizePdfText(formatProvenance(dataset.provenance)),
      'Storage Backend',
      sanitizePdfText(dataset.storageBackend ?? (dataset.isBuiltIn ? 'builtin' : 'localstorage')),
    ],
    [
      'Created At',
      sanitizePdfText(formatDateDisplay(dataset.createdAt)),
      'Last Updated',
      sanitizePdfText(formatDateDisplay(dataset.updatedAt)),
    ],
    [
      'Valid Observations',
      `${q.validCount.toLocaleString()} (of ${q.totalRowsDetected.toLocaleString()} detected)`,
      'Unique Titles',
      `${q.uniqueTitleCount.toLocaleString()} (${q.duplicateCount.toLocaleString()} duplicates)`,
    ],
    [
      'Title Column',
      sanitizePdfText(q.titleColumn ?? 'title'),
      'CSV Delimiter / Encoding',
      `${sanitizePdfText(q.delimiter ?? ',')} / ${sanitizePdfText(q.encoding ?? 'utf-8')}`,
    ],
    [
      'Date Column',
      q.dateColumn
        ? sanitizePdfText(`${q.dateColumn} (${(q.datedRowCount ?? 0).toLocaleString()} dated)`)
        : 'Not mapped',
      'Outcome Column',
      q.outcomeColumn
        ? sanitizePdfText(`${q.outcomeColumn} (${(q.outcomeRowCount ?? 0).toLocaleString()} values)`)
        : 'Not mapped',
    ],
    [
      'Empty / Invalid Rows',
      `${q.emptyRows.toLocaleString()} empty / ${q.invalidRows.toLocaleString()} invalid`,
      'Row Cap Truncation',
      q.truncated ? `Truncated at ${q.maxRowLimit.toLocaleString()} rows` : 'Complete (not truncated)',
    ],
  ];

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    head: [['Metadata Field', 'Value', 'Quality Metric', 'Value']],
    body: metadataRows,
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.3,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [51, 65, 85],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 34 },
      1: { cellWidth: 57 },
      2: { fontStyle: 'bold', cellWidth: 36 },
      3: { cellWidth: 55 },
    },
  });

  y = getLastTableY(doc, y + 40) + 4;
  if (dataset.description) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const wrapped = doc.splitTextToSize(
      sanitizePdfText(`Description: ${dataset.description}`),
      182,
    );
    y = ensureRoom(doc, y, wrapped.length * 4 + 4);
    doc.text(wrapped, 14, y);
    y += wrapped.length * 4 + 5;
  } else {
    y += 4;
  }

  // 2. Descriptive Statistics & Outlier Summary Table
  y = drawSectionHeading(doc, '2. Descriptive Statistics & Tukey Outlier Fences', y);
  const modeDisplay =
    stats.modes.length > 0
      ? `${stats.modes.slice(0, 6).join(', ')}${stats.modes.length > 6 ? '...' : ''} (freq: ${stats.modeFrequency.toLocaleString()})`
      : 'None (all values unique)';

  const summaryRows: Array<[string, string, string]> = [
    ['Observation Count (N)', stats.count.toLocaleString(), 'Total non-empty titles analyzed'],
    ['Mean Length', `${stats.mean.toFixed(4)} chars`, 'Arithmetic average code-point length'],
    ['Median Length (P50)', `${stats.median.toFixed(2)} chars`, 'Middle value (50th percentile)'],
    ['Mode(s)', sanitizePdfText(modeDisplay), 'Most frequent integer title length(s)'],
    ['Sample Standard Deviation', `${stats.std.toFixed(4)} chars`, 'Dispersion with Bessel correction (ddof = 1)'],
    ['Sample Variance', stats.variance.toFixed(4), 'Squared sample standard deviation'],
    ['Minimum / Maximum', `${stats.min} / ${stats.max} chars`, `Full span range: ${stats.range} chars`],
    ['First Quartile (Q1 / P25)', `${stats.q1.toFixed(2)} chars`, '25% of titles are at or below this length'],
    ['Third Quartile (Q3 / P75)', `${stats.q3.toFixed(2)} chars`, '75% of titles are at or below this length'],
    ['Interquartile Range (IQR)', `${stats.iqr.toFixed(2)} chars`, 'Middle 50% spread (Q3 - Q1)'],
    [
      'Sample Skewness (G1)',
      stats.skewness !== null ? stats.skewness.toFixed(4) : 'N/A (N < 3 or zero variance)',
      'Adjusted Fisher-Pearson asymmetry measure',
    ],
    [
      'Tukey Outlier Fences (1.5xIQR)',
      `[${stats.outliers.lowerFence.toFixed(2)}, ${stats.outliers.upperFence.toFixed(2)}]`,
      `${stats.outliers.totalOutlierCount.toLocaleString()} outliers (${stats.outliers.outlierPercentage.toFixed(2)}%: ${stats.outliers.lowerOutlierCount} low, ${stats.outliers.upperOutlierCount} high)`,
    ],
  ];

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    head: [['Statistic', 'Computed Value', 'Statistical Interpretation']],
    body: summaryRows,
    theme: 'striped',
    styles: {
      fontSize: 8,
      cellPadding: 2.3,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [79, 70, 229],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 50 },
      1: { cellWidth: 46 },
      2: { cellWidth: 86 },
    },
  });

  y = getLastTableY(doc, y + 60) + 8;

  // 3. Percentile Breakdown Table
  y = drawSectionHeading(doc, '3. Percentile Distribution Table', y);
  const percentileRows = stats.percentiles.map((p) => [
    p.label,
    `${(p.percentile * 100).toFixed(0)}%`,
    `${p.value.toFixed(2)} chars`,
    `${(p.percentile * 100).toFixed(0)}% of titles in the dataset are ${p.value.toFixed(1)} characters or shorter`,
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    head: [['Label', 'Quantile', 'Character Length', 'Meaning']],
    body: percentileRows,
    theme: 'striped',
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [51, 65, 85],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 22 },
      1: { cellWidth: 22 },
      2: { cellWidth: 34 },
      3: { cellWidth: 104 },
    },
  });

  y = getLastTableY(doc, y + 40) + 8;

  // 4. Histogram Distribution Bins Table
  if (bins.length > 0) {
    y = drawSectionHeading(
      doc,
      `4. Histogram Length Distribution (${bins.length} Bins)`,
      y,
    );
    const binRows = bins.map((b) => [
      `Bin ${b.index + 1}`,
      `${b.x0.toFixed(1)} - ${b.x1.toFixed(1)} chars`,
      b.count.toLocaleString(),
      `${b.percentage.toFixed(2)}%`,
      b.density.toFixed(5),
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [['Bin', 'Character Range', 'Title Count', 'Share (%)', 'Density']],
      body: binRows,
      theme: 'striped',
      styles: {
        fontSize: 7.8,
        cellPadding: 2,
        textColor: [30, 41, 59],
      },
      headStyles: {
        fillColor: [51, 65, 85],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
    });

    y = getLastTableY(doc, y + 40) + 8;
  }

  let sectionNum = 5;

  // 5. Keyword Intelligence & Structural Patterns (if real text records exist)
  if (keywordIntel && keywordIntel.unigrams.length > 0) {
    y = drawSectionHeading(
      doc,
      `${sectionNum}. Keyword & Structural Pattern Summary`,
      y,
    );
    sectionNum++;

    const topKwRows = keywordIntel.unigrams.slice(0, 12).map((u) => [
      sanitizePdfText(u.term),
      u.count.toLocaleString(),
      u.documentCount.toLocaleString(),
      `${u.documentPct.toFixed(1)}%`,
      `${u.avgTitleLength.toFixed(1)} ch`,
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [['Keyword', 'Occurrences', 'Titles With Term', 'Title Share', 'Mean Length']],
      body: topKwRows,
      theme: 'striped',
      styles: { fontSize: 7.8, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [79, 70, 229],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
    });

    y = getLastTableY(doc, y + 35) + 6;

    if (keywordIntel.patterns.length > 0) {
      const patternRows = keywordIntel.patterns.map((p) => [
        sanitizePdfText(p.label),
        p.count.toLocaleString(),
        `${p.pct.toFixed(1)}%`,
        p.count > 0 ? `${p.meanLength.toFixed(1)} chars` : '-',
        sanitizePdfText(p.description),
      ]);

      autoTable(doc, {
        startY: y,
        margin: { left: 14, right: 14 },
        head: [['Title Pattern', 'Matches', 'Share', 'Mean Length', 'Definition']],
        body: patternRows,
        theme: 'striped',
        styles: { fontSize: 7.6, cellPadding: 2, textColor: [30, 41, 59] },
        headStyles: {
          fillColor: [51, 65, 85],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
      });

      y = getLastTableY(doc, y + 30) + 8;
    }
  }

  // 6. Scored Title Variations (if any exist)
  if (scoredVariations.length > 0) {
    y = drawSectionHeading(
      doc,
      `${sectionNum}. Title Studio Scored Variations (${scoredVariations.length})`,
      y,
    );
    sectionNum++;

    const varRows = scoredVariations.map(({ analysis, readability, score }) => [
      sanitizePdfText(analysis.title),
      String(analysis.charCount),
      String(analysis.wordCount),
      `${readability.score}/100`,
      `${score.overallScore}/100`,
      analysis.percentileRank !== null ? `${analysis.percentileRank.toFixed(1)}%` : '-',
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [['Title Variation', 'Chars', 'Words', 'Readability', 'Score', 'Percentile']],
      body: varRows,
      theme: 'striped',
      styles: { fontSize: 7.8, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [79, 70, 229],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 94 },
      },
    });

    y = getLastTableY(doc, y + 30) + 8;
  }

  // 7. Multi-Dataset Comparison Summary (when 2+ datasets exist)
  if (comparisonEntries.length >= 2) {
    y = drawSectionHeading(
      doc,
      `${sectionNum}. Saved Datasets Comparison Matrix`,
      y,
    );

    const compRows = comparisonEntries.map(({ dataset: ds, stats: st }) => [
      sanitizePdfText(ds.name),
      sanitizePdfText(ds.provenance),
      st.count.toLocaleString(),
      st.mean.toFixed(2),
      st.median.toFixed(1),
      st.std.toFixed(2),
      st.iqr.toFixed(1),
      `${st.min} - ${st.max}`,
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [['Dataset', 'Provenance', 'N', 'Mean', 'Median', 'Std Dev', 'IQR', 'Min - Max']],
      body: compRows,
      theme: 'striped',
      styles: { fontSize: 7.6, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [51, 65, 85],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
    });

    y = getLastTableY(doc, y + 30) + 8;
  }

  // Methodology & Caveat Box
  y = ensureRoom(doc, y, 26);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, y, pageWidth - 28, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text('Methodology & Analytical Caveat', 17, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  const noteLines = doc.splitTextToSize(
    'Lengths are counted in Unicode code points (Python len(title)). Variance and standard deviation apply Bessel correction (ddof = 1). Percentiles use linear interpolation matching pandas.Series.describe(). Note: Title character length summarizes structural patterns in the observed dataset and does not predict or guarantee clicks, CTR, views, or ranking.',
    pageWidth - 34,
  );
  doc.text(noteLines, 17, y + 10.5);

  // Add consistent page footers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      sanitizePdfText(`TitleAnalysis Studio  |  ${dataset.name}`),
      14,
      pageHeight - 8,
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - 14, pageHeight - 8, {
      align: 'right',
    });
  }

  return doc;
}

export function exportStatisticalPdfReport(input: PdfReportInput): string {
  const doc = buildStatisticalPdfDocument(input);
  const filename = `titleanalysis_report_${slugify(input.dataset.name)}.pdf`;
  doc.save(filename);
  return filename;
}
