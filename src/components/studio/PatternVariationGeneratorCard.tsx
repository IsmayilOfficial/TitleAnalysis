import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Plus,
  RefreshCw,
  Sliders,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  BrandVoiceRules,
  DatasetEntry,
  FullStats,
  KeywordIntelligenceResult,
  TitleScoringWeights,
} from '../../types/analysis';
import {
  GeneratedTitleVariation,
  generatePatternTitleVariations,
  rankHighPerformingPatterns,
} from '../../lib/titleGenerator';
import {
  DEFAULT_BRAND_VOICE,
  loadBrandVoiceRules,
  saveBrandVoiceRules,
} from '../../lib/storage';
import {
  exportGeneratedVariationsCsv,
  exportGeneratedVariationsMarkdown,
} from '../../lib/exportUtils';

interface PatternVariationGeneratorCardProps {
  draftTitle: string;
  dataset: DatasetEntry;
  stats: FullStats | null;
  keywordIntel: KeywordIntelligenceResult | null;
  weights: TitleScoringWeights;
  onUseDraft: (title: string) => void;
  onAddVariation: (title: string) => void;
  onAddVariationsBulk?: (titles: string[]) => number;
  onNotify: (title: string, description?: string) => void;
}

export const PatternVariationGeneratorCard: React.FC<PatternVariationGeneratorCardProps> = ({
  draftTitle,
  dataset,
  stats,
  keywordIntel,
  weights,
  onUseDraft,
  onAddVariation,
  onAddVariationsBulk,
  onNotify,
}) => {
  const outcomeLabel = dataset.quality.outcomeColumn || 'views';

  const rankedPatterns = useMemo(
    () => rankHighPerformingPatterns(keywordIntel, dataset.records, outcomeLabel),
    [keywordIntel, dataset.records, outcomeLabel],
  );

  const recommendedIds = useMemo(
    () => rankedPatterns.filter((p) => p.isRecommended).map((p) => p.id),
    [rankedPatterns],
  );

  const [topic, setTopic] = useState('');
  const [selectedPatternIds, setSelectedPatternIds] = useState<string[] | null>(null);
  const [seed, setSeed] = useState(0);
  const [generated, setGenerated] = useState<GeneratedTitleVariation[]>([]);
  const [brandVoice, setBrandVoice] = useState<BrandVoiceRules>(() => loadBrandVoiceRules());
  const [bannedInput, setBannedInput] = useState<string>(() =>
    loadBrandVoiceRules().bannedWords.join(', '),
  );
  const [voiceOpen, setVoiceOpen] = useState(false);

  const activePatternIds = selectedPatternIds ?? recommendedIds;

  const updateBrandVoice = (patch: Partial<BrandVoiceRules>) => {
    setBrandVoice((prev) => {
      const next = { ...prev, ...patch };
      saveBrandVoiceRules(next);
      return next;
    });
  };

  const hasActiveVoiceRules =
    brandVoice.bannedWords.length > 0 ||
    brandVoice.requiredKeyword.trim() !== '' ||
    brandVoice.channelSuffix.trim() !== '' ||
    brandVoice.maxChars < 100 ||
    brandVoice.avoidAllCaps ||
    brandVoice.avoidExclamation;

  const togglePattern = (id: string) => {
    setSelectedPatternIds((prev) => {
      const current = prev ?? recommendedIds;
      if (current.includes(id)) {
        const next = current.filter((x) => x !== id);
        return next.length > 0 ? next : current;
      }
      return [...current, id];
    });
  };

  const runGenerate = (nextSeed: number, overrideTopic?: string) => {
    const inputPhrase = (overrideTopic ?? topic).trim() || draftTitle.trim();
    if (!inputPhrase) return;
    const list = generatePatternTitleVariations({
      baseInput: inputPhrase,
      selectedPatternIds: activePatternIds,
      stats,
      keywordIntel,
      existingRecords: dataset.records,
      weights,
      outcomeLabel,
      seed: nextSeed,
      count: 8,
      brandVoice,
    });
    setSeed(nextSeed);
    setGenerated(list);
    if (list.length > 0) {
      onNotify(
        `Generated ${list.length} pattern-based title variations`,
        `Ranked by Title Intelligence Score against ${dataset.name}`,
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runGenerate(seed);
  };

  const handleAddAll = () => {
    if (generated.length === 0) return;
    const titles = generated.map((g) => g.title);
    if (onAddVariationsBulk) {
      const added = onAddVariationsBulk(titles);
      onNotify(
        added > 0
          ? `Added ${added} generated variation${added === 1 ? '' : 's'} to comparison`
          : 'All generated variations are already in comparison',
      );
    } else {
      titles.forEach((t) => onAddVariation(t));
      onNotify(`Added ${titles.length} variations to comparison`);
    }
  };

  const hasOutcomeLift = rankedPatterns.some((p) => p.hasOutcomeLift);

  return (
    <section className="surface-card rounded-xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2">
          <Wand2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Auto-Generate Title Variations (High-Performing Patterns)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Instantly builds &amp; ranks variations using{' '}
              {hasOutcomeLift
                ? `${dataset.name}'s top outcome-lift patterns (${outcomeLabel})`
                : `${dataset.name}'s most common structural patterns`}{' '}
              — works offline with zero API key needed.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setVoiceOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              hasActiveVoiceRules
                ? 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800'
                : 'text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Brand Voice{hasActiveVoiceRules ? ' (Active)' : ''}
          </button>

          {generated.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  exportGeneratedVariationsCsv(generated, dataset.name);
                  onNotify('Exported generated variations CSV');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  exportGeneratedVariationsMarkdown(generated, dataset.name);
                  onNotify('Exported generated variations Markdown');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                MD
              </button>
              <button
                type="button"
                onClick={handleAddAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add All
              </button>
            </>
          )}
        </div>
      </div>

      {/* Collapsible Brand Voice Rules */}
      {voiceOpen && (
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Custom Brand Voice Rules (saved locally)
            </span>
            <button
              type="button"
              onClick={() => {
                setBrandVoice(DEFAULT_BRAND_VOICE);
                setBannedInput('');
                saveBrandVoiceRules(DEFAULT_BRAND_VOICE);
              }}
              className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Reset Rules
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="block">
              <span className="text-slate-600 dark:text-slate-400">Banned words (comma-sep.)</span>
              <input
                type="text"
                value={bannedInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setBannedInput(val);
                  updateBrandVoice({
                    bannedWords: val
                      .split(',')
                      .map((w) => w.trim())
                      .filter(Boolean),
                  });
                }}
                placeholder="e.g., insane, crazy, hack"
                className="mt-1 w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="block">
              <span className="text-slate-600 dark:text-slate-400">Required keyword</span>
              <input
                type="text"
                value={brandVoice.requiredKeyword}
                onChange={(e) => updateBrandVoice({ requiredKeyword: e.target.value })}
                placeholder="e.g., React"
                className="mt-1 w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="block">
              <span className="text-slate-600 dark:text-slate-400">Channel suffix</span>
              <input
                type="text"
                value={brandVoice.channelSuffix}
                onChange={(e) => updateBrandVoice({ channelSuffix: e.target.value })}
                placeholder="e.g., | DevLab"
                className="mt-1 w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="block">
              <span className="text-slate-600 dark:text-slate-400">Max length (chars)</span>
              <input
                type="number"
                min={30}
                max={100}
                value={brandVoice.maxChars}
                onChange={(e) =>
                  updateBrandVoice({
                    maxChars: Math.max(30, Math.min(100, Number(e.target.value) || 100)),
                  })
                }
                className="mt-1 w-full px-2.5 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={brandVoice.avoidAllCaps}
                onChange={(e) => updateBrandVoice({ avoidAllCaps: e.target.checked })}
                className="accent-indigo-600"
              />
              Avoid ALL-CAPS words
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={brandVoice.avoidExclamation}
                onChange={(e) => updateBrandVoice({ avoidExclamation: e.target.checked })}
                className="accent-indigo-600"
              />
              Avoid exclamation marks (!)
            </label>
          </div>
        </div>
      )}

      {/* High-Performing Pattern Selector */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            Target Patterns{' '}
            <span className="font-normal text-slate-500 dark:text-slate-400">
              (top performers pre-selected)
            </span>
          </span>
          <button
            type="button"
            onClick={() => setSelectedPatternIds(null)}
            className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            Auto-Pick Best
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {rankedPatterns.map((p) => {
            const active = activePatternIds.includes(p.id);
            const isPositive = (p.medianDiffPct ?? 0) > 0;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => togglePattern(p.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600 dark:bg-indigo-500 dark:border-indigo-500'
                    : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-700'
                }`}
              >
                {p.isRecommended && (
                  <Sparkles
                    className={`w-3 h-3 ${active ? 'text-amber-200' : 'text-amber-500'}`}
                  />
                )}
                <span>{p.shortLabel}</span>
                <span
                  className={`font-mono text-[10px] ${
                    active
                      ? 'text-indigo-100'
                      : isPositive
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400'
                  }`}
                >
                  {p.summaryTag}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Input + Generate Actions */}
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder={
            draftTitle.trim()
              ? `Working topic (leave blank to transform: "${draftTitle.trim().slice(0, 44)}${draftTitle.trim().length > 44 ? '...' : ''}")`
              : 'Enter a topic or working title (e.g., React performance tips)...'
          }
          aria-label="Base topic or title for auto-generation"
          className="flex-1 px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
        />
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="submit"
            disabled={!topic.trim() && !draftTitle.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-40 cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5" />
            Auto-Generate
          </button>
          {generated.length > 0 && (
            <button
              type="button"
              onClick={() => runGenerate(seed + 1)}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              title="Cycle fresh wording angles"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Shuffle
            </button>
          )}
        </div>
      </form>

      {/* Ranked Generated Variations */}
      {generated.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              Showing {generated.length} scored variations ranked highest to lowest. Pattern lifts
              reflect observed correlations only.
            </span>
            {stats && (
              <span className="font-mono">
                Dataset IQR: {Math.round(stats.q1)}–{Math.round(stats.q3)} chars
              </span>
            )}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/70 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            {generated.map((item, idx) => (
              <div
                key={item.id}
                className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-[#0d1324]"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-slate-400">
                      #{idx + 1}
                    </span>
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-words">
                      {item.title}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800">
                      {item.angle}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400">{item.rationale}</p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums">
                    <span className="font-semibold text-violet-600 dark:text-violet-400">
                      Score {item.intelligenceScore}/100
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      Readability {item.readabilityScore}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 ${
                        item.inIqrRange
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.inIqrRange && <CheckCircle2 className="w-3 h-3" />}
                      {item.charCount} chars
                    </span>
                    <span
                      className={
                        item.maxOverlapPct >= 50
                          ? 'text-amber-600 dark:text-amber-400 font-semibold'
                          : 'text-slate-500 dark:text-slate-400'
                      }
                    >
                      Overlap {item.maxOverlapPct.toFixed(0)}%
                    </span>
                    {item.patternLabels.length > 0 && (
                      <span className="font-sans text-slate-400">
                        Patterns: {item.patternLabels.join(', ')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onUseDraft(item.title);
                      onNotify('Loaded generated variation into editor', item.title);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 rounded-md hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                  >
                    Load Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onAddVariation(item.title);
                      onNotify('Added generated variation to comparison');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-md cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Compare
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
