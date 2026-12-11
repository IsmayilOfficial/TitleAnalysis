import {
  DatasetEntry,
  FullStats,
  HistogramBin,
  SingleTitleAnalysis,
} from '../types/analysis';

function escapeCsvField(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportSummaryStatsCsv(
  dataset: DatasetEntry,
  stats: FullStats,
): void {
  const rows: Array<[string, string | number]> = [
    ['dataset_name', dataset.name],
    ['provenance', dataset.provenance],
    ['generated_at', new Date().toISOString()],
    ['count', stats.count],
    ['mean', stats.mean.toFixed(6)],
    ['median', stats.median.toFixed(6)],
    [
      'mode',
      stats.modes.length > 0 ? stats.modes.join(' | ') : 'None (no repeats)',
    ],
    ['variance_sample', stats.variance.toFixed(6)],
    ['std_sample', stats.std.toFixed(6)],
    ['min', stats.min],
    ['q1_25', stats.q1.toFixed(6)],
    ['q3_75', stats.q3.toFixed(6)],
    ['iqr', stats.iqr.toFixed(6)],
    ['skewness', stats.skewness !== null ? stats.skewness.toFixed(6) : 'N/A'],
    ['lower_fence_1_5_iqr', stats.outliers.lowerFence.toFixed(6)],
    ['upper_fence_1_5_iqr', stats.outliers.upperFence.toFixed(6)],
    ['outlier_count', stats.outliers.totalOutlierCount],
    ['max', stats.max],
  ];

  const csv = [
    'metric,value',
    ...rows.map(([k, v]) => `${escapeCsvField(k)},${escapeCsvField(v)}`),
  ].join('\n');

  triggerFileDownload(
    csv,
    `titleanalysis_summary_${slugify(dataset.name)}.csv`,
    'text/csv;charset=utf-8;',
  );
}

export function exportPercentilesCsv(
  dataset: DatasetEntry,
  stats: FullStats,
): void {
  const lines = [
    'percentile,fraction,character_length',
    ...stats.percentiles.map(
      (p) => `${p.label},${p.percentile.toFixed(2)},${p.value.toFixed(6)}`,
    ),
  ];
  triggerFileDownload(
    lines.join('\n'),
    `titleanalysis_percentiles_${slugify(dataset.name)}.csv`,
    'text/csv;charset=utf-8;',
  );
}

export function exportHistogramBinsCsv(
  dataset: DatasetEntry,
  bins: HistogramBin[],
): void {
  const lines = [
    'bin_index,range_start,range_end,count,percentage,density',
    ...bins.map(
      (b) =>
        `${b.index},${b.x0.toFixed(2)},${b.x1.toFixed(2)},${b.count},${b.percentage.toFixed(4)},${b.density.toFixed(6)}`,
    ),
  ];
  triggerFileDownload(
    lines.join('\n'),
    `titleanalysis_distribution_${slugify(dataset.name)}.csv`,
    'text/csv;charset=utf-8;',
  );
}

export function exportTitleComparisonsCsv(
  dataset: DatasetEntry,
  analyses: SingleTitleAnalysis[],
): void {
  const lines = [
    'title,characters,chars_no_spaces,words,avg_word_length,longest_word,percentile_rank,delta_from_mean,position_label,dataset',
    ...analyses.map((a) =>
      [
        escapeCsvField(a.title),
        a.charCount,
        a.charCountNoSpaces,
        a.wordCount,
        a.avgWordLength.toFixed(2),
        escapeCsvField(a.longestWord),
        a.percentileRank !== null ? a.percentileRank.toFixed(2) : '',
        a.deltaFromMean !== null ? a.deltaFromMean.toFixed(2) : '',
        escapeCsvField(a.positionLabel),
        escapeCsvField(dataset.name),
      ].join(','),
    ),
  ];
  triggerFileDownload(
    lines.join('\n'),
    `titleanalysis_comparisons_${slugify(dataset.name)}.csv`,
    'text/csv;charset=utf-8;',
  );
}

export function exportJsonReport(
  dataset: DatasetEntry,
  stats: FullStats,
  bins: HistogramBin[],
  analyses: SingleTitleAnalysis[],
): void {
  const payload = {
    generatedAt: new Date().toISOString(),
    application: 'TitleAnalysis Studio',
    dataset: {
      id: dataset.id,
      name: dataset.name,
      provenance: dataset.provenance,
      description: dataset.description,
      quality: dataset.quality,
    },
    statistics: {
      count: stats.count,
      mean: stats.mean,
      median: stats.median,
      modes: stats.modes,
      modeFrequency: stats.modeFrequency,
      variance: stats.variance,
      std: stats.std,
      min: stats.min,
      max: stats.max,
      q1: stats.q1,
      q3: stats.q3,
      iqr: stats.iqr,
      skewness: stats.skewness,
      outliers: stats.outliers,
      percentiles: stats.percentiles,
    },
    histogramBins: bins,
    titleComparisons: analyses,
  };

  triggerFileDownload(
    JSON.stringify(payload, null, 2),
    `titleanalysis_report_${slugify(dataset.name)}.json`,
    'application/json;charset=utf-8;',
  );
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
