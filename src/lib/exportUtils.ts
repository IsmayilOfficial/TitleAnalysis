import {
  AbExperimentEntry,
  AnalystMessage,
  DatasetEntry,
  FullStats,
  HistogramBin,
  KeywordIntelligenceResult,
  ReadabilityAnalysis,
  SavedTitleCollection,
  SingleTitleAnalysis,
  TitleRecord,
  TitleScoreBreakdown,
} from '../types/analysis';
import {
  OmnibusComparisonResult,
  PostHocResult,
} from './advancedStats';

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

export function exportSummaryAndPercentilesCsv(
  dataset: DatasetEntry,
  stats: FullStats,
): string {
  const rows: Array<[string, string, string | number, string]> = [
    ['dataset_metadata', 'dataset_name', dataset.name, 'Active dataset display name'],
    ['dataset_metadata', 'dataset_id', dataset.id, 'Dataset identifier'],
    ['dataset_metadata', 'provenance', dataset.provenance, 'Origin classification'],
    ['dataset_metadata', 'generated_at', new Date().toISOString(), 'UTC export timestamp'],
    [
      'dataset_metadata',
      'title_column',
      dataset.quality.titleColumn ?? 'title',
      'Mapped title column',
    ],
    [
      'dataset_metadata',
      'unique_titles',
      dataset.quality.uniqueTitleCount,
      `${dataset.quality.duplicateCount} duplicates detected`,
    ],
    ['descriptive_statistics', 'count', stats.count, 'Total observations (N)'],
    ['descriptive_statistics', 'mean', stats.mean.toFixed(6), 'Arithmetic mean (chars)'],
    ['descriptive_statistics', 'median', stats.median.toFixed(6), '50th percentile (chars)'],
    [
      'descriptive_statistics',
      'mode',
      stats.modes.length > 0 ? stats.modes.join(' | ') : 'None (no repeats)',
      `Frequency: ${stats.modeFrequency}`,
    ],
    [
      'descriptive_statistics',
      'variance_sample',
      stats.variance.toFixed(6),
      'Sample variance (ddof = 1)',
    ],
    [
      'descriptive_statistics',
      'std_sample',
      stats.std.toFixed(6),
      'Sample standard deviation (ddof = 1)',
    ],
    ['descriptive_statistics', 'min', stats.min, 'Minimum title length (chars)'],
    ['descriptive_statistics', 'q1_25', stats.q1.toFixed(6), 'First quartile (25th percentile)'],
    ['descriptive_statistics', 'q3_75', stats.q3.toFixed(6), 'Third quartile (75th percentile)'],
    ['descriptive_statistics', 'iqr', stats.iqr.toFixed(6), 'Interquartile range (Q3 - Q1)'],
    ['descriptive_statistics', 'range', stats.range, 'Max - Min span (chars)'],
    ['descriptive_statistics', 'max', stats.max, 'Maximum title length (chars)'],
    [
      'descriptive_statistics',
      'skewness',
      stats.skewness !== null ? stats.skewness.toFixed(6) : 'N/A',
      'Adjusted Fisher-Pearson skewness G1',
    ],
    [
      'descriptive_statistics',
      'lower_fence_1_5_iqr',
      stats.outliers.lowerFence.toFixed(6),
      `${stats.outliers.lowerOutlierCount} low outliers`,
    ],
    [
      'descriptive_statistics',
      'upper_fence_1_5_iqr',
      stats.outliers.upperFence.toFixed(6),
      `${stats.outliers.upperOutlierCount} high outliers`,
    ],
    [
      'descriptive_statistics',
      'outlier_count',
      stats.outliers.totalOutlierCount,
      `${stats.outliers.outlierPercentage.toFixed(2)}% of observations`,
    ],
    ...stats.percentiles.map(
      (p): [string, string, string, string] => [
        'percentile_table',
        p.label,
        p.value.toFixed(6),
        `${Math.round(p.percentile * 100)}th percentile (fraction ${p.percentile.toFixed(2)})`,
      ],
    ),
  ];

  const csv = [
    'section,metric,value,detail',
    ...rows.map((row) => row.map((cell) => escapeCsvField(cell)).join(',')),
  ].join('\n');

  const filename = `titleanalysis_stats_percentiles_${slugify(dataset.name)}.csv`;
  triggerFileDownload(csv, filename, 'text/csv;charset=utf-8;');
  return filename;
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

export function exportScoredVariationsCsv(
  dataset: DatasetEntry,
  rows: Array<{
    analysis: SingleTitleAnalysis;
    readability: ReadabilityAnalysis;
    score: TitleScoreBreakdown;
  }>,
): void {
  const lines = [
    'title,characters,words,percentile_rank,readability_score,readability_band,intelligence_score,matched_keywords,position_label,dataset',
    ...rows.map(({ analysis, readability, score }) =>
      [
        escapeCsvField(analysis.title),
        analysis.charCount,
        analysis.wordCount,
        analysis.percentileRank !== null ? analysis.percentileRank.toFixed(2) : '',
        readability.score,
        escapeCsvField(readability.band),
        score.overallScore,
        escapeCsvField(score.matchedKeywords.join(' | ')),
        escapeCsvField(analysis.positionLabel),
        escapeCsvField(dataset.name),
      ].join(','),
    ),
  ];
  triggerFileDownload(
    lines.join('\n'),
    `titleanalysis_scored_titles_${slugify(dataset.name)}.csv`,
    'text/csv;charset=utf-8;',
  );
}

export function exportMultiDatasetComparisonCsv(
  entries: Array<{ dataset: DatasetEntry; stats: FullStats }>,
): void {
  const headers = ['metric', ...entries.map((e) => escapeCsvField(e.dataset.name))];
  const rows: Array<[string, ...(string | number)[]]> = [
    ['provenance', ...entries.map((e) => e.dataset.provenance)],
    ['count', ...entries.map((e) => e.stats.count)],
    ['mean', ...entries.map((e) => e.stats.mean.toFixed(4))],
    ['median', ...entries.map((e) => e.stats.median.toFixed(2))],
    ['std_dev', ...entries.map((e) => e.stats.std.toFixed(4))],
    ['variance', ...entries.map((e) => e.stats.variance.toFixed(4))],
    ['min', ...entries.map((e) => e.stats.min)],
    ['q1_25', ...entries.map((e) => e.stats.q1.toFixed(2))],
    ['q3_75', ...entries.map((e) => e.stats.q3.toFixed(2))],
    ['iqr', ...entries.map((e) => e.stats.iqr.toFixed(2))],
    ['max', ...entries.map((e) => e.stats.max)],
    [
      'skewness',
      ...entries.map((e) =>
        e.stats.skewness !== null ? e.stats.skewness.toFixed(4) : 'N/A',
      ),
    ],
    [
      'outlier_pct',
      ...entries.map((e) => e.stats.outliers.outlierPercentage.toFixed(2)),
    ],
  ];

  const pLabels = entries[0]?.stats.percentiles.map((p) => p.label) ?? [];
  for (const label of pLabels) {
    rows.push([
      `percentile_${label}`,
      ...entries.map((e) => {
        const match = e.stats.percentiles.find((p) => p.label === label);
        return match ? match.value.toFixed(2) : '';
      }),
    ]);
  }

  const csv = [
    headers.join(','),
    ...rows.map((r) => r.map((cell) => escapeCsvField(cell)).join(',')),
  ].join('\n');

  triggerFileDownload(
    csv,
    'titleanalysis_dataset_comparison.csv',
    'text/csv;charset=utf-8;',
  );
}

export function exportKeywordsCsv(
  dataset: DatasetEntry,
  intel: KeywordIntelligenceResult,
): void {
  const lines = [
    'type,term_or_phrase,occurrences,title_count,title_share_pct,avg_title_length,avg_outcome,median_outcome,outcome_count',
    ...intel.unigrams.map((u) =>
      [
        'unigram',
        escapeCsvField(u.term),
        u.count,
        u.documentCount,
        u.documentPct.toFixed(2),
        u.avgTitleLength.toFixed(2),
        u.avgOutcome !== null ? u.avgOutcome.toFixed(2) : '',
        u.medianOutcome !== null ? u.medianOutcome.toFixed(2) : '',
        u.outcomeCount,
      ].join(','),
    ),
    ...intel.bigrams.map((b) =>
      [
        'bigram',
        escapeCsvField(b.phrase),
        b.count,
        '',
        b.pct.toFixed(2),
        '',
        '',
        '',
        '',
      ].join(','),
    ),
    ...intel.trigrams.map((t) =>
      [
        'trigram',
        escapeCsvField(t.phrase),
        t.count,
        '',
        t.pct.toFixed(2),
        '',
        '',
        '',
        '',
      ].join(','),
    ),
  ];

  triggerFileDownload(
    lines.join('\n'),
    `titleanalysis_keywords_${slugify(dataset.name)}.csv`,
    'text/csv;charset=utf-8;',
  );
}

export function exportOutliersCsv(
  dataset: DatasetEntry,
  stats: FullStats,
  records: TitleRecord[],
): void {
  const { lowerFence, upperFence } = stats.outliers;
  const lines = [
    'record_id,title,character_length,side,lower_fence,upper_fence,deviation_from_fence',
    ...records.map((r) => {
      const side = r.length < lowerFence ? 'Low' : 'High';
      const deviation =
        r.length < lowerFence ? lowerFence - r.length : r.length - upperFence;
      return [
        r.id + 1,
        escapeCsvField(r.title),
        r.length,
        side,
        lowerFence.toFixed(2),
        upperFence.toFixed(2),
        deviation.toFixed(2),
      ].join(',');
    }),
  ];
  triggerFileDownload(
    lines.join('\n'),
    `titleanalysis_outliers_${slugify(dataset.name)}.csv`,
    'text/csv;charset=utf-8;',
  );
}

export function exportDatasetRecordsCsv(dataset: DatasetEntry): void {
  const hasDates = dataset.records.some((r) => Boolean(r.publishedAt));
  const hasViews = dataset.records.some((r) => r.views !== undefined);
  const headerCols = ['id', 'title', 'title_length'];
  if (hasDates) headerCols.push('published_at');
  if (hasViews) headerCols.push('outcome_value');

  const lines = [headerCols.join(',')];
  if (dataset.records.length > 0) {
    for (const r of dataset.records) {
      const row: Array<string | number> = [
        r.id + 1,
        escapeCsvField(r.title),
        r.length,
      ];
      if (hasDates) row.push(escapeCsvField(r.publishedAt ?? ''));
      if (hasViews) row.push(r.views !== undefined ? r.views : '');
      lines.push(row.join(','));
    }
  } else {
    dataset.lengths.forEach((len, idx) => {
      lines.push(`${idx + 1},"",${len}`);
    });
  }

  triggerFileDownload(
    lines.join('\n'),
    `titleanalysis_dataset_${slugify(dataset.name)}.csv`,
    'text/csv;charset=utf-8;',
  );
}

export function exportJsonReport(
  dataset: DatasetEntry,
  stats: FullStats,
  bins: HistogramBin[],
  analyses: SingleTitleAnalysis[],
  keywordIntel?: KeywordIntelligenceResult | null,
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
    ...(keywordIntel
      ? {
          keywordSummary: {
            totalTokens: keywordIntel.totalTokens,
            uniqueTokens: keywordIntel.uniqueTokens,
            topKeywords: keywordIntel.unigrams.slice(0, 20),
            topBigrams: keywordIntel.bigrams.slice(0, 15),
            patterns: keywordIntel.patterns,
          },
        }
      : {}),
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

/**
 * Generates a clearly-labeled sample CSV containing 30 synthetic YouTube-style rows
 * with ISO published_at dates and skewed views values so users can immediately test
 * Trend Analysis, Length vs Outcome Scatter/Correlation, and Outcome-weighted scoring.
 */
export function exportSampleYouTubeCsv(): string {
  const sampleRows: Array<[string, string, string, number]> = [
    ['vid-01', 'How to Build a Fast Web App in 10 Minutes', '2025-01-08', 184200],
    ['vid-02', 'React Performance Tips You Actually Need', '2025-01-19', 96400],
    ['vid-03', 'Why Most Dashboards Fail Users', '2025-02-02', 41200],
    ['vid-04', 'TypeScript Patterns That Save Hours Every Week', '2025-02-14', 248900],
    ['vid-05', 'CSS Grid Tutorial', '2025-02-27', 29800],
    ['vid-06', 'Complete Guide to Modern Web Analytics & Visualization (2025 Edition)', '2025-03-11', 74500],
    ['vid-07', '5 SQL Indexing Mistakes Slowing Down Your Database', '2025-03-22', 312000],
    ['vid-08', 'Debugging Memory Leaks in Production Node.js Services', '2025-04-04', 129500],
    ['vid-09', 'Vite vs Webpack Build Speed Benchmark', '2025-04-16', 162400],
    ['vid-10', 'Clean UI Design Rules in 7 Minutes', '2025-04-29', 418000],
    ['vid-11', 'Understanding Statistical Significance Without Heavy Math', '2025-05-10', 221300],
    ['vid-12', 'How to Structure Large React Codebases for Long-Term Maintainability', '2025-05-23', 68400],
    ['vid-13', 'Dark Mode Contrast Mistakes to Avoid', '2025-06-05', 87900],
    ['vid-14', 'Top 10 Keyboard Shortcuts Every Developer Uses Daily', '2025-06-17', 534000],
    ['vid-15', 'API Rate Limiting Explained Simply', '2025-06-30', 143700],
    ['vid-16', 'Building an Interactive SVG Chart From Scratch', '2025-07-12', 194800],
    ['vid-17', 'What Is Skewness? Visual Data Tutorial', '2025-07-24', 56200],
    ['vid-18', 'Zero-Dependency CSV Parsing in the Browser Explained Step by Step', '2025-08-06', 47300],
    ['vid-19', 'Why Your App Feels Slow (And How to Fix It)', '2025-08-18', 289400],
    ['vid-20', 'IndexedDB vs localStorage: When to Use Each', '2025-08-31', 118600],
    ['vid-21', 'Short vs Long Titles: Data Breakdown', '2025-09-12', 367000],
    ['vid-22', 'How Caching Works in Real Production Systems', '2025-09-25', 152900],
    ['vid-23', 'Everything About Percentiles and Quartiles (P10 to P95 Visual Guide)', '2025-10-07', 61200],
    ['vid-24', 'Minimalist Color Systems That Look Professional', '2025-10-19', 204500],
    ['vid-25', 'Quick Git Tricks for Faster Reviews', '2025-11-01', 93100],
    ['vid-26', 'Full-Stack Architecture Walkthrough for Small SaaS Teams in 2025', '2025-11-14', 82400],
    ['vid-27', '7 Data Storytelling Mistakes to Stop Making', '2025-11-26', 274600],
    ['vid-28', 'Live Coding a Responsive Analytics Shell', '2025-12-04', 65800],
    ['vid-29', 'How to Read Box Plots and Outliers Fast', '2025-12-12', 178300],
    ['vid-30', 'An Extremely Long Over-Detailed Video Title Example Demonstrating How Truncation Cuts Off Past Sixty and One Hundred Characters', '2025-12-20', 18400],
  ];

  const lines = [
    'video_id,title,published_at,views',
    ...sampleRows.map(([id, title, date, views]) =>
      [escapeCsvField(id), escapeCsvField(title), date, views].join(','),
    ),
  ];

  const filename = 'sample_youtube_titles_with_dates_views.csv';
  triggerFileDownload(lines.join('\n'), filename, 'text/csv;charset=utf-8;');
  return filename;
}

export function exportPostHocComparisonCsv(
  postHoc: PostHocResult,
  omnibus?: OmnibusComparisonResult | null,
): string {
  const lines: string[] = [];

  if (omnibus?.anova) {
    lines.push(
      `# One-Way ANOVA: F=${omnibus.anova.fStatistic.toFixed(4)}, df=(${omnibus.anova.dfBetween},${omnibus.anova.dfWithin}), p=${omnibus.anova.pValue.toExponential(4)}, eta2=${omnibus.anova.etaSquared.toFixed(4)}, omega2=${omnibus.anova.omegaSquared.toFixed(4)}`,
    );
  }
  if (omnibus?.kruskalWallis) {
    lines.push(
      `# Kruskal-Wallis: H=${omnibus.kruskalWallis.hStatistic.toFixed(4)}, df=${omnibus.kruskalWallis.df}, p=${omnibus.kruskalWallis.pValue.toExponential(4)}, epsilon2=${omnibus.kruskalWallis.epsilonSquared.toFixed(4)}`,
    );
  }

  lines.push(
    'group_a,group_b,mean_a,mean_b,mean_diff_b_minus_a,welch_df,games_howell_q,games_howell_ci95_low,games_howell_ci95_high,games_howell_p,games_howell_sig_05,welch_raw_p,holm_adjusted_p,holm_sig_05',
  );

  for (const p of postHoc.pairs) {
    lines.push(
      [
        escapeCsvField(p.groupA),
        escapeCsvField(p.groupB),
        p.meanA.toFixed(4),
        p.meanB.toFixed(4),
        p.meanDiff.toFixed(4),
        p.welchDf.toFixed(2),
        p.qStatistic.toFixed(4),
        p.gamesHowellCiLow.toFixed(4),
        p.gamesHowellCiHigh.toFixed(4),
        p.gamesHowellP.toExponential(4),
        p.gamesHowellSig05 ? 'yes' : 'no',
        p.welchRawP.toExponential(4),
        p.holmAdjustedP.toExponential(4),
        p.holmSig05 ? 'yes' : 'no',
      ].join(','),
    );
  }

  const filename = 'titleanalysis_posthoc_comparisons.csv';
  triggerFileDownload(lines.join('\n'), filename, 'text/csv;charset=utf-8;');
  return filename;
}

export function exportCollectionsCsv(
  collections: SavedTitleCollection[],
): string {
  const lines = [
    'collection_name,description,title,character_length,word_count,updated_at',
  ];
  for (const col of collections) {
    for (const title of col.titles) {
      const charLen = [...title].length;
      const wordCount = title.trim() ? title.trim().split(/\s+/).length : 0;
      lines.push(
        [
          escapeCsvField(col.name),
          escapeCsvField(col.description),
          escapeCsvField(title),
          charLen,
          wordCount,
          escapeCsvField(col.updatedAt),
        ].join(','),
      );
    }
  }

  const filename = 'titleanalysis_saved_collections.csv';
  triggerFileDownload(lines.join('\n'), filename, 'text/csv;charset=utf-8;');
  return filename;
}

export function exportCollectionsMarkdown(
  collections: SavedTitleCollection[],
): string {
  const sections: string[] = [
    '# Saved Title Collections',
    '',
    `_Exported from TitleAnalysis Studio on ${new Date().toLocaleString()}_`,
    '',
  ];

  for (const col of collections) {
    sections.push(`## ${col.name} (${col.titles.length})`);
    if (col.description) {
      sections.push(`> ${col.description}`);
      sections.push('');
    }
    if (col.titles.length === 0) {
      sections.push('_No titles saved in this collection yet._');
    } else {
      for (const title of col.titles) {
        const charLen = [...title].length;
        sections.push(`- ${title} _(${charLen} chars)_`);
      }
    }
    sections.push('');
  }

  const filename = 'titleanalysis_saved_collections.md';
  triggerFileDownload(
    sections.join('\n'),
    filename,
    'text/markdown;charset=utf-8;',
  );
  return filename;
}

export function exportAnalystChatMarkdown(
  datasetName: string,
  messages: AnalystMessage[],
): string {
  const lines: string[] = [
    `# AI Data Analyst Session — ${datasetName}`,
    '',
    `_Exported from TitleAnalysis Studio on ${new Date().toLocaleString()}_`,
    '',
  ];

  for (const msg of messages) {
    if (msg.role === 'user') {
      lines.push('## Question', '', msg.content, '');
      continue;
    }

    lines.push(
      msg.isOfflineSummary ? '## Offline Statistical Briefing' : '## Data Analyst Response',
      '',
    );

    if (msg.error) {
      lines.push(`> Error: ${msg.error}`, '');
      continue;
    }

    if (msg.payload) {
      lines.push(msg.payload.answer, '');
      if (msg.payload.factualEvidence.length > 0) {
        lines.push('### Observed Dataset Facts', '');
        for (const fact of msg.payload.factualEvidence) {
          lines.push(`- ${fact}`);
        }
        lines.push('');
      }
      if (msg.payload.suggestions.length > 0) {
        lines.push('### Suggestions', '');
        for (const s of msg.payload.suggestions) {
          lines.push(`- ${s}`);
        }
        lines.push('');
      }
      if (msg.payload.caveats.length > 0) {
        lines.push('### Caveats', '');
        for (const c of msg.payload.caveats) {
          lines.push(`- ${c}`);
        }
        lines.push('');
      }
    } else if (msg.content) {
      lines.push(msg.content, '');
    }
  }

  const filename = `titleanalysis_analyst_${slugify(datasetName)}.md`;
  triggerFileDownload(lines.join('\n'), filename, 'text/markdown;charset=utf-8;');
  return filename;
}

export interface ExportableGeneratedVariation {
  title: string;
  angle: string;
  patternLabels: string[];
  charCount: number;
  readabilityScore: number;
  intelligenceScore: number;
  maxOverlapPct: number;
  inIqrRange: boolean;
  rationale: string;
}

export function exportGeneratedVariationsCsv(
  rows: ExportableGeneratedVariation[],
  datasetName: string,
): string {
  const lines = [
    'rank,title,angle,patterns,characters,in_iqr_range,readability_score,intelligence_score,max_overlap_pct,rationale',
    ...rows.map((r, idx) =>
      [
        idx + 1,
        escapeCsvField(r.title),
        escapeCsvField(r.angle),
        escapeCsvField(r.patternLabels.join(' | ')),
        r.charCount,
        r.inIqrRange ? 'yes' : 'no',
        r.readabilityScore,
        r.intelligenceScore,
        r.maxOverlapPct.toFixed(1),
        escapeCsvField(r.rationale),
      ].join(','),
    ),
  ];

  const filename = `titleanalysis_generated_variations_${slugify(datasetName)}.csv`;
  triggerFileDownload(lines.join('\n'), filename, 'text/csv;charset=utf-8;');
  return filename;
}

export function exportGeneratedVariationsMarkdown(
  rows: ExportableGeneratedVariation[],
  datasetName: string,
): string {
  const lines: string[] = [
    `# Generated Title Variations — ${datasetName}`,
    '',
    `_Exported from TitleAnalysis Studio on ${new Date().toLocaleString()}_`,
    '',
    '| # | Title | Angle | Score | Readability | Chars | Overlap |',
    '| --- | --- | --- | ---: | ---: | ---: | ---: |',
    ...rows.map(
      (r, idx) =>
        `| ${idx + 1} | ${r.title.replace(/\|/g, '\\|')} | ${r.angle} | ${r.intelligenceScore}/100 | ${r.readabilityScore} | ${r.charCount} | ${r.maxOverlapPct.toFixed(0)}% |`,
    ),
    '',
    '## Pattern Rationale',
    '',
    ...rows.map((r, idx) => `${idx + 1}. **${r.title}** — ${r.rationale}`),
    '',
  ];

  const filename = `titleanalysis_generated_variations_${slugify(datasetName)}.md`;
  triggerFileDownload(lines.join('\n'), filename, 'text/markdown;charset=utf-8;');
  return filename;
}

export function exportAbExperimentsCsv(experiments: AbExperimentEntry[]): string {
  const lines = [
    'experiment_id,label,start_date,status,winner,variant_a,variant_b,checkpoint_date,checkpoint_label,views_a,views_b,ctr_a_pct,ctr_b_pct,watch_share_a_pct,watch_share_b_pct,notes',
  ];

  for (const exp of experiments) {
    const cps =
      exp.checkpoints && exp.checkpoints.length > 0
        ? exp.checkpoints
        : [
            {
              id: 'summary',
              recordedAt: exp.updatedAt.slice(0, 10) || exp.startDate,
              label: 'Latest',
              viewsA: exp.viewsA,
              viewsB: exp.viewsB,
              ctrA: exp.ctrA,
              ctrB: exp.ctrB,
              watchShareA: exp.watchShareA,
              watchShareB: exp.watchShareB,
              note: exp.notes,
            },
          ];

    for (const cp of cps) {
      lines.push(
        [
          escapeCsvField(exp.id),
          escapeCsvField(exp.label),
          escapeCsvField(exp.startDate),
          escapeCsvField(exp.status),
          escapeCsvField(exp.winner ?? ''),
          escapeCsvField(exp.variantA),
          escapeCsvField(exp.variantB),
          escapeCsvField(cp.recordedAt),
          escapeCsvField(cp.label ?? ''),
          cp.viewsA ?? '',
          cp.viewsB ?? '',
          cp.ctrA ?? '',
          cp.ctrB ?? '',
          cp.watchShareA ?? '',
          cp.watchShareB ?? '',
          escapeCsvField(cp.note ?? exp.notes ?? ''),
        ].join(','),
      );
    }
  }

  const filename = `titleanalysis_ab_experiments_${new Date().toISOString().slice(0, 10)}.csv`;
  triggerFileDownload(lines.join('\n'), filename, 'text/csv;charset=utf-8;');
  return filename;
}

