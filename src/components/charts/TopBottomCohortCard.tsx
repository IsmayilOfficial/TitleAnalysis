import React from 'react';
import { PenTool } from 'lucide-react';
import { TopVsBottomComparison } from '../../lib/cohortAnalysis';
import { formatOutcomeCompact } from '../../lib/outcomeCorrelation';
import { formatPValue } from '../../lib/twoSampleTests';

interface TopBottomCohortCardProps {
  comparison: TopVsBottomComparison;
  onSendTitleToStudio: (title: string) => void;
}

export const TopBottomCohortCard: React.FC<TopBottomCohortCardProps> = ({
  comparison,
  onSendTitleToStudio,
}) => {
  const { top, bottom, lengthTest, patternDeltas } = comparison;
  const maxAbsDelta = Math.max(
    10,
    ...patternDeltas.map((p) => Math.abs(p.deltaPp)),
  );

  return (
    <div className="surface-card rounded-xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Top 25% vs. Bottom 25% Performers ({comparison.outcomeLabel})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Compares highest quartile (n = {top.count}) against lowest quartile (n = {bottom.count})
            out of {comparison.totalWithOutcome.toLocaleString()} records. Observational only.
          </p>
        </div>
        {lengthTest.welch && (
          <span className="text-xs font-mono px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 self-start sm:self-auto">
            Length diff: {(top.lengthMean - bottom.lengthMean >= 0 ? '+' : '')}
            {(top.lengthMean - bottom.lengthMean).toFixed(1)} ch (p ={' '}
            {formatPValue(lengthTest.welch.pValue)})
          </span>
        )}
      </div>

      {/* Side-by-side cohort KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="p-4 rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-emerald-800 dark:text-emerald-300">
              Top 25% Quartile
            </span>
            <span className="font-mono text-emerald-700 dark:text-emerald-400">
              {formatOutcomeCompact(top.outcomeMin)} – {formatOutcomeCompact(top.outcomeMax)}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 font-mono tabular-nums pt-1">
            <div>
              <div className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                Median {comparison.outcomeLabel}
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {formatOutcomeCompact(top.outcomeMedian)}
              </div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                Mean / Med Length
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {top.lengthMean.toFixed(1)} / {top.lengthMedian.toFixed(0)} ch
              </div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                Avg Words
              </div>
              <div className="text-slate-800 dark:text-slate-200">
                {top.wordCountMean.toFixed(1)} words
              </div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                Uppercase Share
              </div>
              <div className="text-slate-800 dark:text-slate-200">
                {top.uppercaseSharePct.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-rose-800 dark:text-rose-300">
              Bottom 25% Quartile
            </span>
            <span className="font-mono text-rose-700 dark:text-rose-400">
              {formatOutcomeCompact(bottom.outcomeMin)} – {formatOutcomeCompact(bottom.outcomeMax)}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 font-mono tabular-nums pt-1">
            <div>
              <div className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                Median {comparison.outcomeLabel}
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {formatOutcomeCompact(bottom.outcomeMedian)}
              </div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                Mean / Med Length
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {bottom.lengthMean.toFixed(1)} / {bottom.lengthMedian.toFixed(0)} ch
              </div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                Avg Words
              </div>
              <div className="text-slate-800 dark:text-slate-200">
                {bottom.wordCountMean.toFixed(1)} words
              </div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                Uppercase Share
              </div>
              <div className="text-slate-800 dark:text-slate-200">
                {bottom.uppercaseSharePct.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Pattern Prevalence Delta Bars */}
      <div className="space-y-2.5">
        <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Structural Pattern Prevalence Shift (Top 25% − Bottom 25%, percentage points)
        </div>
        <div className="space-y-2">
          {patternDeltas.map((p) => {
            const widthPct = Math.min(100, (Math.abs(p.deltaPp) / maxAbsDelta) * 100);
            const isPos = p.deltaPp >= 0;
            return (
              <div key={p.id} className="grid grid-cols-12 items-center gap-2 text-xs">
                <span className="col-span-4 sm:col-span-3 truncate text-slate-700 dark:text-slate-300">
                  {p.label}
                </span>
                <div className="col-span-5 sm:col-span-6 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 relative flex items-center">
                  <div className="w-1/2 h-full flex justify-end">
                    {!isPos && (
                      <div
                        className="h-full bg-rose-500/80 rounded-l-full"
                        style={{ width: `${widthPct}%` }}
                      />
                    )}
                  </div>
                  <div className="w-px h-3.5 bg-slate-300 dark:bg-slate-600" />
                  <div className="w-1/2 h-full flex justify-start">
                    {isPos && (
                      <div
                        className="h-full bg-emerald-500/80 rounded-r-full"
                        style={{ width: `${widthPct}%` }}
                      />
                    )}
                  </div>
                </div>
                <span
                  className={`col-span-3 text-right font-mono tabular-nums font-medium ${
                    isPos
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {isPos ? '+' : ''}
                  {p.deltaPp.toFixed(1)} pp
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Over-indexed keywords */}
      {(comparison.topOverIndexedKeywords.length > 0 ||
        comparison.bottomOverIndexedKeywords.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <div>
            <div className="font-semibold text-emerald-700 dark:text-emerald-400 mb-2">
              More Common in Top 25%
            </div>
            {comparison.topOverIndexedKeywords.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {comparison.topOverIndexedKeywords.map((k) => (
                  <span
                    key={k.term}
                    className="px-2 py-1 rounded-md font-mono text-[11px] bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                  >
                    {k.term} +{k.deltaPp.toFixed(0)}pp
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-slate-400">No distinct keyword skew detected.</span>
            )}
          </div>
          <div>
            <div className="font-semibold text-rose-700 dark:text-rose-400 mb-2">
              More Common in Bottom 25%
            </div>
            {comparison.bottomOverIndexedKeywords.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {comparison.bottomOverIndexedKeywords.map((k) => (
                  <span
                    key={k.term}
                    className="px-2 py-1 rounded-md font-mono text-[11px] bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                  >
                    {k.term} {k.deltaPp.toFixed(0)}pp
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-slate-400">No distinct keyword skew detected.</span>
            )}
          </div>
        </div>
      )}

      {/* Sample Titles */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-100 dark:border-slate-800/80">
        <div className="space-y-1.5">
          <div className="font-semibold text-slate-700 dark:text-slate-300">Sample Top Titles</div>
          {comparison.sampleTopTitles.slice(0, 3).map((rec) => (
            <div
              key={rec.id}
              className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50/70 dark:bg-slate-900/50"
            >
              <span className="truncate text-slate-800 dark:text-slate-200">{rec.title}</span>
              <button
                type="button"
                onClick={() => onSendTitleToStudio(rec.title)}
                className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
              >
                <PenTool className="w-3 h-3" />
                Use
              </button>
            </div>
          ))}
        </div>
        <div className="space-y-1.5">
          <div className="font-semibold text-slate-700 dark:text-slate-300">
            Sample Bottom Titles
          </div>
          {comparison.sampleBottomTitles.slice(0, 3).map((rec) => (
            <div
              key={rec.id}
              className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50/70 dark:bg-slate-900/50"
            >
              <span className="truncate text-slate-800 dark:text-slate-200">{rec.title}</span>
              <button
                type="button"
                onClick={() => onSendTitleToStudio(rec.title)}
                className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
              >
                <PenTool className="w-3 h-3" />
                Use
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
