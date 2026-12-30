import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  FlaskConical,
  Network,
  PenTool,
  Search,
  Sparkles,
} from 'lucide-react';
import { KeywordEntry, PageId, TitleRecord } from '../../types/analysis';
import {
  analyzeKeywordSeasonality,
  computeKeywordCoOccurrence,
  evaluateMultiKeywordQuery,
  findUnderusedKeywordGaps,
} from '../../lib/keywordDiscovery';
import { formatOutcomeCompact } from '../../lib/outcomeCorrelation';
import { formatPValue } from '../../lib/twoSampleTests';

interface KeywordDeepDiveSectionProps {
  records: TitleRecord[];
  outcomeLabel: string;
  topUnigrams: KeywordEntry[];
  customStopWords: string[];
  disabledDefaultStopWords: string[];
  onInspectKeyword: (term: string) => void;
  onSendTitleToStudio: (title: string) => void;
  onNavigate: (page: PageId) => void;
}

export const KeywordDeepDiveSection: React.FC<KeywordDeepDiveSectionProps> = ({
  records,
  outcomeLabel,
  topUnigrams,
  customStopWords,
  disabledDefaultStopWords,
  onInspectKeyword,
  onSendTitleToStudio,
  onNavigate,
}) => {
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [seasonTerm, setSeasonTerm] = useState<string>(() => topUnigrams[0]?.term ?? '');
  const [seasonMode, setSeasonMode] = useState<'month' | 'weekday'>('month');

  // Multi-keyword query state
  const [andInput, setAndInput] = useState('');
  const [orInput, setOrInput] = useState('');
  const [notInput, setNotInput] = useState('');
  const [minLenInput, setMinLenInput] = useState('');
  const [maxLenInput, setMaxLenInput] = useState('');

  const coOccurrence = useMemo(
    () => computeKeywordCoOccurrence(records, customStopWords, disabledDefaultStopWords),
    [records, customStopWords, disabledDefaultStopWords],
  );

  const keywordGaps = useMemo(
    () =>
      findUnderusedKeywordGaps(
        records,
        outcomeLabel,
        customStopWords,
        disabledDefaultStopWords,
      ),
    [records, outcomeLabel, customStopWords, disabledDefaultStopWords],
  );

  const resolvedSeasonTerm = useMemo(() => {
    if (seasonTerm && topUnigrams.some((u) => u.term === seasonTerm)) return seasonTerm;
    return topUnigrams[0]?.term ?? '';
  }, [seasonTerm, topUnigrams]);

  const seasonality = useMemo(
    () => analyzeKeywordSeasonality(records, resolvedSeasonTerm, seasonMode),
    [records, resolvedSeasonTerm, seasonMode],
  );

  const queryResult = useMemo(() => {
    const parseList = (raw: string) =>
      raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    return evaluateMultiKeywordQuery(records, {
      includeAll: parseList(andInput),
      includeAny: parseList(orInput),
      excludeTerms: parseList(notInput),
      minLen: minLenInput.trim() ? Number(minLenInput) : null,
      maxLen: maxLenInput.trim() ? Number(maxLenInput) : null,
    });
  }, [records, andInput, orInput, notInput, minLenInput, maxLenInput]);

  if (records.length < 4) return null;

  // Compute radial node coordinates for co-occurrence network
  const networkNodes = coOccurrence.nodes;
  const nodePos = new Map<string, { x: number; y: number }>();
  const cx = 210;
  const cy = 155;
  const radius = 112;
  networkNodes.forEach((n, idx) => {
    const angle = (idx / Math.max(1, networkNodes.length)) * Math.PI * 2 - Math.PI / 2;
    nodePos.set(n.term, {
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
    });
  });

  const visiblePairs = coOccurrence.pairs.filter(
    (p) => nodePos.has(p.termA) && nodePos.has(p.termB),
  );
  const maxPairCount = Math.max(1, ...visiblePairs.map((p) => p.coCount));

  const runPairInQuery = (a: string, b: string) => {
    setAndInput(`${a}, ${b}`);
    setOrInput('');
    setNotInput('');
  };

  const hasQueryInput =
    andInput.trim() !== '' ||
    orInput.trim() !== '' ||
    notInput.trim() !== '' ||
    minLenInput.trim() !== '' ||
    maxLenInput.trim() !== '';

  return (
    <div className="space-y-6">
      {/* 1. Co-Occurrence Network & Keyword Pairs */}
      <section className="surface-card rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
              <Network className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Keyword Co-Occurrence Network &amp; Pairs
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Keywords that frequently appear together inside the same title. Click a node to highlight
              its pairings or click any pair to test it in the multi-keyword query builder.
            </p>
          </div>
          {selectedNode && (
            <button
              type="button"
              onClick={() => setSelectedNode(null)}
              className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline self-start sm:self-auto cursor-pointer"
            >
              Clear focus (“{selectedNode}”)
            </button>
          )}
        </div>

        {networkNodes.length < 3 || coOccurrence.pairs.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
            Not enough recurring keyword pairings in this dataset to draw a co-occurrence network.
          </p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Radial SVG Network */}
            <div className="lg:col-span-5 border border-slate-200 dark:border-slate-800 rounded-xl p-3 bg-slate-50/60 dark:bg-slate-900/40">
              <svg
                viewBox="0 0 420 310"
                className="w-full h-auto select-none"
                role="img"
                aria-label="Keyword co-occurrence network graph"
              >
                {visiblePairs.map((pair) => {
                  const posA = nodePos.get(pair.termA)!;
                  const posB = nodePos.get(pair.termB)!;
                  const isConnected =
                    !selectedNode ||
                    pair.termA === selectedNode ||
                    pair.termB === selectedNode;
                  const strokeW = 1 + (pair.coCount / maxPairCount) * 3.2;
                  return (
                    <line
                      key={`${pair.termA}-${pair.termB}`}
                      x1={posA.x}
                      y1={posA.y}
                      x2={posB.x}
                      y2={posB.y}
                      stroke={selectedNode && isConnected ? '#4f46e5' : '#6366f1'}
                      strokeOpacity={isConnected ? 0.25 + (pair.coCount / maxPairCount) * 0.55 : 0.06}
                      strokeWidth={strokeW}
                      className="cursor-pointer"
                      onClick={() => runPairInQuery(pair.termA, pair.termB)}
                    />
                  );
                })}

                {networkNodes.map((node) => {
                  const pos = nodePos.get(node.term)!;
                  const isFocused = selectedNode === node.term;
                  const connectedToSelected =
                    !selectedNode ||
                    isFocused ||
                    visiblePairs.some(
                      (p) =>
                        (p.termA === selectedNode && p.termB === node.term) ||
                        (p.termB === selectedNode && p.termA === node.term),
                    );
                  const r = Math.min(16, Math.max(7, 6 + Math.sqrt(node.pct) * 1.6));
                  return (
                    <g
                      key={node.term}
                      className="cursor-pointer"
                      opacity={connectedToSelected ? 1 : 0.25}
                      onClick={() => {
                        setSelectedNode((prev) => (prev === node.term ? null : node.term));
                        onInspectKeyword(node.term);
                      }}
                    >
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={r}
                        fill={isFocused ? '#4f46e5' : '#6366f1'}
                        fillOpacity={isFocused ? 1 : 0.85}
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      />
                      <text
                        x={pos.x}
                        y={pos.y < cy ? pos.y - r - 4 : pos.y + r + 11}
                        textAnchor="middle"
                        className="fill-slate-800 dark:fill-slate-200 text-[10px] font-mono font-medium"
                      >
                        {node.term}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Ranked Co-Occurrence Pairs Table */}
            <div className="lg:col-span-7 overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2 px-3 text-left font-medium">Keyword Pair</th>
                    <th className="py-2 px-3 text-right font-medium">Titles</th>
                    <th className="py-2 px-3 text-right font-medium">Lift</th>
                    {coOccurrence.hasOutcomes && (
                      <th className="py-2 px-3 text-right font-medium">Med {outcomeLabel}</th>
                    )}
                    <th className="py-2 px-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                  {coOccurrence.pairs
                    .filter(
                      (p) =>
                        !selectedNode ||
                        p.termA === selectedNode ||
                        p.termB === selectedNode,
                    )
                    .slice(0, 10)
                    .map((p) => (
                      <tr
                        key={`${p.termA}-${p.termB}`}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                      >
                        <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">
                          {p.termA} + {p.termB}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-300">
                          {p.coCount.toLocaleString()} ({p.coPct.toFixed(1)}%)
                        </td>
                        <td className="py-2 px-3 text-right text-indigo-600 dark:text-indigo-400">
                          {p.lift.toFixed(2)}x
                        </td>
                        {coOccurrence.hasOutcomes && (
                          <td className="py-2 px-3 text-right text-emerald-600 dark:text-emerald-400">
                            {p.medianOutcome !== null
                              ? formatOutcomeCompact(p.medianOutcome)
                              : '—'}
                          </td>
                        )}
                        <td className="py-2 px-3 text-right font-sans">
                          <button
                            type="button"
                            onClick={() => runPairInQuery(p.termA, p.termB)}
                            className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap"
                          >
                            Test Pair
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* 2. High-Performing Underused Keyword Gap Finder */}
      <section className="surface-card rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              High-Performing Underused Keyword Gaps
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {keywordGaps.hasOutcomes
                ? `Terms and 2-word phrases appearing in ≤ 18% of titles that exceeded the dataset median (${formatOutcomeCompact(keywordGaps.overallMedianOutcome ?? 0)} ${outcomeLabel}). Observational signal only.`
                : 'Distinctive niche terms and 2-word phrases appearing in ≤ 18% of titles.'}
            </p>
          </div>
        </div>

        {keywordGaps.gaps.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
            No qualifying underused keyword gaps found in this dataset slice.
          </p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 px-3 text-left font-medium">Keyword / Phrase</th>
                  <th className="py-2 px-3 text-right font-medium">Titles</th>
                  <th className="py-2 px-3 text-right font-medium">Share</th>
                  <th className="py-2 px-3 text-right font-medium">Avg Len</th>
                  {keywordGaps.hasOutcomes && (
                    <>
                      <th className="py-2 px-3 text-right font-medium">Med {outcomeLabel}</th>
                      <th className="py-2 px-3 text-right font-medium">Lift vs Med</th>
                    </>
                  )}
                  <th className="py-2 px-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                {keywordGaps.gaps.map((g) => (
                  <tr
                    key={g.term}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                  >
                    <td className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() => onInspectKeyword(g.term)}
                        className="font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 text-left cursor-pointer"
                      >
                        {g.term}
                      </button>
                      <span className="ml-2 font-sans text-[10px] text-slate-400">
                        {g.isBigram ? 'phrase' : 'term'}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300">
                      {g.docCount}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-500">
                      {g.sharePct.toFixed(1)}%
                    </td>
                    <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300">
                      {g.avgLength.toFixed(1)} ch
                    </td>
                    {keywordGaps.hasOutcomes && (
                      <>
                        <td className="py-2 px-3 text-right text-slate-900 dark:text-slate-100 font-semibold">
                          {g.medianOutcome !== null
                            ? formatOutcomeCompact(g.medianOutcome)
                            : '—'}
                        </td>
                        <td className="py-2 px-3 text-right text-emerald-600 dark:text-emerald-400 font-semibold">
                          {g.liftPct !== null ? `+${g.liftPct.toFixed(0)}%` : '—'}
                        </td>
                      </>
                    )}
                    <td className="py-2 px-3 text-right font-sans">
                      <button
                        type="button"
                        onClick={() => {
                          onSendTitleToStudio(g.sampleTitle);
                          onNavigate('title-studio');
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <PenTool className="w-3 h-3" />
                        Draft Similar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 3. Keyword Seasonality by Month or Weekday */}
      {seasonality.hasDates && topUnigrams.length > 0 && (
        <section className="surface-card rounded-xl p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Keyword Seasonality ({seasonMode === 'month' ? 'By Month' : 'By Weekday'})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Track when “{resolvedSeasonTerm}” appears most often across{' '}
                {seasonality.totalDated.toLocaleString()} dated uploads
                {seasonality.peakLabel ? ` (peak share: ${seasonality.peakLabel})` : ''}.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={resolvedSeasonTerm}
                onChange={(e) => setSeasonTerm(e.target.value)}
                aria-label="Select keyword for seasonality"
                className="px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {topUnigrams.slice(0, 20).map((u) => (
                  <option key={u.term} value={u.term}>
                    {u.term} ({u.documentCount})
                  </option>
                ))}
              </select>

              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setSeasonMode('month')}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                    seasonMode === 'month'
                      ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  By Month
                </button>
                <button
                  type="button"
                  onClick={() => setSeasonMode('weekday')}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                    seasonMode === 'weekday'
                      ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  By Weekday
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12 gap-2.5 text-xs">
            {(() => {
              const maxShare = Math.max(1, ...seasonality.buckets.map((b) => b.sharePct));
              return seasonality.buckets.map((b) => {
                const heightPct = b.matchingTitles > 0 ? Math.max(8, (b.sharePct / maxShare) * 100) : 0;
                const isPeak = b.label === seasonality.peakLabel && b.matchingTitles > 0;
                return (
                  <div
                    key={b.label}
                    className={`rounded-lg border p-2.5 flex flex-col justify-between gap-2 ${
                      isPeak
                        ? 'border-indigo-300 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {b.label}
                      </span>
                      <span className="text-slate-500 tabular-nums">{b.matchingTitles}</span>
                    </div>
                    <div className="h-14 flex items-end bg-slate-100/70 dark:bg-slate-900/60 rounded overflow-hidden">
                      <div
                        className={`w-full transition-all ${
                          isPeak ? 'bg-indigo-600' : 'bg-indigo-400/80'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <div className="font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400">
                      {b.sharePct.toFixed(1)}% of {b.totalTitles}
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        </section>
      )}

      {/* 4. Interactive Multi-Keyword Query & Test Builder */}
      <section className="surface-card rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Interactive Multi-Keyword Query &amp; Test Builder
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Combine comma-separated <code className="font-mono">AND</code>,{' '}
              <code className="font-mono">OR</code>, and <code className="font-mono">NOT</code>{' '}
              terms plus length bounds to test how specific keyword recipes perform.
            </p>
          </div>
          {hasQueryInput && (
            <button
              type="button"
              onClick={() => {
                setAndInput('');
                setOrInput('');
                setNotInput('');
                setMinLenInput('');
                setMaxLenInput('');
              }}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer self-start sm:self-auto"
            >
              Reset Query
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
          <label className="md:col-span-2 block">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Must include ALL (comma-separated)
            </span>
            <input
              type="text"
              value={andInput}
              onChange={(e) => setAndInput(e.target.value)}
              placeholder="e.g. react, guide"
              className="mt-1 w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="md:col-span-1 block">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Include ANY (OR)
            </span>
            <input
              type="text"
              value={orInput}
              onChange={(e) => setOrInput(e.target.value)}
              placeholder="2025, 2026"
              className="mt-1 w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="md:col-span-1 block">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Exclude (NOT)
            </span>
            <input
              type="text"
              value={notInput}
              onChange={(e) => setNotInput(e.target.value)}
              placeholder="shorts, live"
              className="mt-1 w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Min ch</span>
              <input
                type="number"
                min={0}
                value={minLenInput}
                onChange={(e) => setMinLenInput(e.target.value)}
                placeholder="0"
                className="mt-1 w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Max ch</span>
              <input
                type="number"
                min={0}
                value={maxLenInput}
                onChange={(e) => setMaxLenInput(e.target.value)}
                placeholder="100"
                className="mt-1 w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>
        </div>

        {!hasQueryInput ? (
          <div className="py-4 px-3 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span>
              Enter one or more keywords above (or click &ldquo;Test Pair&rdquo; in the network table) to
              evaluate subset coverage, length, and outcome lift vs. the rest of the dataset.
            </span>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800/80">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Matching Titles</div>
                <div className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {queryResult.matchCount.toLocaleString()} ({queryResult.matchSharePct.toFixed(1)}%)
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Mean / Med Length</div>
                <div className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {queryResult.meanLength !== null
                    ? `${queryResult.meanLength.toFixed(1)} / ${queryResult.medianLength?.toFixed(0)} ch`
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">
                  Med {outcomeLabel} (vs Rest)
                </div>
                <div className="mt-0.5 font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                  {queryResult.matchMedianOutcome !== null
                    ? `${formatOutcomeCompact(queryResult.matchMedianOutcome)}${
                        queryResult.outcomeLiftPct !== null
                          ? ` (${queryResult.outcomeLiftPct >= 0 ? '+' : ''}${queryResult.outcomeLiftPct.toFixed(0)}%)`
                          : ''
                      }`
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Mann-Whitney p</div>
                <div className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {queryResult.outcomePValue !== null
                    ? formatPValue(queryResult.outcomePValue)
                    : 'n < 3'}
                </div>
              </div>
            </div>

            {queryResult.matchedRecords.length > 0 && (
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70 border border-slate-200 dark:border-slate-800 rounded-lg">
                {queryResult.matchedRecords.slice(0, 15).map((rec) => (
                  <div
                    key={rec.id}
                    className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-slate-800 dark:text-slate-200 truncate">
                      {rec.title}
                    </span>
                    <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                      {rec.views !== undefined && (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {formatOutcomeCompact(rec.views)}
                        </span>
                      )}
                      <span className="text-slate-500">{rec.length} ch</span>
                      <button
                        type="button"
                        onClick={() => {
                          onSendTitleToStudio(rec.title);
                          onNavigate('title-studio');
                        }}
                        className="font-sans font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        Test
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
