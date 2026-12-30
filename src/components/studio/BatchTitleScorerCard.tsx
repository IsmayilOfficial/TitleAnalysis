import React, { useState } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import {
  DatasetEntry,
  FullStats,
  KeywordIntelligenceResult,
  TitleScoringWeights,
} from '../../types/analysis';
import {
  BatchScoredTitleRow,
  batchScoreDraftTitles,
  exportBatchScoredCsv,
  extractDraftTitlesFromTextOrCsv,
} from '../../lib/batchScorer';

interface BatchTitleScorerCardProps {
  dataset: DatasetEntry;
  stats: FullStats | null;
  keywordIntel: KeywordIntelligenceResult | null;
  weights: TitleScoringWeights;
  onUseDraft: (title: string) => void;
  onNotify: (title: string, description?: string) => void;
}

export const BatchTitleScorerCard: React.FC<BatchTitleScorerCardProps> = ({
  dataset,
  stats,
  keywordIntel,
  weights,
  onUseDraft,
  onNotify,
}) => {
  const [rawInput, setRawInput] = useState('');
  const [rows, setRows] = useState<BatchScoredTitleRow[]>([]);
  const [sourceLabel, setSourceLabel] = useState('');

  const runScoring = (text: string, label: string) => {
    const titles = extractDraftTitlesFromTextOrCsv(text);
    if (titles.length === 0) {
      onNotify('No titles detected', 'Paste newline-separated titles or upload a CSV with a title column.');
      return;
    }
    const scored = batchScoreDraftTitles(
      titles,
      stats,
      keywordIntel,
      dataset.records,
      weights,
    );
    setRows(scored);
    setSourceLabel(label);
    onNotify(`Batch scored ${scored.length} draft title${scored.length === 1 ? '' : 's'}`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawInput(reader.result);
        runScoring(reader.result, file.name);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <section className="surface-card rounded-xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Batch Score Draft Titles (CSV / List)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Upload a CSV or paste up to 500 draft titles to rank by intelligence score,
              readability, percentile, and overlap against {dataset.name}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Upload CSV
            <input
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              onChange={handleFileUpload}
              className="sr-only"
              aria-label="Upload CSV of draft titles"
            />
          </label>
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => {
              const filename = exportBatchScoredCsv(rows, dataset.name);
              onNotify('Exported ranked CSV', filename);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Ranked CSV
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <textarea
          rows={3}
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value)}
          placeholder={'Paste one draft title per line (or paste CSV content)...\nHow to Build a Clean Dashboard in 15 Minutes\n5 CSS Mistakes Slowing Down Your App'}
          className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {sourceLabel ? `Last scored source: ${sourceLabel} (${rows.length} titles)` : 'Scores use your current Title Studio criterion weights.'}
          </span>
          <div className="flex items-center gap-2">
            {rows.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setRows([]);
                  setRawInput('');
                  setSourceLabel('');
                }}
                className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              disabled={!rawInput.trim()}
              onClick={() => runScoring(rawInput, 'pasted input')}
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-40 cursor-pointer"
            >
              Score Drafts
            </button>
          </div>
        </div>
      </div>

      {rows.length > 0 && (
        <div className="overflow-x-auto max-h-80 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2 px-3 text-right font-medium w-10">#</th>
                <th className="py-2 px-3 text-left font-medium">Draft Title</th>
                <th className="py-2 px-3 text-right font-medium w-16">Score</th>
                <th className="py-2 px-3 text-right font-medium w-16">Read.</th>
                <th className="py-2 px-3 text-right font-medium w-14">Chars</th>
                <th className="py-2 px-3 text-right font-medium w-14">Pct.</th>
                <th className="py-2 px-3 text-right font-medium w-20">Overlap</th>
                <th className="py-2 px-3 text-right font-medium w-16">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {rows.map((r, idx) => (
                <tr key={r.title}>
                  <td className="py-2 px-3 text-right font-mono text-slate-400">{idx + 1}</td>
                  <td className="py-2 px-3 text-slate-900 dark:text-slate-100 max-w-md truncate" title={r.title}>
                    {r.title}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                    {r.intelligenceScore}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {r.readabilityScore}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {r.charCount}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {r.percentileRank !== null ? `${r.percentileRank.toFixed(0)}%` : '—'}
                  </td>
                  <td
                    className={`py-2 px-3 text-right font-mono tabular-nums ${
                      r.maxOverlapPct >= 50
                        ? 'text-amber-600 dark:text-amber-400 font-semibold'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {r.maxOverlapPct.toFixed(0)}%
                  </td>
                  <td className="py-2 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        onUseDraft(r.title);
                        onNotify('Loaded draft into editor');
                      }}
                      className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline cursor-pointer"
                    >
                      Use
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
