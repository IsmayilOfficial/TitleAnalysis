import React, { useMemo, useState } from 'react';
import { Monitor, Smartphone, Trophy, Tv2 } from 'lucide-react';
import {
  ReadabilityAnalysis,
  SingleTitleAnalysis,
  TitleScoreBreakdown,
} from '../../types/analysis';

export interface AnalyzedVariationItem {
  id: string;
  title: string;
  analysis: SingleTitleAnalysis;
  readability: ReadabilityAnalysis;
  score: TitleScoreBreakdown;
}

interface AbPreviewCardProps {
  items: AnalyzedVariationItem[];
  onLoadDraft: (title: string) => void;
}

export const AbPreviewCard: React.FC<AbPreviewCardProps> = ({
  items,
  onLoadDraft,
}) => {
  const [idA, setIdA] = useState<string>(() => items[0]?.id ?? '');
  const [idB, setIdB] = useState<string>(() => items[1]?.id ?? items[0]?.id ?? '');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [previewTheme, setPreviewTheme] = useState<'dark' | 'light'>('dark');

  const resolvedA = useMemo(
    () => items.find((item) => item.id === idA) ?? items[0] ?? null,
    [items, idA],
  );
  const resolvedB = useMemo(
    () =>
      items.find((item) => item.id === idB) ??
      items.find((item) => item.id !== resolvedA?.id) ??
      items[0] ??
      null,
    [items, idB, resolvedA],
  );

  if (items.length < 2 || !resolvedA || !resolvedB) {
    return null;
  }

  const scoreDiff = resolvedA.score.overallScore - resolvedB.score.overallScore;
  const winnerLabel =
    scoreDiff > 0
      ? 'Draft A leads score'
      : scoreDiff < 0
        ? 'Draft B leads score'
        : 'Tied score';

  const frameClass =
    previewTheme === 'dark'
      ? 'bg-[#0f0f0f] text-[#f1f1f1] border-slate-800'
      : 'bg-white text-[#0f0f0f] border-slate-200';
  const metaTextClass =
    previewTheme === 'dark' ? 'text-[#aaaaaa]' : 'text-[#606060]';
  const thumbBgClass =
    previewTheme === 'dark'
      ? 'from-slate-800 via-indigo-950/80 to-slate-900 border-white/10'
      : 'from-slate-200 via-indigo-100 to-slate-100 border-slate-200';

  const softLimit = device === 'mobile' ? 50 : 60;

  return (
    <section className="surface-card rounded-xl p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Side-by-Side A/B Preview
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Compare two variations visually as they would appear in a YouTube feed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 text-[11px]">
            <button
              type="button"
              onClick={() => setDevice('desktop')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                device === 'desktop'
                  ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Monitor className="w-3 h-3" />
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setDevice('mobile')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                device === 'mobile'
                  ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Smartphone className="w-3 h-3" />
              Mobile
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 text-[11px]">
            {(['dark', 'light'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPreviewTheme(mode)}
                className={`px-2.5 py-1 rounded-md font-medium capitalize cursor-pointer ${
                  previewTheme === mode
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Draft Selectors */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="text-xs block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Draft A</span>
          <select
            value={resolvedA.id}
            onChange={(e) => setIdA(e.target.value)}
            className="mt-1 w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 cursor-pointer"
          >
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                [{item.score.overallScore}/100] {item.title}
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Draft B</span>
          <select
            value={resolvedB.id}
            onChange={(e) => setIdB(e.target.value)}
            className="mt-1 w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 cursor-pointer"
          >
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                [{item.score.overallScore}/100] {item.title}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Two YouTube Feed Cards Side by Side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {(
          [
            { key: 'A', item: resolvedA, leads: scoreDiff > 0 },
            { key: 'B', item: resolvedB, leads: scoreDiff < 0 },
          ] as const
        ).map(({ key, item, leads }) => {
          const overflows = item.analysis.charCount > softLimit;
          return (
            <div
              key={key}
              className={`rounded-xl border p-4 space-y-3 transition-shadow ${
                leads
                  ? 'border-indigo-500 ring-1 ring-indigo-500/25 dark:ring-indigo-400/25'
                  : 'border-slate-200 dark:border-slate-800'
              } bg-slate-50/40 dark:bg-slate-900/30`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  Draft {key}
                  {leads && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-[10px] font-medium">
                      <Trophy className="w-3 h-3" />
                      Higher Score
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => onLoadDraft(item.title)}
                  className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Edit in Studio
                </button>
              </div>

              <div className={`rounded-xl border p-3.5 ${frameClass}`}>
                <div className={`${device === 'mobile' ? 'max-w-[290px]' : 'max-w-[330px]'} mx-auto`}>
                  <div
                    className={`aspect-video w-full rounded-lg bg-gradient-to-br border relative flex items-center justify-center ${thumbBgClass}`}
                  >
                    <Tv2 className={`w-6 h-6 opacity-40 ${metaTextClass}`} />
                    <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono">
                      16:9
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-indigo-600 text-white text-[10px] font-semibold flex items-center justify-center shrink-0">
                      YC
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-semibold leading-[19px] line-clamp-2 break-words">
                        {item.title}
                      </div>
                      <p className={`text-[11px] mt-1 ${metaTextClass}`}>
                        Draft preview · {device === 'mobile' ? 'Mobile' : 'Desktop'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center text-[11px] font-mono tabular-nums">
                <div className="rounded-lg bg-white dark:bg-[#0d1324] border border-slate-200/80 dark:border-slate-800 py-1.5">
                  <div className="font-sans text-[10px] text-slate-500">Score</div>
                  <div className="font-bold text-violet-600 dark:text-violet-400">
                    {item.score.overallScore}
                  </div>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#0d1324] border border-slate-200/80 dark:border-slate-800 py-1.5">
                  <div className="font-sans text-[10px] text-slate-500">Read.</div>
                  <div className="font-bold text-emerald-600 dark:text-emerald-400">
                    {item.readability.score}
                  </div>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#0d1324] border border-slate-200/80 dark:border-slate-800 py-1.5">
                  <div className="font-sans text-[10px] text-slate-500">Chars</div>
                  <div
                    className={`font-bold ${
                      overflows
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {item.analysis.charCount}
                  </div>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#0d1324] border border-slate-200/80 dark:border-slate-800 py-1.5">
                  <div className="font-sans text-[10px] text-slate-500">Pct.</div>
                  <div className="font-bold text-indigo-600 dark:text-indigo-400">
                    {item.analysis.percentileRank !== null
                      ? `${item.analysis.percentileRank.toFixed(0)}%`
                      : '—'}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-300">
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          {winnerLabel}
        </span>
        {scoreDiff !== 0
          ? ` by ${Math.abs(scoreDiff)} pts (${resolvedA.score.overallScore} vs ${resolvedB.score.overallScore}). `
          : ' — '}
        Readability delta:{' '}
        <span className="font-mono">
          {resolvedA.readability.score - resolvedB.readability.score >= 0 ? '+' : ''}
          {resolvedA.readability.score - resolvedB.readability.score}
        </span>
        , length delta:{' '}
        <span className="font-mono">
          {resolvedA.analysis.charCount - resolvedB.analysis.charCount >= 0 ? '+' : ''}
          {resolvedA.analysis.charCount - resolvedB.analysis.charCount} chars
        </span>
        . Scores measure rule-based alignment and readability, not guaranteed CTR.
      </p>
    </section>
  );
};
