import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Calculator,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FlaskConical,
  Plus,
  Share2,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import {
  AbExperimentCheckpoint,
  AbExperimentEntry,
  TitleVariation,
} from '../../types/analysis';
import { loadAbExperiments, saveAbExperiments } from '../../lib/storage';
import {
  AbPortfolioRow,
  buildExperimentTimeline,
  calculateAbSampleSize,
  summarizeAbExperiments,
  testAbCtrSignificance,
} from '../../lib/abSignificance';
import { exportAbExperimentsCsv } from '../../lib/exportUtils';
import { AbTrajectoryChart } from './AbTrajectoryChart';
import { AbExperimentShareModal } from './AbExperimentShareModal';

interface AbExperimentTrackerCardProps {
  currentDraft: string;
  variations?: TitleVariation[];
  onLoadDraft: (title: string) => void;
  onNotify: (title: string, description?: string) => void;
  onExperimentCountChange?: (count: number) => void;
}

type ExperimentFilter = 'all' | 'running' | 'completed' | 'significant';

interface CheckInFormState {
  recordedAt: string;
  label: string;
  viewsA: string;
  viewsB: string;
  ctrA: string;
  ctrB: string;
  watchShareA: string;
  watchShareB: string;
  note: string;
}

function createEmptyCheckIn(presetLabel = 'Day 3'): CheckInFormState {
  return {
    recordedAt: new Date().toISOString().slice(0, 10),
    label: presetLabel,
    viewsA: '',
    viewsB: '',
    ctrA: '',
    ctrB: '',
    watchShareA: '',
    watchShareB: '',
    note: '',
  };
}

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export const AbExperimentTrackerCard: React.FC<AbExperimentTrackerCardProps> = ({
  currentDraft,
  variations = [],
  onLoadDraft,
  onNotify,
  onExperimentCountChange,
}) => {
  const [experiments, setExperiments] = useState<AbExperimentEntry[]>(() => loadAbExperiments());
  const [formOpen, setFormOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(true);
  const [filter, setFilter] = useState<ExperimentFilter>('all');

  // New experiment form state
  const [label, setLabel] = useState('');
  const [variantA, setVariantA] = useState('');
  const [variantB, setVariantB] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [initLabel, setInitLabel] = useState('Launch');
  const [initViewsA, setInitViewsA] = useState('');
  const [initViewsB, setInitViewsB] = useState('');
  const [initCtrA, setInitCtrA] = useState('');
  const [initCtrB, setInitCtrB] = useState('');
  const [initWatchA, setInitWatchA] = useState('');
  const [initWatchB, setInitWatchB] = useState('');

  // Sample size calculator state
  const [calcOpen, setCalcOpen] = useState(false);
  const [baselineCtr, setBaselineCtr] = useState('5.0');
  const [relLiftPct, setRelLiftPct] = useState('15');
  const [confidence, setConfidence] = useState('0.95');
  const [power, setPower] = useState('0.8');

  // Per-card UI state
  const [activeCheckInId, setActiveCheckInId] = useState<string | null>(null);
  const [checkInForms, setCheckInForms] = useState<Record<string, CheckInFormState>>({});
  const [expandedTimelines, setExpandedTimelines] = useState<Record<string, boolean>>({});
  const [shareModalExp, setShareModalExp] = useState<AbExperimentEntry | null>(null);

  const sampleSize = useMemo(
    () =>
      calculateAbSampleSize(
        Number(baselineCtr),
        Number(relLiftPct),
        Number(confidence),
        Number(power),
      ),
    [baselineCtr, relLiftPct, confidence, power],
  );

  const summary = useMemo(() => summarizeAbExperiments(experiments), [experiments]);

  useEffect(() => {
    saveAbExperiments(experiments);
    onExperimentCountChange?.(experiments.length);
  }, [experiments, onExperimentCountChange]);

  const summaryRowMap = useMemo(() => {
    const map = new Map<string, AbPortfolioRow>();
    for (const row of summary.rowsChronological) {
      map.set(row.id, row);
    }
    return map;
  }, [summary.rowsChronological]);

  const filteredExperiments = useMemo(() => {
    return experiments.filter((exp) => {
      if (filter === 'running') return exp.status === 'running';
      if (filter === 'completed') return exp.status === 'completed';
      if (filter === 'significant') return summaryRowMap.get(exp.id)?.significant05 ?? false;
      return true;
    });
  }, [experiments, filter, summaryRowMap]);

  const filteredComparisonRows = useMemo(() => {
    return summary.rowsChronological.filter((row) => {
      if (filter === 'running') return row.status === 'running';
      if (filter === 'completed') return row.status === 'completed';
      if (filter === 'significant') return row.significant05;
      return true;
    });
  }, [summary.rowsChronological, filter]);

  const handleOpenNew = () => {
    if (!formOpen) {
      if (!variantA && currentDraft.trim()) {
        setVariantA(currentDraft.trim());
      }
      if (!variantB && variations.length > 0) {
        const candidate = variations.find(
          (v) => v.title.trim().toLowerCase() !== (variantA || currentDraft).trim().toLowerCase(),
        );
        if (candidate) setVariantB(candidate.title);
      }
    }
    setFormOpen((v) => !v);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const a = variantA.trim();
    const b = variantB.trim();
    if (!a || !b) return;
    const now = new Date().toISOString();
    const effDate = startDate || now.slice(0, 10);

    const vA = parseOptionalNumber(initViewsA);
    const vB = parseOptionalNumber(initViewsB);
    const cA = parseOptionalNumber(initCtrA);
    const cB = parseOptionalNumber(initCtrB);
    const wA = parseOptionalNumber(initWatchA);
    const wB = parseOptionalNumber(initWatchB);
    const hasInitialMetric =
      vA !== undefined ||
      vB !== undefined ||
      cA !== undefined ||
      cB !== undefined ||
      wA !== undefined ||
      wB !== undefined;

    const initialCheckpoints: AbExperimentCheckpoint[] | undefined = hasInitialMetric
      ? [
          {
            id: `cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            recordedAt: effDate,
            label: initLabel.trim() || 'Launch',
            viewsA: vA,
            viewsB: vB,
            ctrA: cA,
            ctrB: cB,
            watchShareA: wA,
            watchShareB: wB,
          },
        ]
      : undefined;

    const entry: AbExperimentEntry = {
      id: `ab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label: label.trim() || `Experiment #${experiments.length + 1}`,
      variantA: a,
      variantB: b,
      startDate: effDate,
      status: 'running',
      viewsA: vA,
      viewsB: vB,
      ctrA: cA,
      ctrB: cB,
      watchShareA: wA,
      watchShareB: wB,
      checkpoints: initialCheckpoints,
      notes: notes.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    setExperiments((prev) => [entry, ...prev]);
    if (initialCheckpoints) {
      setExpandedTimelines((prev) => ({ ...prev, [entry.id]: true }));
    }
    setLabel('');
    setVariantA('');
    setVariantB('');
    setNotes('');
    setInitLabel('Launch');
    setInitViewsA('');
    setInitViewsB('');
    setInitCtrA('');
    setInitCtrB('');
    setInitWatchA('');
    setInitWatchB('');
    setFormOpen(false);
    onNotify('Logged A/B title experiment', entry.label);
  };

  const updateEntry = (id: string, patch: Partial<AbExperimentEntry>) => {
    setExperiments((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item,
      ),
    );
  };

  const removeEntry = (id: string) => {
    setExperiments((prev) => prev.filter((item) => item.id !== id));
    onNotify('Removed A/B experiment');
  };

  const toggleCheckInForm = (exp: AbExperimentEntry) => {
    if (activeCheckInId === exp.id) {
      setActiveCheckInId(null);
      return;
    }
    const existingCount = exp.checkpoints?.length ?? 0;
    const nextPreset =
      existingCount === 0
        ? '24h'
        : existingCount === 1
          ? 'Day 3'
          : existingCount === 2
            ? 'Day 7'
            : `Check-in ${existingCount + 1}`;
    setCheckInForms((prev) => ({
      ...prev,
      [exp.id]: prev[exp.id] ?? {
        ...createEmptyCheckIn(nextPreset),
        viewsA: exp.viewsA !== undefined ? String(exp.viewsA) : '',
        viewsB: exp.viewsB !== undefined ? String(exp.viewsB) : '',
        ctrA: exp.ctrA !== undefined ? String(exp.ctrA) : '',
        ctrB: exp.ctrB !== undefined ? String(exp.ctrB) : '',
        watchShareA: exp.watchShareA !== undefined ? String(exp.watchShareA) : '',
        watchShareB: exp.watchShareB !== undefined ? String(exp.watchShareB) : '',
      },
    }));
    setActiveCheckInId(exp.id);
  };

  const updateCheckInField = (
    expId: string,
    field: keyof CheckInFormState,
    value: string,
  ) => {
    setCheckInForms((prev) => ({
      ...prev,
      [expId]: {
        ...(prev[expId] ?? createEmptyCheckIn()),
        [field]: value,
      },
    }));
  };

  const handleSaveCheckIn = (e: React.FormEvent, exp: AbExperimentEntry) => {
    e.preventDefault();
    const form = checkInForms[exp.id];
    if (!form) return;

    const viewsA = parseOptionalNumber(form.viewsA);
    const viewsB = parseOptionalNumber(form.viewsB);
    const ctrA = parseOptionalNumber(form.ctrA);
    const ctrB = parseOptionalNumber(form.ctrB);
    const watchShareA = parseOptionalNumber(form.watchShareA);
    const watchShareB = parseOptionalNumber(form.watchShareB);

    if (
      viewsA === undefined &&
      viewsB === undefined &&
      ctrA === undefined &&
      ctrB === undefined &&
      watchShareA === undefined &&
      watchShareB === undefined
    ) {
      onNotify('Enter at least one metric', 'Provide Views, CTR %, or Watch Time Share %.');
      return;
    }

    const baseCheckpoints: AbExperimentCheckpoint[] =
      exp.checkpoints && exp.checkpoints.length > 0
        ? [...exp.checkpoints]
        : exp.viewsA !== undefined ||
            exp.viewsB !== undefined ||
            exp.ctrA !== undefined ||
            exp.ctrB !== undefined ||
            exp.watchShareA !== undefined ||
            exp.watchShareB !== undefined
          ? [
              {
                id: `cp-base-${exp.id}`,
                recordedAt: exp.startDate,
                label: 'Baseline',
                viewsA: exp.viewsA,
                viewsB: exp.viewsB,
                ctrA: exp.ctrA,
                ctrB: exp.ctrB,
                watchShareA: exp.watchShareA,
                watchShareB: exp.watchShareB,
              },
            ]
          : [];

    const newCheckpoint: AbExperimentCheckpoint = {
      id: `cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      recordedAt: form.recordedAt || new Date().toISOString().slice(0, 10),
      label: form.label.trim() || `Check-in ${baseCheckpoints.length + 1}`,
      viewsA,
      viewsB,
      ctrA,
      ctrB,
      watchShareA,
      watchShareB,
      note: form.note.trim() || undefined,
    };

    const nextCheckpoints = [...baseCheckpoints, newCheckpoint].sort((a, b) =>
      a.recordedAt.localeCompare(b.recordedAt),
    );
    const latest = nextCheckpoints[nextCheckpoints.length - 1];

    updateEntry(exp.id, {
      checkpoints: nextCheckpoints,
      viewsA: latest.viewsA,
      viewsB: latest.viewsB,
      ctrA: latest.ctrA,
      ctrB: latest.ctrB,
      watchShareA: latest.watchShareA,
      watchShareB: latest.watchShareB,
    });

    setActiveCheckInId(null);
    setCheckInForms((prev) => {
      const next = { ...prev };
      delete next[exp.id];
      return next;
    });
    setExpandedTimelines((prev) => ({ ...prev, [exp.id]: true }));
    onNotify('Logged A/B check-in', `${exp.label} · ${newCheckpoint.label}`);
  };

  const handleRemoveCheckpoint = (exp: AbExperimentEntry, checkpointId: string) => {
    const remaining = (exp.checkpoints ?? []).filter((c) => c.id !== checkpointId);
    const latest = remaining[remaining.length - 1];
    updateEntry(exp.id, {
      checkpoints: remaining,
      viewsA: latest ? latest.viewsA : exp.viewsA,
      viewsB: latest ? latest.viewsB : exp.viewsB,
      ctrA: latest ? latest.ctrA : exp.ctrA,
      ctrB: latest ? latest.ctrB : exp.ctrB,
      watchShareA: latest ? latest.watchShareA : exp.watchShareA,
      watchShareB: latest ? latest.watchShareB : exp.watchShareB,
    });
    onNotify('Removed check-in');
  };

  return (
    <section id="ab-experiment-tracker" className="surface-card rounded-xl p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-start gap-2.5">
          <FlaskConical className="w-4 h-4 mt-0.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Live A/B Title Experiment Log &amp; Time-Series Comparison
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Log live YouTube title tests, record multi-day check-ins, and compare trajectories &amp;
              win patterns over time.
              {experiments.length > 0 && (
                <span className="font-mono ml-1">
                  · {summary.runningCount} running, {summary.completedCount} completed
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          {experiments.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setCompareOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5 text-indigo-500" />
                {compareOpen ? 'Hide Comparison' : 'Compare Over Time'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const file = exportAbExperimentsCsv(experiments);
                  onNotify('Exported A/B experiment timeline CSV', file);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setCalcOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer"
          >
            <Calculator className="w-3.5 h-3.5" />
            Sample Size
          </button>
          <button
            type="button"
            onClick={handleOpenNew}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {formOpen ? 'Close Form' : 'Log Experiment'}
          </button>
        </div>
      </div>

      {/* Portfolio Summary & Cross-Test Comparison */}
      {experiments.length > 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Logged Tests</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {summary.totalCount}
              </div>
              <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                {summary.runningCount} running · {summary.completedCount} done
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Significant Winners (p &lt; 0.05)
              </div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {summary.significantCount} / {summary.totalCount}
              </div>
              <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                {summary.winnerACount}A · {summary.winnerBCount}B · {summary.tieCount} tie
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Avg Winning CTR Lift
              </div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                {summary.avgWinningLiftPp !== null
                  ? `+${summary.avgWinningLiftPp.toFixed(2)} pp`
                  : '—'}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Across decisive tests with CTR
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Winner vs Loser Length
              </div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {summary.avgWinnerLength !== null && summary.avgLoserLength !== null
                  ? `${summary.avgWinnerLength.toFixed(0)} vs ${summary.avgLoserLength.toFixed(0)} ch`
                  : '—'}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Mean character count comparison
              </div>
            </div>
          </div>

          {/* Filter Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  { id: 'all', label: `All (${experiments.length})` },
                  { id: 'running', label: `Running (${summary.runningCount})` },
                  { id: 'completed', label: `Completed (${summary.completedCount})` },
                  { id: 'significant', label: `Significant (${summary.significantCount})` },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    filter === item.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Cross-Experiment Chronological Comparison Table */}
          {compareOpen && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Chronological Experiment Comparison
                </span>
                <span className="text-[11px] text-slate-500">
                  Click any row to inspect its trajectory chart below
                </span>
              </div>
              {filteredComparisonRows.length === 0 ? (
                <p className="p-4 text-center text-xs text-slate-500">
                  No experiments match the selected filter.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-950/40">
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Experiment</th>
                        <th className="py-2 px-3 text-right">Check-ins</th>
                        <th className="py-2 px-3 text-right">Chars (A/B)</th>
                        <th className="py-2 px-3 text-right">CTR (A vs B)</th>
                        <th className="py-2 px-3 text-right">Watch Share</th>
                        <th className="py-2 px-3 text-right">Lift (B−A)</th>
                        <th className="py-2 px-3 text-right">p-Value</th>
                        <th className="py-2 px-3 text-right">Winner</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                      {filteredComparisonRows.map((row) => (
                        <tr
                          key={row.id}
                          onClick={() => {
                            setExpandedTimelines((prev) => ({ ...prev, [row.id]: true }));
                            document
                              .getElementById(`ab-card-${row.id}`)
                              ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                          }}
                          className="hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20 cursor-pointer transition-colors"
                        >
                          <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                            {row.startDate}
                          </td>
                          <td className="py-2 px-3 font-sans font-medium text-slate-900 dark:text-slate-100 max-w-[200px] truncate">
                            {row.label}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-300">
                            {row.checkpointCount}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-300">
                            {row.lenA}/{row.lenB}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            {row.ctrA !== undefined && row.ctrB !== undefined
                              ? `${row.ctrA.toFixed(1)}% vs ${row.ctrB.toFixed(1)}%`
                              : '—'}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap text-slate-600 dark:text-slate-300">
                            {row.watchShareA !== undefined && row.watchShareB !== undefined
                              ? `${row.watchShareA.toFixed(1)}% vs ${row.watchShareB.toFixed(1)}%`
                              : '—'}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-semibold whitespace-nowrap ${
                              row.absLiftPp === null
                                ? 'text-slate-400'
                                : row.absLiftPp > 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : row.absLiftPp < 0
                                    ? 'text-indigo-600 dark:text-indigo-400'
                                    : 'text-slate-500'
                            }`}
                          >
                            {row.absLiftPp !== null
                              ? `${row.absLiftPp >= 0 ? '+' : ''}${row.absLiftPp.toFixed(2)} pp`
                              : '—'}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            {row.pValue !== null ? (
                              <span
                                className={
                                  row.significant05
                                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                    : 'text-slate-500'
                                }
                              >
                                {row.pValue < 0.0001 ? '<0.0001' : row.pValue.toFixed(3)}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-2 px-3 text-right">
                            {row.effectiveWinner ? (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                {row.effectiveWinner === 'tie' ? 'Tie' : `Var ${row.effectiveWinner}`}
                              </span>
                            ) : (
                              <span className="text-slate-400">Pending</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Sample Size Calculator */}
      {calcOpen && (
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <div className="font-semibold text-slate-800 dark:text-slate-200">
            A/B CTR Sample Size Estimator (Two-Sided Z-Test)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="block">
              <span className="text-slate-600 dark:text-slate-400">Baseline CTR (%)</span>
              <input
                type="number"
                min={0.1}
                max={95}
                step={0.1}
                value={baselineCtr}
                onChange={(e) => setBaselineCtr(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 dark:text-slate-400">Min Relative Lift (%)</span>
              <input
                type="number"
                min={1}
                max={500}
                step={1}
                value={relLiftPct}
                onChange={(e) => setRelLiftPct(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 dark:text-slate-400">Confidence</span>
              <select
                value={confidence}
                onChange={(e) => setConfidence(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                <option value="0.9">90%</option>
                <option value="0.95">95%</option>
                <option value="0.99">99%</option>
              </select>
            </label>
            <label className="block">
              <span className="text-slate-600 dark:text-slate-400">Power</span>
              <select
                value={power}
                onChange={(e) => setPower(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                <option value="0.8">80%</option>
                <option value="0.9">90%</option>
                <option value="0.95">95%</option>
              </select>
            </label>
          </div>
          {sampleSize ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800 font-mono tabular-nums">
              <span className="text-slate-600 dark:text-slate-300">
                Target CTR: <strong>{sampleSize.targetCtrPct.toFixed(2)}%</strong> (vs{' '}
                {sampleSize.baselineCtrPct.toFixed(2)}%)
              </span>
              <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                {sampleSize.perVariantImpressions.toLocaleString()} impressions / variant (
                {sampleSize.totalImpressions.toLocaleString()} total)
              </span>
            </div>
          ) : (
            <p className="text-slate-500">Enter a positive baseline CTR and minimum relative lift.</p>
          )}
        </div>
      )}

      {/* Create New Experiment Form */}
      {formOpen && (
        <form
          onSubmit={handleCreate}
          className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 block">
              <span className="text-slate-600 dark:text-slate-400">Experiment Label</span>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g., Video #42 — Question vs Number Hook"
                className="mt-1 w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 dark:text-slate-400">Start Date</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-400">Variant A</span>
                {variations.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) setVariantA(e.target.value);
                    }}
                    aria-label="Pick Variant A from saved variations"
                    className="px-2 py-0.5 text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-600 dark:text-slate-300 max-w-[180px] cursor-pointer"
                  >
                    <option value="">Fill from variations…</option>
                    {variations.map((v) => (
                      <option key={v.id} value={v.title}>
                        {v.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <input
                type="text"
                required
                value={variantA}
                onChange={(e) => setVariantA(e.target.value)}
                placeholder="First title variant..."
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-400">Variant B</span>
                {variations.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) setVariantB(e.target.value);
                    }}
                    aria-label="Pick Variant B from saved variations"
                    className="px-2 py-0.5 text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-600 dark:text-slate-300 max-w-[180px] cursor-pointer"
                  >
                    <option value="">Fill from variations…</option>
                    {variations.map((v) => (
                      <option key={v.id} value={v.title}>
                        {v.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <input
                type="text"
                required
                value={variantB}
                onChange={(e) => setVariantB(e.target.value)}
                placeholder="Second title variant..."
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-white dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Initial Check-In Metrics (Optional)
              </span>
              <input
                type="text"
                value={initLabel}
                onChange={(e) => setInitLabel(e.target.value)}
                placeholder="Label (e.g. Launch, 24h)"
                className="w-32 px-2 py-1 text-[11px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 font-mono text-[11px]">
              <label className="block">
                <span className="text-slate-500">Views A</span>
                <input
                  type="number"
                  min={0}
                  value={initViewsA}
                  onChange={(e) => setInitViewsA(e.target.value)}
                  placeholder="—"
                  className="mt-0.5 w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                />
              </label>
              <label className="block">
                <span className="text-slate-500">Views B</span>
                <input
                  type="number"
                  min={0}
                  value={initViewsB}
                  onChange={(e) => setInitViewsB(e.target.value)}
                  placeholder="—"
                  className="mt-0.5 w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                />
              </label>
              <label className="block">
                <span className="text-slate-500">CTR A %</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  value={initCtrA}
                  onChange={(e) => setInitCtrA(e.target.value)}
                  placeholder="—"
                  className="mt-0.5 w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                />
              </label>
              <label className="block">
                <span className="text-slate-500">CTR B %</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  value={initCtrB}
                  onChange={(e) => setInitCtrB(e.target.value)}
                  placeholder="—"
                  className="mt-0.5 w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                />
              </label>
              <label className="block">
                <span className="text-slate-500">Watch A %</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  value={initWatchA}
                  onChange={(e) => setInitWatchA(e.target.value)}
                  placeholder="—"
                  className="mt-0.5 w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                />
              </label>
              <label className="block">
                <span className="text-slate-500">Watch B %</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  value={initWatchB}
                  onChange={(e) => setInitWatchB(e.target.value)}
                  placeholder="—"
                  className="mt-0.5 w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                />
              </label>
            </div>
          </div>

          <label className="block">
            <span className="text-slate-600 dark:text-slate-400">Notes (optional)</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Thumbnail pairing, traffic source, hypothesis..."
              className="mt-1 w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </label>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-3 py-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!variantA.trim() || !variantB.trim()}
              className="px-3.5 py-1.5 font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-40 cursor-pointer"
            >
              Save Experiment
            </button>
          </div>
        </form>
      )}

      {/* Experiment Cards */}
      {experiments.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
          No A/B experiments logged yet. Record live YouTube Test &amp; Compare pairs and track
          multi-day CTR or Watch Time Share check-ins over time.
        </p>
      ) : filteredExperiments.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
          No experiments match this filter.
        </p>
      ) : (
        <div className="space-y-4">
          {filteredExperiments.map((exp) => {
            const timeline = buildExperimentTimeline(exp);
            const sig =
              exp.viewsA !== undefined &&
              exp.viewsB !== undefined &&
              exp.ctrA !== undefined &&
              exp.ctrB !== undefined
                ? testAbCtrSignificance(exp.viewsA, exp.ctrA, exp.viewsB, exp.ctrB)
                : null;
            const checkInForm = checkInForms[exp.id];
            const isCheckInOpen = activeCheckInId === exp.id;
            const isTimelineExpanded =
              expandedTimelines[exp.id] ?? timeline.length >= 2;

            return (
              <div
                key={exp.id}
                id={`ab-card-${exp.id}`}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-3 text-xs"
              >
                {/* Card Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {exp.label}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {exp.startDate}
                      {exp.endDate ? ` → ${exp.endDate}` : ''}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase ${
                        exp.status === 'completed'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                          : 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                      }`}
                    >
                      {exp.status}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {timeline.length} check-in{timeline.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleCheckInForm(exp)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-md hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer"
                    >
                      <Clock className="w-3 h-3" />
                      {isCheckInOpen ? 'Close Check-In' : '+ Log Check-In'}
                    </button>

                    {sig?.significant05 && !exp.winner && sig.leader !== 'tie' && (
                      <button
                        type="button"
                        onClick={() => {
                          updateEntry(exp.id, {
                            winner: sig.leader,
                            status: 'completed',
                            endDate: new Date().toISOString().slice(0, 10),
                          });
                          onNotify(
                            `Marked Variant ${sig.leader} as winner`,
                            `${exp.label} completed`,
                          );
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-md hover:bg-emerald-100 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        Apply Winner ({sig.leader})
                      </button>
                    )}

                    <select
                      value={exp.status}
                      onChange={(e) => {
                        const nextStatus = e.target.value as 'running' | 'completed';
                        updateEntry(exp.id, {
                          status: nextStatus,
                          endDate:
                            nextStatus === 'completed'
                              ? exp.endDate || new Date().toISOString().slice(0, 10)
                              : undefined,
                        });
                      }}
                      aria-label="Experiment status"
                      className="px-2 py-1 text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
                    >
                      <option value="running">Running</option>
                      <option value="completed">Completed</option>
                    </select>
                    <select
                      value={exp.winner ?? ''}
                      onChange={(e) =>
                        updateEntry(exp.id, {
                          winner: (e.target.value || undefined) as 'A' | 'B' | 'tie' | undefined,
                        })
                      }
                      aria-label="Experiment winner"
                      className="px-2 py-1 text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
                    >
                      <option value="">No winner yet</option>
                      <option value="A">Winner: A</option>
                      <option value="B">Winner: B</option>
                      <option value="tie">Tie</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setShareModalExp(exp)}
                      title="Generate share card & export JSON"
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      <Share2 className="w-3 h-3 text-indigo-500" />
                      <span>Share</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeEntry(exp.id)}
                      aria-label="Delete experiment"
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Variant A vs B Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(
                    [
                      {
                        key: 'A',
                        title: exp.variantA,
                        views: exp.viewsA,
                        ctr: exp.ctrA,
                        watchShare: exp.watchShareA,
                      },
                      {
                        key: 'B',
                        title: exp.variantB,
                        views: exp.viewsB,
                        ctr: exp.ctrB,
                        watchShare: exp.watchShareB,
                      },
                    ] as const
                  ).map((variant) => {
                    const isWinner = exp.winner === variant.key;
                    return (
                      <div
                        key={variant.key}
                        className={`p-3 rounded-lg border space-y-2 ${
                          isWinner
                            ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20'
                            : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onLoadDraft(variant.title);
                              onNotify(`Loaded Variant ${variant.key} into editor`);
                            }}
                            className="text-left font-medium text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1 mr-1.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {isWinner && <Trophy className="w-2.5 h-2.5 text-emerald-500" />}
                              {variant.key}
                            </span>
                            {variant.title}
                          </button>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            {[...variant.title.trim()].length} ch
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                          <label className="flex items-center gap-1 text-slate-500">
                            Views:
                            <input
                              type="number"
                              min={0}
                              value={variant.views ?? ''}
                              onChange={(e) => {
                                const val =
                                  e.target.value === '' ? undefined : Number(e.target.value);
                                updateEntry(
                                  exp.id,
                                  variant.key === 'A' ? { viewsA: val } : { viewsB: val },
                                );
                              }}
                              placeholder="—"
                              className="w-20 px-1.5 py-0.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                            />
                          </label>
                          <label className="flex items-center gap-1 text-slate-500">
                            CTR%:
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={0.1}
                              value={variant.ctr ?? ''}
                              onChange={(e) => {
                                const val =
                                  e.target.value === '' ? undefined : Number(e.target.value);
                                updateEntry(
                                  exp.id,
                                  variant.key === 'A' ? { ctrA: val } : { ctrB: val },
                                );
                              }}
                              placeholder="—"
                              className="w-16 px-1.5 py-0.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                            />
                          </label>
                          <label className="flex items-center gap-1 text-slate-500">
                            Watch%:
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={0.1}
                              value={variant.watchShare ?? ''}
                              onChange={(e) => {
                                const val =
                                  e.target.value === '' ? undefined : Number(e.target.value);
                                updateEntry(
                                  exp.id,
                                  variant.key === 'A' ? { watchShareA: val } : { watchShareB: val },
                                );
                              }}
                              placeholder="—"
                              className="w-16 px-1.5 py-0.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Inline Longitudinal Check-In Form */}
                {isCheckInOpen && checkInForm && (
                  <form
                    onSubmit={(e) => handleSaveCheckIn(e, exp)}
                    className="p-3.5 rounded-lg bg-white dark:bg-slate-950/60 border border-indigo-200 dark:border-indigo-900/70 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                        Record Time-Series Check-In
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {['24h', 'Day 3', 'Day 7', 'Day 14', 'Final'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => updateCheckInField(exp.id, 'label', preset)}
                            className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                              checkInForm.label === preset
                                ? 'bg-indigo-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <label className="block">
                        <span className="text-slate-500 text-[11px]">Check-In Date</span>
                        <input
                          type="date"
                          required
                          value={checkInForm.recordedAt}
                          onChange={(e) => updateCheckInField(exp.id, 'recordedAt', e.target.value)}
                          className="mt-0.5 w-full px-2 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                        />
                      </label>
                      <label className="block">
                        <span className="text-slate-500 text-[11px]">Milestone Label</span>
                        <input
                          type="text"
                          value={checkInForm.label}
                          onChange={(e) => updateCheckInField(exp.id, 'label', e.target.value)}
                          placeholder="e.g., Day 3"
                          className="mt-0.5 w-full px-2 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                        />
                      </label>
                      <label className="sm:col-span-2 block">
                        <span className="text-slate-500 text-[11px]">Check-In Note (optional)</span>
                        <input
                          type="text"
                          value={checkInForm.note}
                          onChange={(e) => updateCheckInField(exp.id, 'note', e.target.value)}
                          placeholder="e.g., Browse traffic spiked after Day 2"
                          className="mt-0.5 w-full px-2 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 font-mono text-[11px]">
                      <label className="block">
                        <span className="text-slate-500">Views A</span>
                        <input
                          type="number"
                          min={0}
                          value={checkInForm.viewsA}
                          onChange={(e) => updateCheckInField(exp.id, 'viewsA', e.target.value)}
                          placeholder="—"
                          className="mt-0.5 w-full px-2 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                        />
                      </label>
                      <label className="block">
                        <span className="text-slate-500">Views B</span>
                        <input
                          type="number"
                          min={0}
                          value={checkInForm.viewsB}
                          onChange={(e) => updateCheckInField(exp.id, 'viewsB', e.target.value)}
                          placeholder="—"
                          className="mt-0.5 w-full px-2 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                        />
                      </label>
                      <label className="block">
                        <span className="text-slate-500">CTR A %</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.1}
                          value={checkInForm.ctrA}
                          onChange={(e) => updateCheckInField(exp.id, 'ctrA', e.target.value)}
                          placeholder="—"
                          className="mt-0.5 w-full px-2 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                        />
                      </label>
                      <label className="block">
                        <span className="text-slate-500">CTR B %</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.1}
                          value={checkInForm.ctrB}
                          onChange={(e) => updateCheckInField(exp.id, 'ctrB', e.target.value)}
                          placeholder="—"
                          className="mt-0.5 w-full px-2 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                        />
                      </label>
                      <label className="block">
                        <span className="text-slate-500">Watch A %</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.1}
                          value={checkInForm.watchShareA}
                          onChange={(e) =>
                            updateCheckInField(exp.id, 'watchShareA', e.target.value)
                          }
                          placeholder="—"
                          className="mt-0.5 w-full px-2 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                        />
                      </label>
                      <label className="block">
                        <span className="text-slate-500">Watch B %</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.1}
                          value={checkInForm.watchShareB}
                          onChange={(e) =>
                            updateCheckInField(exp.id, 'watchShareB', e.target.value)
                          }
                          placeholder="—"
                          className="mt-0.5 w-full px-2 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                        />
                      </label>
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveCheckInId(null)}
                        className="px-2.5 py-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-3 py-1 font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-md cursor-pointer"
                      >
                        Save Check-In
                      </button>
                    </div>
                  </form>
                )}

                {/* Significance Verdict */}
                {sig && (
                  <div
                    className={`px-3 py-2 rounded-lg border text-[11px] font-mono tabular-nums flex flex-wrap items-center justify-between gap-2 ${
                      sig.significant05
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                        : 'bg-slate-100/80 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span>{sig.verdict}</span>
                    <span>
                      z={sig.zStatistic.toFixed(2)} · 95% CI [{sig.ci95LowPp >= 0 ? '+' : ''}
                      {sig.ci95LowPp.toFixed(2)}, {sig.ci95HighPp >= 0 ? '+' : ''}
                      {sig.ci95HighPp.toFixed(2)} pp]
                    </span>
                  </div>
                )}

                {/* Timeline Toggle + Chart + Checkpoints History */}
                <div className="pt-1 space-y-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedTimelines((prev) => ({
                        ...prev,
                        [exp.id]: !isTimelineExpanded,
                      }))
                    }
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    {isTimelineExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                    {isTimelineExpanded ? 'Hide' : 'Show'} Trajectory Chart &amp; Checkpoints (
                    {timeline.length})
                  </button>

                  {isTimelineExpanded && (
                    <div className="space-y-3">
                      <AbTrajectoryChart timeline={timeline} />

                      {exp.checkpoints && exp.checkpoints.length > 0 && (
                        <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 overflow-x-auto bg-white dark:bg-slate-950/40">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead>
                              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                                <th className="py-1.5 px-2.5">Date</th>
                                <th className="py-1.5 px-2.5">Milestone</th>
                                <th className="py-1.5 px-2.5 text-right">Views (A/B)</th>
                                <th className="py-1.5 px-2.5 text-right">CTR (A/B)</th>
                                <th className="py-1.5 px-2.5 text-right">Watch (A/B)</th>
                                <th className="py-1.5 px-2.5 text-right">Lift</th>
                                <th className="py-1.5 px-2.5 text-right">p-Val</th>
                                <th className="py-1.5 px-2.5">Note</th>
                                <th className="py-1.5 px-2 text-right" />
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                              {timeline.map((pt) => (
                                <tr key={pt.id}>
                                  <td className="py-1.5 px-2.5 text-slate-500 whitespace-nowrap">
                                    {pt.recordedAt}
                                  </td>
                                  <td className="py-1.5 px-2.5 font-sans font-medium text-slate-800 dark:text-slate-200">
                                    {pt.label}
                                  </td>
                                  <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                                    {pt.viewsA !== undefined && pt.viewsB !== undefined
                                      ? `${pt.viewsA.toLocaleString()} / ${pt.viewsB.toLocaleString()}`
                                      : '—'}
                                  </td>
                                  <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                                    {pt.ctrA !== undefined && pt.ctrB !== undefined
                                      ? `${pt.ctrA.toFixed(1)}% / ${pt.ctrB.toFixed(1)}%`
                                      : '—'}
                                  </td>
                                  <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                                    {pt.watchShareA !== undefined && pt.watchShareB !== undefined
                                      ? `${pt.watchShareA.toFixed(1)}% / ${pt.watchShareB.toFixed(1)}%`
                                      : '—'}
                                  </td>
                                  <td
                                    className={`py-1.5 px-2.5 text-right whitespace-nowrap font-semibold ${
                                      pt.absLiftPp === null
                                        ? 'text-slate-400'
                                        : pt.absLiftPp >= 0
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-indigo-600 dark:text-indigo-400'
                                    }`}
                                  >
                                    {pt.absLiftPp !== null
                                      ? `${pt.absLiftPp >= 0 ? '+' : ''}${pt.absLiftPp.toFixed(2)} pp`
                                      : '—'}
                                  </td>
                                  <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                                    {pt.pValue !== null ? (
                                      <span
                                        className={
                                          pt.significant05
                                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                            : 'text-slate-500'
                                        }
                                      >
                                        {pt.pValue < 0.0001 ? '<0.0001' : pt.pValue.toFixed(3)}
                                      </span>
                                    ) : (
                                      '—'
                                    )}
                                  </td>
                                  <td className="py-1.5 px-2.5 font-sans text-slate-500 max-w-[180px] truncate">
                                    {pt.note || '—'}
                                  </td>
                                  <td className="py-1.5 px-2 text-right">
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveCheckpoint(exp, pt.id)}
                                      aria-label="Remove check-in"
                                      className="p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {exp.notes && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Note: {exp.notes}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <AbExperimentShareModal
        experiment={shareModalExp}
        isOpen={Boolean(shareModalExp)}
        onClose={() => setShareModalExp(null)}
        onNotify={onNotify}
      />
    </section>
  );
};
