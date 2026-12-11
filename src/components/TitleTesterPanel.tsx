import React from 'react';
import { DescribeStats, computePercentileRank } from '../lib/titleAnalysis';

interface TitleTesterPanelProps {
  draftTitle: string;
  onDraftTitleChange: (title: string) => void;
  lengths: number[];
  stats: DescribeStats | null;
}

export const TitleTesterPanel: React.FC<TitleTesterPanelProps> = ({
  draftTitle,
  onDraftTitleChange,
  lengths,
  stats,
}) => {
  const charCount = draftTitle.length;
  const wordCount = draftTitle.trim()
    ? draftTitle.trim().split(/\s+/).length
    : 0;
  const percentileRank =
    charCount > 0 && lengths.length > 0
      ? computePercentileRank(lengths, charCount)
      : null;

  const deltaFromMean = stats ? charCount - stats.mean : null;

  let zoneLabel = 'Enter a title to evaluate its length against the dataset';
  if (charCount > 0 && stats) {
    const p30 =
      stats.percentiles.find((p) => Math.abs(p.percentile - 0.3) < 0.05)
        ?.value ?? stats.mean * 0.75;
    const p80 =
      stats.percentiles.find((p) => Math.abs(p.percentile - 0.8) < 0.05)
        ?.value ?? stats.mean * 1.35;

    if (charCount < p30) {
      zoneLabel = 'Shorter than 70% of titles in this dataset';
    } else if (charCount <= p80) {
      zoneLabel = 'Inside the core middle range (30th–80th percentile)';
    } else {
      zoneLabel = 'Longer than 80% of titles in this dataset';
    }
  }

  return (
    <section
      id="tester"
      className="bg-white border border-slate-200 rounded-lg p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Interactive Title Length Tester
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Type a candidate YouTube title to plot its character length on the
            histogram and inspect its percentile rank.
          </p>
        </div>
        {draftTitle.length > 0 && (
          <button
            type="button"
            onClick={() => onDraftTitleChange('')}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2 self-start sm:self-auto cursor-pointer whitespace-nowrap"
          >
            Clear draft
          </button>
        )}
      </div>

      <div className="mt-4">
        <label htmlFor="draft-title-input" className="sr-only">
          Candidate YouTube title
        </label>
        <input
          id="draft-title-input"
          type="text"
          value={draftTitle}
          onChange={(e) => onDraftTitleChange(e.target.value)}
          placeholder="e.g. How I Analyzed 40,739 YouTube Video Titles in 10 Lines of Python"
          className="w-full px-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#191970]/25 focus:border-[#191970]"
        />
      </div>

      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
        <div>
          <div className="text-xs text-slate-500">Characters</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
            {charCount}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Words</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
            {wordCount}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Percentile Rank</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
            {percentileRank !== null ? `${percentileRank.toFixed(1)}%` : '—'}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Delta vs Mean</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
            {charCount > 0 && deltaFromMean !== null
              ? `${deltaFromMean >= 0 ? '+' : ''}${deltaFromMean.toFixed(1)}`
              : '—'}
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-500 mt-3">{zoneLabel}</p>
    </section>
  );
};
