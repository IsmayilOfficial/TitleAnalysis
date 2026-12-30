import React from 'react';
import { PenTool, Sparkles } from 'lucide-react';
import { HookArchetypesResult } from '../../lib/contentIntelligence';
import { formatOutcomeCompact } from '../../lib/outcomeCorrelation';

interface HookArchetypesCardProps {
  result: HookArchetypesResult;
  onSendTitleToStudio: (title: string) => void;
}

export const HookArchetypesCard: React.FC<HookArchetypesCardProps> = ({
  result,
  onSendTitleToStudio,
}) => {
  if (result.archetypes.every((a) => a.count === 0)) return null;

  return (
    <div className="surface-card rounded-xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Hook Archetype Breakdown
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compares How-To, Listicle, Curiosity, Contrarian, Comparison, Urgency, and Story
              title hooks across {result.totalTitles.toLocaleString()} titles.
            </p>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium">Hook Archetype</th>
              <th className="py-2.5 px-3 text-right font-medium">Titles</th>
              <th className="py-2.5 px-3 text-right font-medium">Share</th>
              <th className="py-2.5 px-3 text-right font-medium">Avg Len</th>
              {result.hasOutcomes && (
                <>
                  <th className="py-2.5 px-3 text-right font-medium">Median {result.outcomeLabel}</th>
                  <th className="py-2.5 px-3 text-right font-medium">Lift vs Rest</th>
                </>
              )}
              <th className="py-2.5 px-3 text-left font-medium">Top Example</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {result.archetypes.map((a) => (
              <tr key={a.id}>
                <td className="py-2.5 px-3">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{a.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {a.description}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {a.count.toLocaleString()}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                  {a.sharePct.toFixed(1)}%
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                  {a.count > 0 ? `${a.meanLength.toFixed(0)} ch` : '—'}
                </td>
                {result.hasOutcomes && (
                  <>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {a.medianOutcome !== null ? formatOutcomeCompact(a.medianOutcome) : '—'}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                        a.liftVsRestPct === null
                          ? 'text-slate-400'
                          : a.liftVsRestPct >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {a.liftVsRestPct !== null
                        ? `${a.liftVsRestPct >= 0 ? '+' : ''}${a.liftVsRestPct.toFixed(1)}%`
                        : '—'}
                    </td>
                  </>
                )}
                <td className="py-2.5 px-3 max-w-[220px]">
                  {a.sampleTitle ? (
                    <button
                      type="button"
                      onClick={() => onSendTitleToStudio(a.sampleTitle!)}
                      className="inline-flex items-center gap-1 text-left text-indigo-600 dark:text-indigo-400 hover:underline truncate max-w-full cursor-pointer"
                      title={a.sampleTitle}
                    >
                      <PenTool className="w-3 h-3 shrink-0" />
                      <span className="truncate">{a.sampleTitle}</span>
                    </button>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
