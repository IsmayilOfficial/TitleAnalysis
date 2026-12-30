import React from 'react';
import { Layers, PenTool } from 'lucide-react';
import { ContentPillarsResult } from '../../lib/contentIntelligence';
import { formatOutcomeCompact } from '../../lib/outcomeCorrelation';

interface ContentPillarsCardProps {
  result: ContentPillarsResult;
  onFilterKeyword: (term: string) => void;
  onSendTitleToStudio: (title: string) => void;
}

export const ContentPillarsCard: React.FC<ContentPillarsCardProps> = ({
  result,
  onFilterKeyword,
  onSendTitleToStudio,
}) => {
  if (result.pillars.length === 0) return null;

  const maxMetric = result.hasOutcomes
    ? Math.max(1, ...result.pillars.map((p) => p.medianOutcome ?? 0))
    : Math.max(1, ...result.pillars.map((p) => p.count));

  return (
    <div className="surface-card rounded-xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Auto-Clustered Content Pillars
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Grouped {result.clusteredCount.toLocaleString()} of{' '}
              {result.totalTitles.toLocaleString()} titles into {result.pillars.length} keyword-anchored
              pillars{result.hasOutcomes ? ` ranked by median ${result.outcomeLabel}` : ''}.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 text-xs">
        {result.pillars.map((pillar, idx) => {
          const metricVal = result.hasOutcomes
            ? pillar.medianOutcome ?? 0
            : pillar.count;
          const barPct = Math.max(6, (metricVal / maxMetric) * 100);

          return (
            <div
              key={pillar.id}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onFilterKeyword(pillar.anchorTerm)}
                    className="text-left font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                    title="Slice Analytics to this pillar keyword"
                  >
                    <span className="font-mono text-slate-400 mr-1.5">#{idx + 1}</span>
                    {pillar.label}
                  </button>
                  <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800">
                    {pillar.sharePct.toFixed(0)}%
                  </span>
                </div>

                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500"
                    style={{ width: `${barPct}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                  <span>{pillar.count.toLocaleString()} titles · {pillar.meanLength.toFixed(0)} ch avg</span>
                  {result.hasOutcomes && pillar.medianOutcome !== null && (
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      Med {formatOutcomeCompact(pillar.medianOutcome)}
                    </span>
                  )}
                </div>

                {pillar.topKeywords.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {pillar.topKeywords.map((kw) => (
                      <span
                        key={kw}
                        className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {pillar.sampleTitles[0] && (
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span
                    className="truncate text-[11px] text-slate-600 dark:text-slate-300"
                    title={pillar.sampleTitles[0].title}
                  >
                    {pillar.sampleTitles[0].title}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSendTitleToStudio(pillar.sampleTitles[0].title)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
                  >
                    <PenTool className="w-2.5 h-2.5" />
                    Use
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
