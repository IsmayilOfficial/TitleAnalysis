import React, { useMemo } from 'react';
import {
  Download,
  FileCode2,
  FileSpreadsheet,
  Printer,
} from 'lucide-react';
import {
  DatasetEntry,
  FullStats,
  TitleVariation,
} from '../types/analysis';
import { analyzeSingleTitle, computeHistogram } from '../lib/titleAnalysis';
import {
  exportHistogramBinsCsv,
  exportJsonReport,
  exportPercentilesCsv,
  exportSummaryStatsCsv,
  exportTitleComparisonsCsv,
} from '../lib/exportUtils';
import { HistogramChart } from '../components/charts/HistogramChart';

interface ReportsPageProps {
  dataset: DatasetEntry;
  stats: FullStats | null;
  binCount: number;
  variations: TitleVariation[];
  onNotify: (title: string, description?: string) => void;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  dataset,
  stats,
  binCount,
  variations,
  onNotify,
}) => {
  const bins = useMemo(
    () => computeHistogram(dataset.lengths, binCount),
    [dataset.lengths, binCount],
  );

  const variationAnalyses = useMemo(
    () => variations.map((v) => analyzeSingleTitle(v.title, stats)),
    [variations, stats],
  );

  const generatedTimestamp = useMemo(() => new Date().toLocaleString(), []);

  if (!stats) {
    return (
      <div className="bg-white dark:bg-[#11172A] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        No active dataset statistics available to generate a report.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Export Actions Bar (Hidden when printing PDF) */}
      <section className="bg-white dark:bg-[#11172A] border border-slate-200 dark:border-slate-800/90 rounded-xl p-6 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Reports &amp; Data Exports
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Download structured CSV datasets, JSON bundles, or print a
              formatted PDF report directly from live statistics.
            </p>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg transition-colors cursor-pointer whitespace-nowrap self-start lg:self-auto"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF Report
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => {
              exportSummaryStatsCsv(dataset, stats);
              onNotify('Exported Summary CSV');
            }}
            className="flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Summary Stats CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              exportPercentilesCsv(dataset, stats);
              onNotify('Exported Percentiles CSV');
            }}
            className="flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Percentiles CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              exportHistogramBinsCsv(dataset, bins);
              onNotify('Exported Distribution CSV');
            }}
            className="flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Distribution Bins CSV</span>
          </button>

          <button
            type="button"
            disabled={variationAnalyses.length === 0}
            onClick={() => {
              exportTitleComparisonsCsv(dataset, variationAnalyses);
              onNotify('Exported Title Comparisons CSV');
            }}
            className="flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Title Comparisons CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              exportJsonReport(dataset, stats, bins, variationAnalyses);
              onNotify('Exported Full JSON Report');
            }}
            className="flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <FileCode2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Full Report JSON</span>
          </button>
        </div>
      </section>

      {/* Printable Report Preview */}
      <article className="bg-white dark:bg-[#11172A] border border-slate-200 dark:border-slate-800/90 rounded-xl p-6 sm:p-8 space-y-6 print-only-full">
        <header className="pb-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              TitleAnalysis Studio · Statistical Report
            </p>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50 mt-1">
              {dataset.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Provenance: {dataset.provenance} · Column:{' '}
              {dataset.quality.titleColumn ?? 'title'}
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Generated: {generatedTimestamp}
          </div>
        </header>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Observations</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.count.toLocaleString()}
            </div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Mean / Median</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.mean.toFixed(1)} / {stats.median.toFixed(1)}
            </div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Std Dev / IQR</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.std.toFixed(1)} / {stats.iqr.toFixed(1)}
            </div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Min / Max</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.min} / {stats.max}
            </div>
          </div>
        </section>

        <HistogramChart
          lengths={dataset.lengths}
          mean={stats.mean}
          median={stats.median}
          binCount={binCount}
          showKde={true}
          showMarkers={true}
          title="Distribution & Density Snapshot"
          compactControls={true}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
              Percentile Breakdown
            </h3>
            <table className="w-full text-xs border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 px-3 text-left font-medium text-slate-500">
                    Percentile
                  </th>
                  <th className="py-2 px-3 text-right font-medium text-slate-500">
                    Character Length
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                {stats.percentiles.map((p) => (
                  <tr key={p.label}>
                    <td className="py-1.5 px-3 text-slate-700 dark:text-slate-300">
                      {p.label}
                    </td>
                    <td className="py-1.5 px-3 text-right text-slate-900 dark:text-slate-100">
                      {p.value.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
              Statistical Definitions &amp; Methodology
            </h3>
            <dl className="space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <div>
                <dt className="font-semibold text-slate-800 dark:text-slate-200">
                  Character Counting
                </dt>
                <dd>
                  Unicode code points (equivalent to Python 3{' '}
                  <code className="font-mono">len(title)</code>).
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-800 dark:text-slate-200">
                  Variance &amp; Standard Deviation
                </dt>
                <dd>
                  Sample variance and sample standard deviation using Bessel
                  correction (<code className="font-mono">ddof = 1</code>).
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-800 dark:text-slate-200">
                  Percentiles &amp; Quartiles
                </dt>
                <dd>
                  Linear interpolation across sorted values matching{' '}
                  <code className="font-mono">pandas.Series.describe()</code>.
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-800 dark:text-slate-200">
                  Outliers &amp; Skewness
                </dt>
                <dd>
                  Tukey 1.5×IQR fences; adjusted Fisher-Pearson sample skewness
                  coefficient G1.
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {variationAnalyses.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
              Title Studio Comparisons
            </h3>
            <table className="w-full text-xs border border-slate-200 dark:border-slate-800">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 px-3 text-left font-medium text-slate-500">
                    Title
                  </th>
                  <th className="py-2 px-3 text-right font-medium text-slate-500">
                    Chars
                  </th>
                  <th className="py-2 px-3 text-right font-medium text-slate-500">
                    Words
                  </th>
                  <th className="py-2 px-3 text-right font-medium text-slate-500">
                    Percentile
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {variationAnalyses.map((a, idx) => (
                  <tr key={idx}>
                    <td className="py-2 px-3 text-slate-800 dark:text-slate-200">
                      {a.title}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {a.charCount}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {a.wordCount}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                      {a.percentileRank !== null
                        ? `${a.percentileRank.toFixed(1)}%`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </div>
  );
};
