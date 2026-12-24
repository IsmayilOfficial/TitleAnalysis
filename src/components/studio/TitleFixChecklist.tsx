import React, { useMemo } from 'react';
import { CheckCircle2, Wrench, AlertCircle } from 'lucide-react';
import { FullStats } from '../../types/analysis';
import { getCodePointLength } from '../../lib/titleAnalysis';

interface TitleFixChecklistProps {
  title: string;
  stats: FullStats | null;
  uppercaseRatio: number;
  readabilityScore: number;
  onApplyFix: (nextTitle: string, label: string) => void;
}

interface FixItem {
  id: string;
  status: 'pass' | 'warn' | 'fail';
  label: string;
  detail: string;
  actionLabel?: string;
  apply?: () => string;
}

function toSmartTitleCase(raw: string): string {
  const smallWords = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'so', 'the', 'to', 'up', 'vs', 'with']);
  return raw
    .trim()
    .split(/\s+/)
    .map((word, idx, arr) => {
      if (/\d/.test(word)) return word;
      const lower = word.toLowerCase();
      if (idx !== 0 && idx !== arr.length - 1 && smallWords.has(lower)) {
        return lower;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function trimToWordBoundary(raw: string, maxCodePoints: number): string {
  const chars = Array.from(raw.trim());
  if (chars.length <= maxCodePoints) return raw.trim();
  const sliced = chars.slice(0, maxCodePoints).join('');
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace > maxCodePoints * 0.6 ? sliced.slice(0, lastSpace) : sliced;
  return trimmed.replace(/[\s,.;:\-|]+$/, '');
}

export const TitleFixChecklist: React.FC<TitleFixChecklistProps> = ({
  title,
  stats,
  uppercaseRatio,
  readabilityScore,
  onApplyFix,
}) => {
  const items = useMemo<FixItem[]>(() => {
    const trimmed = title.trim();
    if (!trimmed) return [];
    const charCount = getCodePointLength(trimmed);
    const list: FixItem[] = [];

    // 1. Whitespace normalization
    const hasMessySpaces = title !== trimmed || /\s{2,}/.test(title);
    list.push({
      id: 'whitespace',
      status: hasMessySpaces ? 'warn' : 'pass',
      label: hasMessySpaces ? 'Extra leading, trailing, or double spaces' : 'Clean spacing',
      detail: hasMessySpaces
        ? 'Redundant spaces inflate character count and push words past truncation marks.'
        : 'No extra whitespace detected.',
      actionLabel: hasMessySpaces ? 'Clean Spaces' : undefined,
      apply: hasMessySpaces ? () => title.trim().replace(/\s+/g, ' ') : undefined,
    });

    // 2. Repeated / cluttered punctuation
    const hasRepeatedPunct = /[!?.,]{2,}/.test(trimmed);
    list.push({
      id: 'punctuation',
      status: hasRepeatedPunct ? 'warn' : 'pass',
      label: hasRepeatedPunct ? 'Repeated punctuation detected' : 'Balanced punctuation',
      detail: hasRepeatedPunct
        ? 'Repeated marks like "!!" or "??" can look cluttered in compact feeds.'
        : 'No repeated punctuation clusters found.',
      actionLabel: hasRepeatedPunct ? 'Simplify Marks' : undefined,
      apply: hasRepeatedPunct
        ? () =>
            trimmed
              .replace(/!{2,}/g, '!')
              .replace(/\?{2,}/g, '?')
              .replace(/\.{4,}/g, '...')
              .replace(/,{2,}/g, ',')
        : undefined,
    });

    // 3. Excess ALL CAPS
    const tooMuchCaps = uppercaseRatio > 0.45 && charCount >= 12;
    list.push({
      id: 'casing',
      status: tooMuchCaps ? 'warn' : 'pass',
      label: tooMuchCaps
        ? `High uppercase ratio (${Math.round(uppercaseRatio * 100)}%)`
        : 'Readable letter casing',
      detail: tooMuchCaps
        ? 'All-caps letters are wider in Roboto/Arial, so titles clip sooner on mobile.'
        : `Uppercase share is ${Math.round(uppercaseRatio * 100)}% (below 45% guide).`,
      actionLabel: tooMuchCaps ? 'Convert to Title Case' : undefined,
      apply: tooMuchCaps ? () => toSmartTitleCase(trimmed) : undefined,
    });

    // 4. YouTube 100-char hard upload cap
    const overMax = charCount > 100;
    list.push({
      id: 'max-limit',
      status: overMax ? 'fail' : 'pass',
      label: overMax
        ? `Exceeds 100-character YouTube limit (${charCount})`
        : `Within 100-character limit (${charCount}/100)`,
      detail: overMax
        ? 'YouTube rejects titles longer than 100 characters during upload.'
        : `${100 - charCount} characters of headroom before the upload cap.`,
      actionLabel: overMax ? 'Trim to 100 Chars' : undefined,
      apply: overMax ? () => trimToWordBoundary(trimmed, 100) : undefined,
    });

    // 5. Dataset IQR alignment (advisory only)
    if (stats) {
      const inIqr = charCount >= stats.q1 && charCount <= stats.q3;
      list.push({
        id: 'iqr',
        status: inIqr ? 'pass' : 'warn',
        label: inIqr
          ? 'Inside dataset IQR band'
          : charCount < stats.q1
            ? `Shorter than dataset Q1 (${Math.round(stats.q1)} ch)`
            : `Longer than dataset Q3 (${Math.round(stats.q3)} ch)`,
        detail: inIqr
          ? `Falls cleanly inside ${Math.round(stats.q1)}–${Math.round(stats.q3)} chars.`
          : `Active dataset middle 50% spans ${Math.round(stats.q1)}–${Math.round(stats.q3)} chars.`,
      });
    }

    // 6. Readability quick check
    list.push({
      id: 'readability',
      status: readabilityScore >= 55 ? 'pass' : 'warn',
      label:
        readabilityScore >= 55
          ? `Scannable readability (${readabilityScore}/100)`
          : `Dense wording (${readabilityScore}/100 readability)`,
      detail:
        readabilityScore >= 55
          ? 'Average syllable load is easy to scan quickly.'
          : 'Consider replacing long multisyllabic words with shorter, direct phrasing.',
    });

    return list;
  }, [title, stats, uppercaseRatio, readabilityScore]);

  if (items.length === 0) return null;

  const issueCount = items.filter((i) => i.status !== 'pass').length;

  return (
    <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wrench className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Actionable Fix Checklist
          </h3>
        </div>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
          {issueCount === 0
            ? 'All checks passed'
            : `${issueCount} item${issueCount === 1 ? '' : 's'} to review`}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {items.map((item) => (
          <div
            key={item.id}
            className={`rounded-xl border p-3 text-xs flex flex-col justify-between gap-2 ${
              item.status === 'fail'
                ? 'border-rose-300 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/25'
                : item.status === 'warn'
                  ? 'border-amber-200 dark:border-amber-800/80 bg-amber-50/40 dark:bg-amber-950/20'
                  : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40'
            }`}
          >
            <div className="flex items-start gap-2">
              {item.status === 'pass' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
              ) : (
                <AlertCircle
                  className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                    item.status === 'fail' ? 'text-rose-500' : 'text-amber-500'
                  }`}
                />
              )}
              <div className="min-w-0">
                <p className="font-medium text-slate-900 dark:text-slate-100">{item.label}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {item.detail}
                </p>
              </div>
            </div>

            {item.actionLabel && item.apply && (
              <button
                type="button"
                onClick={() => onApplyFix(item.apply!(), item.actionLabel!)}
                className="self-start ml-5 px-2.5 py-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 rounded-md hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer"
              >
                {item.actionLabel}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
