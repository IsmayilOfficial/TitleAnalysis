import React, { useEffect, useState } from 'react';
import { AlertCircle, Loader2, Plus, Sparkles, Wand2 } from 'lucide-react';
import { FullStats, KeywordIntelligenceResult } from '../../types/analysis';

interface BrainstormSuggestion {
  title: string;
  angle: string;
  patternsUsed: string[];
  rationale: string;
}

interface TitleBrainstormerCardProps {
  draftTitle: string;
  datasetName: string;
  stats: FullStats | null;
  keywordIntel: KeywordIntelligenceResult | null;
  onUseDraft: (title: string) => void;
  onAddVariation: (title: string) => void;
  onNotify: (title: string, description?: string) => void;
}

export const TitleBrainstormerCard: React.FC<TitleBrainstormerCardProps> = ({
  draftTitle,
  datasetName,
  stats,
  keywordIntel,
  onUseDraft,
  onAddVariation,
  onNotify,
}) => {
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<BrainstormSuggestion[]>([]);
  const [serviceStatus, setServiceStatus] = useState<'checking' | 'available' | 'unconfigured'>(
    'checking',
  );

  useEffect(() => {
    let active = true;
    fetch('/api/analyst/status')
      .then((res) => res.json())
      .then((data: { available?: boolean }) => {
        if (!active) return;
        setServiceStatus(data.available ? 'available' : 'unconfigured');
      })
      .catch(() => {
        if (active) setServiceStatus('unconfigured');
      });
    return () => {
      active = false;
    };
  }, []);

  const handleBrainstorm = async (e: React.FormEvent) => {
    e.preventDefault();
    const promptTopic = (topic.trim() || draftTitle.trim());
    if (!promptTopic || loading) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/brainstorm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: promptTopic,
          datasetName,
          iqrRange: stats ? { q1: Math.round(stats.q1), q3: Math.round(stats.q3), median: Math.round(stats.median) } : null,
          topKeywords: (keywordIntel?.unigrams ?? []).slice(0, 10).map((u) => ({
            term: u.term,
            pct: Number(u.documentPct.toFixed(1)),
            medianOutcome: u.medianOutcome !== null ? Number(u.medianOutcome.toFixed(0)) : null,
          })),
          topPatterns: (keywordIntel?.patterns ?? []).map((p) => ({
            label: p.label,
            pct: Number(p.pct.toFixed(1)),
            medianDiffPct: p.medianDiffPct !== null ? Number(p.medianDiffPct.toFixed(1)) : null,
            withOutcomeCount: p.withOutcomeCount,
          })),
        }),
      });

      const data = (await response.json()) as {
        suggestions?: BrainstormSuggestion[];
        error?: string;
        code?: string;
      };

      if (!response.ok) {
        if (data.code === 'MISSING_API_KEY') setServiceStatus('unconfigured');
        setError(data.error || 'Could not generate title ideas right now.');
        return;
      }

      setServiceStatus('available');
      setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
    } catch {
      setError('Network error reaching the AI brainstorm endpoint.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="surface-card rounded-xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              AI Title Brainstormer (Pattern-Grounded)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Generates 5 candidate titles grounded in {datasetName}&apos;s IQR length band, top
              keywords, and structural pattern stats.
            </p>
          </div>
        </div>
      </div>

      {serviceStatus === 'unconfigured' && (
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            AI Title Brainstormer requires <code className="font-mono">GEMINI_API_KEY</code> in{' '}
            <span className="font-semibold">Settings &gt; Secrets</span>. All local scoring,
            benchmarks, and truncation previews remain fully available.
          </span>
        </div>
      )}

      <form onSubmit={handleBrainstorm} className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder={
            draftTitle.trim()
              ? `Topic or angle (blank uses current draft: "${draftTitle.trim().slice(0, 42)}...")`
              : 'Enter video topic or working title idea...'
          }
          className="flex-1 px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={loading || (!topic.trim() && !draftTitle.trim())}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-40 cursor-pointer shrink-0"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Wand2 className="w-3.5 h-3.5" />
          )}
          Generate 5 Ideas
        </button>
      </form>

      {error && (
        <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
      )}

      {suggestions.length > 0 && (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/70 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          {suggestions.map((s, idx) => (
            <div
              key={`${s.title}-${idx}`}
              className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-[#0d1324]"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {s.title}
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800">
                    {s.angle}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {s.rationale}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onUseDraft(s.title);
                    onNotify('Loaded draft title', s.title);
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 rounded-md hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                >
                  Load Draft
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAddVariation(s.title);
                    onNotify('Added to variations table');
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
      )}
    </section>
  );
};
