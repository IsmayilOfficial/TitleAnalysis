import React, { useMemo } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  HeartPulse,
  ListOrdered,
  XCircle,
} from 'lucide-react';
import { FullStats, TitleRecord } from '../../types/analysis';
import {
  analyzeReadingGradeAndScan,
  analyzeSentimentAndEmotion,
  detectTitleSeriesAndEpisodes,
  evaluatePrePublishReadiness,
} from '../../lib/creatorMetrics';

interface PrePublishReadinessCardProps {
  draftTitle: string;
  stats: FullStats | null;
  records: TitleRecord[];
  maxSimilarityPct: number;
  thumbnailOverlayText?: string;
  onUseDraft?: (title: string) => void;
}

export const PrePublishReadinessCard: React.FC<PrePublishReadinessCardProps> = ({
  draftTitle,
  stats,
  records,
  maxSimilarityPct,
  thumbnailOverlayText,
  onUseDraft,
}) => {
  const sentiment = useMemo(() => analyzeSentimentAndEmotion(draftTitle), [draftTitle]);
  const gradeScan = useMemo(() => analyzeReadingGradeAndScan(draftTitle), [draftTitle]);
  const seriesInfo = useMemo(
    () => detectTitleSeriesAndEpisodes(draftTitle, records),
    [draftTitle, records],
  );
  const readiness = useMemo(
    () =>
      evaluatePrePublishReadiness({
        title: draftTitle,
        stats,
        maxSimilarityPct,
        thumbnailOverlayText,
      }),
    [draftTitle, stats, maxSimilarityPct, thumbnailOverlayText],
  );

  const statusToneClass =
    readiness.statusLabel === 'Ready to Publish'
      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
      : readiness.statusLabel === 'Needs Light Polish'
        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
        : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800';

  const scanToneClass =
    gradeScan.scanTone === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : gradeScan.scanTone === 'amber'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-rose-600 dark:text-rose-400';

  const polarityToneClass =
    sentiment.polarityTone === 'emerald'
      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
      : sentiment.polarityTone === 'indigo'
        ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
        : sentiment.polarityTone === 'amber'
          ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
          : sentiment.polarityTone === 'rose'
            ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';

  return (
    <section className="surface-card rounded-xl p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Pre-Publish Readiness, Grade Level, Sentiment &amp; Series Check
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Instant readability grade, feed glance timer, emotional triggers, episode numbering, and publish readiness.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-semibold font-mono tabular-nums self-start sm:self-auto ${statusToneClass}`}
        >
          {readiness.readinessScore}/100 · {readiness.statusLabel}
        </span>
      </div>

      {/* Top Grid: Readiness Checklist + Grade/Scannability + Sentiment */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Pre-Publish Readiness Checklist */}
        <div className="xl:col-span-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Pre-Publish Checklist
            </span>
            <span className="font-mono text-slate-500 dark:text-slate-400">
              {readiness.passedCount} pass · {readiness.warnCount} warn · {readiness.failCount} fail
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/60 dark:bg-slate-900/40">
            {readiness.checks.map((item) => (
              <div key={item.id} className="p-3 flex items-start gap-2.5 text-xs">
                {item.status === 'pass' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                ) : item.status === 'warn' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    {item.label}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {item.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Reading Grade + Scannability Timer & Sentiment Triggers */}
        <div className="xl:col-span-7 space-y-5">
          {/* Grade & Scannability Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <BookOpen className="w-3.5 h-3.5 text-indigo-500" />
                  Reading Grade Level
                </span>
                <span className="font-mono text-[11px]">Flesch-Kincaid</span>
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                {draftTitle.trim() ? gradeScan.gradeLabel : '—'}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                {draftTitle.trim()
                  ? `${gradeScan.audienceBand} · ${gradeScan.avgSyllablesPerWord.toFixed(1)} syl/word`
                  : 'Waiting for draft title'}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Clock className="w-3.5 h-3.5 text-indigo-500" />
                  Scannability Timer
                </span>
                <span className="font-mono text-[11px]">Feed Glance</span>
              </div>
              <div className={`text-2xl font-bold font-mono tabular-nums ${scanToneClass}`}>
                {draftTitle.trim() ? `${gradeScan.scanSeconds.toFixed(1)}s` : '—'}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                {draftTitle.trim()
                  ? `${gradeScan.scanVerdict} (${gradeScan.wordCount} words)`
                  : 'Target <= 2.3s for rapid skimming'}
              </div>
            </div>
          </div>

          {/* Sentiment & Emotional Triggers */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <HeartPulse className="w-4 h-4 text-rose-500" />
                Sentiment &amp; Emotional Triggers
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${polarityToneClass}`}
                >
                  {sentiment.polarity}
                </span>
                <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  Intensity {sentiment.intensityScore}/100
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">{sentiment.summary}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {sentiment.triggers.map((t) => (
                <div key={t.id} className="text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {t.label}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                      {t.matchedTerms.length > 0
                        ? t.matchedTerms.slice(0, 2).join(', ')
                        : '—'}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400 transition-all"
                      style={{ width: `${t.score}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Title Series & Episode Numbering Detector */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <ListOrdered className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Title Series &amp; Episode Numbering Detector
          </div>
          {draftTitle.trim() && (
            <span
              className={`px-2.5 py-0.5 rounded-md border text-[11px] font-mono font-medium self-start sm:self-auto ${
                seriesInfo.match.isSeriesTitle
                  ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              {seriesInfo.match.isSeriesTitle
                ? `Detected ${seriesInfo.match.markerType}: ${seriesInfo.match.matchedLabel}`
                : 'Standalone Title (No Series Marker)'}
            </span>
          )}
        </div>

        {seriesInfo.datasetSeries.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {seriesInfo.datasetSeries.slice(0, 6).map((cohort) => (
              <div
                key={cohort.seriesKey}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {cohort.displayName}
                  </span>
                  <span className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400 shrink-0">
                    {cohort.episodeCount} ep{cohort.episodeCount === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {cohort.markerType} · Avg {cohort.avgLength.toFixed(0)} chars
                  {cohort.avgOutcome !== null
                    ? ` · Avg ${Math.round(cohort.avgOutcome).toLocaleString()}`
                    : ''}
                </div>
                {cohort.sampleTitles[0] && (
                  <button
                    type="button"
                    onClick={() => onUseDraft?.(cohort.sampleTitles[0])}
                    className="text-left text-[11px] text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 truncate block w-full cursor-pointer"
                  >
                    e.g. {cohort.sampleTitles[0]}
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No recurring episode or part-numbered series (e.g. Ep. 4, Part 2, #12, Day 7, S1E3) detected in the active dataset.
          </p>
        )}
      </div>
    </section>
  );
};
