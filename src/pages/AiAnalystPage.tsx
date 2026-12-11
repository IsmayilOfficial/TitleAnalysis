import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Database,
  Loader2,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AnalystMessage,
  AnalystResponsePayload,
  DatasetEntry,
  FullStats,
} from '../types/analysis';
import { analyzeKeywordIntelligence } from '../lib/keywordIntelligence';
import { analyzeTrends } from '../lib/trendAnalysis';

interface AiAnalystPageProps {
  dataset: DatasetEntry;
  stats: FullStats | null;
  customStopWords: string[];
  disabledDefaultStopWords: string[];
}

const SUGGESTED_QUESTIONS = [
  'Summarize the distribution shape, central tendency, and spread of this dataset.',
  'What character-length range covers the middle 50% of titles, and how skewed is the tail?',
  'Explain the Tukey outlier thresholds and what the extreme short or long values represent.',
  'Which keywords or structural patterns stand out most, and what caveats should I keep in mind?',
];

export const AiAnalystPage: React.FC<AiAnalystPageProps> = ({
  dataset,
  stats,
  customStopWords,
  disabledDefaultStopWords,
}) => {
  const [messages, setMessages] = useState<AnalystMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [serviceStatus, setServiceStatus] = useState<'checking' | 'available' | 'unconfigured'>(
    'checking',
  );

  useEffect(() => {
    let mounted = true;
    fetch('/api/analyst/status')
      .then((res) => res.json())
      .then((data: { available?: boolean }) => {
        if (!mounted) return;
        setServiceStatus(data.available ? 'available' : 'unconfigured');
      })
      .catch(() => {
        if (mounted) setServiceStatus('unconfigured');
      });
    return () => {
      mounted = false;
    };
  }, []);

  const keywordIntel = useMemo(
    () =>
      dataset.records.length > 0
        ? analyzeKeywordIntelligence(
            dataset.records,
            customStopWords,
            disabledDefaultStopWords,
          )
        : null,
    [dataset.records, customStopWords, disabledDefaultStopWords],
  );

  const trendSummary = useMemo(() => analyzeTrends(dataset.records), [dataset.records]);

  const datasetContext = useMemo(() => {
    if (!stats) return null;
    return {
      datasetName: dataset.name,
      provenance: dataset.provenance,
      rowCount: stats.count,
      mean: Number(stats.mean.toFixed(3)),
      median: Number(stats.median.toFixed(2)),
      std: Number(stats.std.toFixed(3)),
      min: stats.min,
      max: stats.max,
      q1: Number(stats.q1.toFixed(2)),
      q3: Number(stats.q3.toFixed(2)),
      iqr: Number(stats.iqr.toFixed(2)),
      skewness: stats.skewness !== null ? Number(stats.skewness.toFixed(4)) : null,
      percentiles: stats.percentiles.map((p) => ({
        label: p.label,
        value: Number(p.value.toFixed(2)),
      })),
      outliers: {
        lowerFence: Number(stats.outliers.lowerFence.toFixed(2)),
        upperFence: Number(stats.outliers.upperFence.toFixed(2)),
        lowerOutlierCount: stats.outliers.lowerOutlierCount,
        upperOutlierCount: stats.outliers.upperOutlierCount,
        totalOutlierCount: stats.outliers.totalOutlierCount,
      },
      topKeywords: (keywordIntel?.unigrams ?? []).slice(0, 12).map((u) => ({
        term: u.term,
        count: u.count,
        pct: Number(u.documentPct.toFixed(2)),
      })),
      topBigrams: (keywordIntel?.bigrams ?? []).slice(0, 8).map((b) => ({
        term: b.phrase,
        count: b.count,
      })),
      patterns: (keywordIntel?.patterns ?? []).map((p) => ({
        label: p.label,
        count: p.count,
        pct: Number(p.pct.toFixed(2)),
        meanLength: Number(p.meanLength.toFixed(1)),
      })),
      trendSummary: {
        hasDates: trendSummary.hasDates,
        periodCount: trendSummary.buckets.length,
        earliestLabel: trendSummary.buckets[0]?.label,
        latestLabel: trendSummary.buckets[trendSummary.buckets.length - 1]?.label,
        meanDelta:
          trendSummary.meanShift !== null
            ? Number(trendSummary.meanShift.toFixed(2))
            : undefined,
      },
    };
  }, [dataset.name, dataset.provenance, stats, keywordIntel, trendSummary]);

  const askQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || !datasetContext || loading) return;

    const userMsg: AnalystMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const response = await fetch('/api/analyst', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          datasetContext,
          history: messages.slice(-6).map((m) => ({
            role: m.role,
            content: m.payload ? m.payload.answer : m.content,
          })),
        }),
      });

      const data = (await response.json()) as Partial<AnalystResponsePayload> & {
        error?: string;
        code?: string;
      };

      if (!response.ok) {
        if (data.code === 'MISSING_API_KEY') {
          setServiceStatus('unconfigured');
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-a-${Date.now()}`,
            role: 'assistant',
            content: '',
            error:
              data.error ||
              'Unable to reach the AI Data Analyst service. Verify configuration and try again.',
            createdAt: new Date().toISOString(),
          },
        ]);
        return;
      }

      setServiceStatus('available');
      const payload: AnalystResponsePayload = {
        answer: data.answer ?? '',
        factualEvidence: Array.isArray(data.factualEvidence) ? data.factualEvidence : [],
        suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
        caveats: Array.isArray(data.caveats) ? data.caveats : [],
      };

      setMessages((prev) => [
        ...prev,
        {
          id: `msg-a-${Date.now()}`,
          role: 'assistant',
          content: payload.answer,
          payload,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-a-${Date.now()}`,
          role: 'assistant',
          content: '',
          error: 'Network error communicating with the server analyst endpoint.',
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (!stats || !datasetContext) {
    return (
      <div className="surface-card rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        Select or import a dataset to ask the AI Data Analyst questions.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Grounded Context Strip */}
      <section className="surface-card rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <Bot className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                AI Data Analyst
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Optional server-side assistant grounded strictly in computed statistics for{' '}
                <span className="font-medium">{dataset.name}</span>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Chat
              </button>
            )}
          </div>
        </div>

        {/* Grounded Context Snapshot */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Provenance</div>
            <div className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate">
              {dataset.provenance}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Sample Size</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.count.toLocaleString()}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Mean / Median</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.mean.toFixed(1)} / {stats.median.toFixed(1)}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">IQR (Q1–Q3)</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.q1.toFixed(0)}–{stats.q3.toFixed(0)} chars
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Tukey Outliers</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.outliers.totalOutlierCount.toLocaleString()}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Top Keywords</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {keywordIntel ? `${keywordIntel.unigrams.length} tracked` : 'Length-only'}
            </div>
          </div>
        </div>

        {serviceStatus === 'unconfigured' && (
          <div className="mt-4 flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Server-side AI service requires GEMINI_API_KEY</p>
              <p className="mt-0.5">
                Configure <code className="font-mono">GEMINI_API_KEY</code> in{' '}
                <span className="font-semibold">Settings &gt; Secrets</span> to enable AI-assisted
                narrative insights. All statistical metrics, charts, and exports remain fully
                functional offline.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Conversation Workspace */}
      <section className="surface-card rounded-xl p-6 flex flex-col gap-5">
        {messages.length === 0 ? (
          <div className="py-4 space-y-4">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Ask a question about <span className="font-semibold">{dataset.name}</span> or pick a
              prompt below:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => askQuestion(q)}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4 max-h-[520px] overflow-y-auto pr-1">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-xl p-4 text-xs ${
                  msg.role === 'user'
                    ? 'bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200/80 dark:border-indigo-800/60 ml-auto max-w-2xl'
                    : 'bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 mr-auto max-w-3xl space-y-3'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                  {msg.role === 'user' ? (
                    <span>Your Question</span>
                  ) : (
                    <>
                      <Bot className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Data Analyst Response</span>
                    </>
                  )}
                </div>

                {msg.error ? (
                  <p className="text-rose-600 dark:text-rose-400 leading-relaxed">{msg.error}</p>
                ) : msg.payload ? (
                  <>
                    <p className="text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                      {msg.payload.answer}
                    </p>

                    {msg.payload.factualEvidence.length > 0 && (
                      <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/60">
                        <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300 mb-1.5">
                          <Database className="w-3.5 h-3.5" />
                          <span>Observed Dataset Facts (Verified Statistics)</span>
                        </div>
                        <ul className="space-y-1 text-emerald-900 dark:text-emerald-200">
                          {msg.payload.factualEvidence.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <CheckCircle2 className="w-3 h-3 mt-0.5 shrink-0" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {msg.payload.suggestions.length > 0 && (
                      <div className="p-3 rounded-lg bg-indigo-50/60 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-800/50">
                        <div className="flex items-center gap-1.5 font-semibold text-indigo-800 dark:text-indigo-300 mb-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>AI Suggestions (Interpretive Ideas)</span>
                        </div>
                        <ul className="space-y-1 text-indigo-900 dark:text-indigo-200">
                          {msg.payload.suggestions.map((item, idx) => (
                            <li key={idx}>• {item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {msg.payload.caveats.length > 0 && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                        {msg.payload.caveats.map((c, idx) => (
                          <p key={idx}>Note: {c}</p>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                    {msg.content}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askQuestion(input);
          }}
          className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask about ${dataset.name} statistics, outliers, or patterns...`}
            disabled={loading}
            className="flex-1 px-4 py-2.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-40 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>Ask Analyst</span>
          </button>
        </form>
      </section>
    </div>
  );
};
