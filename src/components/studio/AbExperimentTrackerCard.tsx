import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, FlaskConical, Plus, Trash2, Trophy } from 'lucide-react';
import { AbExperimentEntry } from '../../types/analysis';
import { loadAbExperiments, saveAbExperiments } from '../../lib/storage';
import {
  calculateAbSampleSize,
  testAbCtrSignificance,
} from '../../lib/abSignificance';

interface AbExperimentTrackerCardProps {
  currentDraft: string;
  onLoadDraft: (title: string) => void;
  onNotify: (title: string, description?: string) => void;
}

export const AbExperimentTrackerCard: React.FC<AbExperimentTrackerCardProps> = ({
  currentDraft,
  onLoadDraft,
  onNotify,
}) => {
  const [experiments, setExperiments] = useState<AbExperimentEntry[]>(() => loadAbExperiments());
  const [formOpen, setFormOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [variantA, setVariantA] = useState('');
  const [variantB, setVariantB] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [calcOpen, setCalcOpen] = useState(false);
  const [baselineCtr, setBaselineCtr] = useState('5.0');
  const [relLiftPct, setRelLiftPct] = useState('15');
  const [confidence, setConfidence] = useState('0.95');
  const [power, setPower] = useState('0.8');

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

  useEffect(() => {
    saveAbExperiments(experiments);
  }, [experiments]);

  const handleOpenNew = () => {
    if (!formOpen && !variantA && currentDraft.trim()) {
      setVariantA(currentDraft.trim());
    }
    setFormOpen((v) => !v);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const a = variantA.trim();
    const b = variantB.trim();
    if (!a || !b) return;
    const now = new Date().toISOString();
    const entry: AbExperimentEntry = {
      id: `ab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label: label.trim() || `Experiment #${experiments.length + 1}`,
      variantA: a,
      variantB: b,
      startDate: startDate || now.slice(0, 10),
      status: 'running',
      notes: notes.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    setExperiments((prev) => [entry, ...prev]);
    setLabel('');
    setVariantA('');
    setVariantB('');
    setNotes('');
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

  const runningCount = experiments.filter((e) => e.status === 'running').length;
  const completedCount = experiments.filter((e) => e.status === 'completed').length;

  return (
    <section className="surface-card rounded-xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2">
          <FlaskConical className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Live A/B Title Experiment Log
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Track real-world title tests, views, CTR, and winners (saved locally in browser).
              {experiments.length > 0 && (
                <span className="font-mono ml-1">
                  · {runningCount} running, {completedCount} completed
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setCalcOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer"
          >
            <Calculator className="w-3.5 h-3.5" />
            Sample Size Calculator
          </button>
          <button
            type="button"
            onClick={handleOpenNew}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {formOpen ? 'Close Form' : 'Log Experiment'}
          </button>
        </div>
      </div>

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
            <label className="block">
              <span className="text-slate-600 dark:text-slate-400">Variant A</span>
              <input
                type="text"
                required
                value={variantA}
                onChange={(e) => setVariantA(e.target.value)}
                placeholder="First title variant..."
                className="mt-1 w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 dark:text-slate-400">Variant B</span>
              <input
                type="text"
                required
                value={variantB}
                onChange={(e) => setVariantB(e.target.value)}
                placeholder="Second title variant..."
                className="mt-1 w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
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

      {experiments.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
          No A/B experiments logged yet. Record live YouTube Test &amp; Compare pairs to remember
          which framing hooks won.
        </p>
      ) : (
        <div className="space-y-3">
          {experiments.map((exp) => (
            <div
              key={exp.id}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {exp.label}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">{exp.startDate}</span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase ${
                      exp.status === 'completed'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                    }`}
                  >
                    {exp.status}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={exp.status}
                    onChange={(e) =>
                      updateEntry(exp.id, {
                        status: e.target.value as 'running' | 'completed',
                      })
                    }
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
                    onClick={() => removeEntry(exp.id)}
                    aria-label="Delete experiment"
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(
                  [
                    { key: 'A', title: exp.variantA, views: exp.viewsA, ctr: exp.ctrA },
                    { key: 'B', title: exp.variantB, views: exp.viewsB, ctr: exp.ctrB },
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
                      </div>

                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                        <label className="flex items-center gap-1 text-slate-500">
                          Views:
                          <input
                            type="number"
                            min={0}
                            value={variant.views ?? ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? undefined : Number(e.target.value);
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
                              const val = e.target.value === '' ? undefined : Number(e.target.value);
                              updateEntry(
                                exp.id,
                                variant.key === 'A' ? { ctrA: val } : { ctrB: val },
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

              {(() => {
                const sig =
                  exp.viewsA !== undefined &&
                  exp.viewsB !== undefined &&
                  exp.ctrA !== undefined &&
                  exp.ctrB !== undefined
                    ? testAbCtrSignificance(exp.viewsA, exp.ctrA, exp.viewsB, exp.ctrB)
                    : null;
                if (!sig) return null;
                return (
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
                );
              })()}

              {exp.notes && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Note: {exp.notes}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
