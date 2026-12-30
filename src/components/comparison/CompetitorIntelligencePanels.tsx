import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  Layers,
  Sparkles,
  Target,
} from 'lucide-react';
import { CompetitorBenchmarkResult, KeywordGapStatus } from '../../lib/competitorIntelligence';
import { formatOutcomeCompact } from '../../lib/outcomeCorrelation';
import { PageId } from '../../types/analysis';

interface CompetitorIntelligencePanelsProps {
  benchmark: CompetitorBenchmarkResult;
  channelDotClasses: Record<string, string>;
  onSendTopicToStudio?: (term: string) => void;
  onNavigate?: (page: PageId) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const GAP_BADGES: Record<KeywordGapStatus, { label: string; cls: string }> = {
  'competitor-gap': {
    label: 'Competitor Gap',
    cls: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  },
  'primary-strength': {
    label: 'Your Strength',
    cls: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
  'shared-core': {
    label: 'Shared Core',
    cls: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
};

export const CompetitorIntelligencePanels: React.FC<CompetitorIntelligencePanelsProps> = ({
  benchmark,
  channelDotClasses,
  onSendTopicToStudio,
  onNavigate,
}) => {
  const [gapFilter, setGapFilter] = useState<'all' | KeywordGapStatus>('all');

  const gapCounts = useMemo(() => {
    const counts = { all: benchmark.topicGapRows.length, 'competitor-gap': 0, 'primary-strength': 0, 'shared-core': 0 };
    for (const row of benchmark.topicGapRows) {
      counts[row.status]++;
    }
    return counts;
  }, [benchmark.topicGapRows]);

  const filteredGaps = useMemo(() => {
    if (gapFilter === 'all') return benchmark.topicGapRows;
    return benchmark.topicGapRows.filter((r) => r.status === gapFilter);
  }, [benchmark.topicGapRows, gapFilter]);

  if (benchmark.channelsWithTitles.length < 2) {
    return (
      <section className="surface-card rounded-xl p-6">
        <div className="flex items-start gap-2.5">
          <Target className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Competitor Strategy &amp; Content Benchmarking
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Select at least 2 datasets that contain full video titles (such as Curated Sample, imported CSVs, or Tracked YouTube RSS feeds above) to unlock Hook Archetype Mix, Content Pillars, the Topic Gap Matrix, and Upload Cadence Overlap.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const channels = benchmark.channelsWithTitles;

  return (
    <div className="space-y-6">
      {/* 1. Hook Archetype Mix Across Channels */}
      <section className="surface-card rounded-xl p-6 overflow-x-auto space-y-4">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Hook Archetype Mix Across Channels
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Share of titles matching each structural hook pattern, with Primary Δ in percentage points vs competitor average.
              </p>
            </div>
          </div>
        </div>

        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="py-2 text-left font-medium">Hook Archetype</th>
              {channels.map((ch, idx) => (
                <th key={ch.id} className="py-2 text-right font-medium pl-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${channelDotClasses[ch.id] ?? 'bg-slate-400'}`} />
                    <span className="max-w-[140px] truncate">
                      {idx === 0 ? `Primary: ${ch.name}` : ch.name}
                    </span>
                  </span>
                </th>
              ))}
              <th className="py-2 text-right font-medium pl-3">Primary Δ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
            {benchmark.hookMixRows.map((row) => (
              <tr key={row.archetypeId} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                <td className="py-2.5 font-sans font-medium text-slate-900 dark:text-slate-100">
                  {row.label}
                </td>
                {channels.map((ch) => (
                  <td key={ch.id} className="py-2.5 text-right pl-3 text-slate-700 dark:text-slate-300">
                    {(row.sharesByDatasetId[ch.id] ?? 0).toFixed(1)}%
                    <span className="text-[10px] text-slate-400 ml-1">
                      ({row.countsByDatasetId[ch.id] ?? 0})
                    </span>
                  </td>
                ))}
                <td
                  className={`py-2.5 text-right pl-3 font-semibold ${
                    Math.abs(row.deltaPp) < 1
                      ? 'text-slate-400'
                      : row.deltaPp > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {row.deltaPp >= 0 ? '+' : ''}
                  {row.deltaPp.toFixed(1)} pp
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* 2. Content Pillars Across Channels */}
      <section className="surface-card rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
          <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Content Pillars Across Channels
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Top 5 recurring topic clusters per channel (minimum 6 titles required per channel).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {benchmark.pillarSummaries.map((ch, idx) => (
            <div
              key={ch.datasetId}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${channelDotClasses[ch.datasetId] ?? 'bg-slate-400'}`}
                  />
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {idx === 0 ? `Primary · ${ch.datasetName}` : ch.datasetName}
                  </h3>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                  {ch.totalTitles.toLocaleString()} titles
                </span>
              </div>

              {ch.pillars.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Need at least 6 titles to cluster recurring pillars.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {ch.pillars.map((pillar) => (
                    <div key={pillar.id} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {pillar.label}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                          {pillar.sharePct.toFixed(1)}% · {pillar.count} titles ·{' '}
                          {pillar.meanLength.toFixed(0)} ch
                          {pillar.medianOutcome !== null
                            ? ` · ${formatOutcomeCompact(pillar.medianOutcome)} med`
                            : ''}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-indigo-500 dark:bg-indigo-400"
                          style={{ width: `${Math.max(4, Math.min(100, pillar.sharePct))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 3. Side-by-Side Topic & Keyword Gap Matrix */}
      <section className="surface-card rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Side-by-Side Topic &amp; Keyword Gap Matrix
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Identifies topics competitors cover heavily where your primary channel has low or zero presence.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${gapCounts.all})` },
                { id: 'competitor-gap', label: `Gaps (${gapCounts['competitor-gap']})` },
                { id: 'primary-strength', label: `Strengths (${gapCounts['primary-strength']})` },
                { id: 'shared-core', label: `Shared (${gapCounts['shared-core']})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGapFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  gapFilter === tab.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 text-left font-medium">Keyword</th>
                <th className="py-2 text-left font-medium">Position</th>
                {channels.map((ch, idx) => (
                  <th key={ch.id} className="py-2 text-right font-medium pl-3">
                    <span className="max-w-[120px] inline-block truncate">
                      {idx === 0 ? `Primary` : ch.name}
                    </span>
                  </th>
                ))}
                <th className="py-2 text-right font-medium pl-3">Gap (pp)</th>
                {onSendTopicToStudio && <th className="py-2 text-right font-medium pl-3">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredGaps.length === 0 ? (
                <tr>
                  <td
                    colSpan={channels.length + (onSendTopicToStudio ? 4 : 3)}
                    className="py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    No keywords match this filter across the compared channels.
                  </td>
                </tr>
              ) : (
                filteredGaps.map((row) => {
                  const badge = GAP_BADGES[row.status];
                  return (
                    <tr
                      key={row.term}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40"
                    >
                      <td className="py-2.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {row.term}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`inline-block px-2 py-0.5 text-[10px] font-medium rounded border whitespace-nowrap ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      {channels.map((ch) => (
                        <td
                          key={ch.id}
                          className="py-2.5 text-right pl-3 font-mono tabular-nums text-slate-700 dark:text-slate-300"
                        >
                          {(row.pctByDatasetId[ch.id] ?? 0).toFixed(1)}%
                        </td>
                      ))}
                      <td
                        className={`py-2.5 text-right pl-3 font-mono tabular-nums font-semibold ${
                          row.gapPp >= 3.5
                            ? 'text-amber-600 dark:text-amber-400'
                            : row.gapPp <= -3.5
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {row.gapPp >= 0 ? '+' : ''}
                        {row.gapPp.toFixed(1)}
                      </td>
                      {onSendTopicToStudio && (
                        <td className="py-2.5 text-right pl-3">
                          <button
                            type="button"
                            onClick={() => {
                              onSendTopicToStudio(row.term);
                              onNavigate?.('title-studio');
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap"
                          >
                            <span>Draft</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Upload Cadence & Schedule Overlap */}
      <section className="surface-card rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
          <CalendarClock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Upload Cadence &amp; Schedule Overlap
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compares publishing frequency, median days between uploads, peak release window, and weekday schedule overlap vs Primary.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 text-left font-medium">Channel</th>
                <th className="py-2 text-right font-medium">Dated Videos</th>
                <th className="py-2 text-right font-medium">Uploads / Wk</th>
                <th className="py-2 text-right font-medium">Median Gap</th>
                <th className="py-2 text-left font-medium pl-4">Peak Release Window</th>
                <th className="py-2 text-right font-medium">Day Overlap vs Primary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
              {benchmark.cadenceSummaries.map((c, idx) => (
                <tr key={c.datasetId}>
                  <td className="py-2.5 font-sans font-medium text-slate-900 dark:text-slate-100">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${channelDotClasses[c.datasetId] ?? 'bg-slate-400'}`}
                      />
                      {idx === 0 ? `Primary: ${c.datasetName}` : c.datasetName}
                    </span>
                  </td>
                  <td className="py-2.5 text-right text-slate-700 dark:text-slate-300">
                    {c.datedCount.toLocaleString()}
                  </td>
                  <td className="py-2.5 text-right font-semibold text-indigo-600 dark:text-indigo-400">
                    {c.uploadsPerWeek !== null ? `${c.uploadsPerWeek.toFixed(1)}/wk` : '—'}
                  </td>
                  <td className="py-2.5 text-right text-slate-700 dark:text-slate-300">
                    {c.medianGapDays !== null ? `${c.medianGapDays}d` : '—'}
                  </td>
                  <td className="py-2.5 pl-4 font-sans text-slate-600 dark:text-slate-300">
                    {c.peakWeekday
                      ? `${c.peakWeekday}${c.peakUtcWindow ? ` · ${c.peakUtcWindow}` : ''}`
                      : 'No publish dates'}
                  </td>
                  <td className="py-2.5 text-right font-semibold text-slate-800 dark:text-slate-200">
                    {idx === 0
                      ? 'Baseline'
                      : c.weekdayOverlapWithPrimaryPct !== null
                        ? `${c.weekdayOverlapWithPrimaryPct.toFixed(1)}%`
                        : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 7-Day Weekday Distribution Strip */}
        {benchmark.cadenceSummaries.some((c) => c.datedCount > 0) && (
          <div className="pt-2 space-y-2.5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Weekday Publishing Share (Sun–Sat)
            </p>
            <div className="space-y-2">
              {benchmark.cadenceSummaries
                .filter((c) => c.datedCount > 0)
                .map((c) => (
                  <div
                    key={c.datasetId}
                    className="grid grid-cols-12 items-center gap-2 text-[11px]"
                  >
                    <span className="col-span-4 sm:col-span-3 truncate font-medium text-slate-700 dark:text-slate-300">
                      {c.datasetName}
                    </span>
                    <div className="col-span-8 sm:col-span-9 grid grid-cols-7 gap-1.5 font-mono tabular-nums">
                      {WEEKDAYS.map((day, dIdx) => {
                        const pct = c.weekdayPcts[dIdx] ?? 0;
                        return (
                          <div
                            key={day}
                            className="rounded-md border border-slate-200/80 dark:border-slate-800 px-1.5 py-1 text-center"
                            style={{
                              backgroundColor:
                                pct > 0
                                  ? `rgba(79, 70, 229, ${Math.min(0.45, 0.06 + pct / 90)})`
                                  : undefined,
                            }}
                          >
                            <div className="text-[9px] text-slate-500 dark:text-slate-400">
                              {day}
                            </div>
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {pct.toFixed(0)}%
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
