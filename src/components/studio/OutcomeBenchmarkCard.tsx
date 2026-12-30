import React, { useMemo } from 'react';
import { BarChart3, TrendingUp } from 'lucide-react';
import { DatasetEntry } from '../../types/analysis';
import { computeQuantileFromSorted, getCodePointLength } from '../../lib/titleAnalysis';
import { tokenizeTitle, DEFAULT_STOP_WORDS } from '../../lib/keywordIntelligence';
import { formatOutcomeCompact } from '../../lib/outcomeCorrelation';

interface OutcomeBenchmarkCardProps {
  title: string;
  dataset: DatasetEntry;
}

const STOP_SET = new Set(DEFAULT_STOP_WORDS);

function structuralFlags(text: string): string[] {
  const flags: string[] = [];
  if (/\d/.test(text)) flags.push('numbers');
  if (text.includes('?')) flags.push('question');
  if (/[[()\u3010\u3011]/.test(text)) flags.push('brackets');
  if (/[:|\u2014]|\s-\s/.test(text)) flags.push('divider');
  if (text.includes('!')) flags.push('exclamation');
  if (/\b[\p{Lu}]{3,}\b/u.test(text)) flags.push('allcaps');
  return flags;
}

export const OutcomeBenchmarkCard: React.FC<OutcomeBenchmarkCardProps> = ({
  title,
  dataset,
}) => {
  const outcomeLabel = dataset.quality.outcomeColumn || 'views';

  const benchmark = useMemo(() => {
    const clean = title.trim();
    const withOutcomes = dataset.records.filter(
      (r) => r.views !== undefined && Number.isFinite(r.views) && r.views >= 0,
    );
    if (withOutcomes.length === 0 || !clean) {
      return { hasOutcomes: withOutcomes.length > 0, matches: [], overallMedian: 0 };
    }

    const overallSorted = withOutcomes.map((r) => r.views as number).sort((a, b) => a - b);
    const overallMedian = computeQuantileFromSorted(overallSorted, 0.5);

    const draftLen = getCodePointLength(clean);
    const draftTokens = new Set(
      tokenizeTitle(clean).filter((t) => t.length >= 3 && !STOP_SET.has(t)),
    );
    const draftFlags = new Set(structuralFlags(clean));

    const scored = withOutcomes.map((rec) => {
      const lenDiff = Math.abs(rec.length - draftLen);
      const lenScore = lenDiff <= 10 ? 1 - lenDiff / 20 : 0;

      const recTokens = tokenizeTitle(rec.title).filter((t) => t.length >= 3 && !STOP_SET.has(t));
      let sharedKeywords = 0;
      const seen = new Set<string>();
      for (const tok of recTokens) {
        if (draftTokens.has(tok) && !seen.has(tok)) {
          seen.add(tok);
          sharedKeywords++;
        }
      }
      const kwScore = draftTokens.size > 0 ? Math.min(1, sharedKeywords / Math.min(3, draftTokens.size)) : 0;

      const recFlags = structuralFlags(rec.title);
      const sharedPatterns = recFlags.filter((f) => draftFlags.has(f)).length;
      const patScore =
        draftFlags.size > 0 ? sharedPatterns / draftFlags.size : recFlags.length === 0 ? 0.4 : 0;

      const similarity = lenScore * 0.4 + kwScore * 0.4 + patScore * 0.2;
      return {
        rec,
        similarity,
        sharedKeywords,
        sharedPatterns,
        lenDiff,
      };
    });

    const matches = scored
      .filter((s) => s.similarity >= 0.25 || s.lenDiff <= 8)
      .sort((a, b) => b.similarity - a.similarity || a.lenDiff - b.lenDiff)
      .slice(0, Math.min(15, withOutcomes.length));

    if (matches.length === 0) {
      return { hasOutcomes: true, matches: [], overallMedian, peerMedian: null };
    }

    const peerValues = matches.map((m) => m.rec.views as number).sort((a, b) => a - b);
    const peerMedian = computeQuantileFromSorted(peerValues, 0.5);
    const peerQ1 = computeQuantileFromSorted(peerValues, 0.25);
    const peerQ3 = computeQuantileFromSorted(peerValues, 0.75);
    const peerMean = peerValues.reduce((a, b) => a + b, 0) / peerValues.length;
    const deltaPct =
      overallMedian > 0 ? ((peerMedian - overallMedian) / overallMedian) * 100 : null;

    return {
      hasOutcomes: true,
      matches,
      overallMedian,
      peerMedian,
      peerQ1,
      peerQ3,
      peerMean,
      deltaPct,
    };
  }, [title, dataset.records]);

  if (!benchmark.hasOutcomes) {
    return (
      <section className="surface-card rounded-xl p-5 flex items-start gap-3">
        <BarChart3 className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
        <div className="text-xs">
          <h3 className="font-semibold text-slate-800 dark:text-slate-200">
            Similar-Title Outcome Benchmarks
          </h3>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            Import a CSV dataset with a mapped numeric outcome column (such as{' '}
            <code className="font-mono">views</code> or <code className="font-mono">likes</code>) to
            benchmark your draft against comparable historical titles.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="surface-card rounded-xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Outcome Benchmark for Similar Titles ({outcomeLabel})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compares your draft against the closest titles in{' '}
              <span className="font-medium">{dataset.name}</span> by length, keywords, and structure
              (observational only, not a prediction).
            </p>
          </div>
        </div>
      </div>

      {benchmark.matches.length === 0 || benchmark.peerMedian == null ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
          Type a draft title to find similar historical records and compare their {outcomeLabel}.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Similar Peer Median</div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 mt-0.5">
                {formatOutcomeCompact(benchmark.peerMedian)}
              </div>
              {benchmark.deltaPct != null && (
                <div
                  className={`text-[11px] font-mono mt-0.5 ${
                    benchmark.deltaPct >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {benchmark.deltaPct >= 0 ? '+' : ''}
                  {benchmark.deltaPct.toFixed(1)}% vs dataset median
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Peer IQR (Q1–Q3)</div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 mt-0.5">
                {formatOutcomeCompact(benchmark.peerQ1!)}–{formatOutcomeCompact(benchmark.peerQ3!)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Middle 50% range</div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Peer Mean</div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 mt-0.5">
                {formatOutcomeCompact(benchmark.peerMean!)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Dataset med: {formatOutcomeCompact(benchmark.overallMedian)}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Matched Peers</div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 mt-0.5">
                {benchmark.matches.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Closest historical rows</div>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 px-3 text-left font-medium">Comparable Dataset Title</th>
                  <th className="py-2 px-3 text-right font-medium w-20">Length</th>
                  <th className="py-2 px-3 text-right font-medium w-24">Match</th>
                  <th className="py-2 px-3 text-right font-medium w-24 capitalize">
                    {outcomeLabel}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {benchmark.matches.slice(0, 5).map((m) => (
                  <tr key={m.rec.id}>
                    <td className="py-2 px-3 text-slate-800 dark:text-slate-200 truncate max-w-md">
                      {m.rec.title}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">
                      {m.rec.length} ch
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                      {Math.round(m.similarity * 100)}%
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatOutcomeCompact(m.rec.views as number)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};
