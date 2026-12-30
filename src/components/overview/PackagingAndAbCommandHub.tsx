import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Clock,
  FlaskConical,
  Image as ImageIcon,
  Kanban,
  Palette,
} from 'lucide-react';
import {
  AbExperimentEntry,
  PackagingPipelineItem,
  PackagingStage,
  PageId,
} from '../../types/analysis';
import {
  loadAbExperiments,
  loadPipelineItems,
} from '../../lib/storage';

interface PackagingAndAbCommandHubProps {
  onNavigateToStudioTab: (
    tab: 'editor' | 'visual-lab' | 'readiness' | 'generators' | 'pipeline' | 'lab',
  ) => void;
  onSendTitleToStudio: (title: string) => void;
  onNavigate: (page: PageId) => void;
}

const STAGES: Array<{ id: PackagingStage; label: string; color: string }> = [
  { id: 'idea', label: 'Idea', color: 'bg-slate-400' },
  { id: 'drafting', label: 'Drafting', color: 'bg-indigo-500' },
  { id: 'ready', label: 'Ready', color: 'bg-emerald-500' },
  { id: 'ab-testing', label: 'In A/B', color: 'bg-violet-500' },
  { id: 'published', label: 'Published', color: 'bg-amber-500' },
];

export const PackagingAndAbCommandHub: React.FC<PackagingAndAbCommandHubProps> = ({
  onNavigateToStudioTab,
  onSendTitleToStudio,
}) => {
  const [pipelineItems, setPipelineItems] = useState<PackagingPipelineItem[]>(() =>
    loadPipelineItems(),
  );
  const [experiments, setExperiments] = useState<AbExperimentEntry[]>(() =>
    loadAbExperiments(),
  );

  useEffect(() => {
    const handleUpdate = () => {
      setPipelineItems(loadPipelineItems());
      setExperiments(loadAbExperiments());
    };
    window.addEventListener('ta-pipeline-updated', handleUpdate);
    window.addEventListener('ta-ab-updated', handleUpdate);
    return () => {
      window.removeEventListener('ta-pipeline-updated', handleUpdate);
      window.removeEventListener('ta-ab-updated', handleUpdate);
    };
  }, []);

  const countsByStage = useMemo(() => {
    const map: Record<PackagingStage, number> = {
      idea: 0,
      drafting: 0,
      ready: 0,
      'ab-testing': 0,
      published: 0,
    };
    for (const item of pipelineItems) {
      map[item.stage]++;
    }
    return map;
  }, [pipelineItems]);

  const runningExperiments = useMemo(() => {
    return experiments.filter((e) => e.status === 'running');
  }, [experiments]);

  const nextScheduledItem = useMemo(() => {
    const scheduled = pipelineItems
      .filter((i) => i.targetSlot)
      .sort((a, b) => (a.targetSlot! > b.targetSlot! ? 1 : -1));
    if (scheduled.length > 0) return scheduled[0];
    return pipelineItems.find((i) => i.stage === 'ready' || i.stage === 'drafting') ?? null;
  }, [pipelineItems]);

  return (
    <section className="surface-card rounded-xl p-5 sm:p-6 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/12 flex items-center justify-center shrink-0">
            <Kanban className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Active Packaging &amp; Live Experiments Hub
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Track concepts through drafting, thumbnail generation, publishing slots, and live A/B tests.
            </p>
          </div>
        </div>

        {/* Quick Action Navigation Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateToStudioTab('pipeline')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors"
          >
            <Kanban className="w-3.5 h-3.5 text-indigo-500" />
            <span>Pipeline Board</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateToStudioTab('visual-lab')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors"
          >
            <Palette className="w-3.5 h-3.5 text-emerald-500" />
            <span>Thumbnail Studio</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateToStudioTab('lab')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/60 border border-violet-200 dark:border-violet-800 hover:bg-violet-100 dark:hover:bg-violet-900/60 cursor-pointer transition-colors"
          >
            <FlaskConical className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
            <span>A/B Lab ({runningExperiments.length} running)</span>
          </button>
        </div>
      </div>

      {/* Grid of Command Widgets */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Widget 1: Pipeline Stage Flow */}
        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-200/60 dark:border-slate-800">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Packaging Pipeline Stages
              </span>
              <span className="font-mono text-slate-500">
                {pipelineItems.length} total card{pipelineItems.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5 text-center mt-3">
              {STAGES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onNavigateToStudioTab('pipeline')}
                  className="p-2 rounded-lg bg-white dark:bg-[#0d1324] border border-slate-200/80 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 transition-all cursor-pointer text-left sm:text-center"
                >
                  <div className="flex items-center justify-center gap-1">
                    <span className={`w-1.5 h-1.5 rounded-full ${s.color}`} />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {s.label}
                    </span>
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                    {countsByStage[s.id]}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateToStudioTab('pipeline')}
            className="w-full mt-3 py-1.5 px-3 rounded-lg text-xs font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-900/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>Manage Board &amp; Calendar</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Widget 2: Running A/B Tests */}
        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-200/60 dark:border-slate-800">
              <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5 text-violet-500" />
                Live A/B Title Tests
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-100 dark:bg-violet-950/80 text-violet-700 dark:text-violet-300">
                {runningExperiments.length} Active
              </span>
            </div>

            {runningExperiments.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No active tests running right now. Launch one to compare CTR and watch-time lift!
              </div>
            ) : (
              <div className="space-y-2 mt-2.5 max-h-[110px] overflow-y-auto pr-1">
                {runningExperiments.slice(0, 2).map((exp) => (
                  <div
                    key={exp.id}
                    className="p-2 rounded-lg bg-white dark:bg-[#0d1324] border border-slate-200/80 dark:border-slate-800 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                      <span className="truncate">{exp.label}</span>
                      <span className="text-[10px] font-mono text-violet-600 dark:text-violet-400 shrink-0 ml-2">
                        {(exp.checkpoints ?? []).length} check-ins
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      A: {exp.variantA}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      B: {exp.variantB}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigateToStudioTab('lab')}
            className="w-full mt-3 py-1.5 px-3 rounded-lg text-xs font-medium text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/50 border border-violet-200/80 dark:border-violet-900/60 hover:bg-violet-100 dark:hover:bg-violet-900/50 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>Open A/B Experiment Tracker</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Widget 3: Next Scheduled Release / Ready Package */}
        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-200/60 dark:border-slate-800">
              <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-emerald-500" />
                Target Publish Slot
              </span>
              <span className="text-[10px] font-mono text-slate-500">
                {nextScheduledItem?.targetSlot ? 'Scheduled' : 'Next in Queue'}
              </span>
            </div>

            {nextScheduledItem ? (
              <div className="mt-2.5 p-2.5 rounded-lg bg-white dark:bg-[#0d1324] border border-slate-200/80 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400 uppercase text-[10px] tracking-wide truncate">
                    {nextScheduledItem.topic}
                  </span>
                  {nextScheduledItem.targetSlot && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                      <Clock className="w-2.5 h-2.5" />
                      {nextScheduledItem.targetSlot}
                    </span>
                  )}
                </div>
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                  {nextScheduledItem.titleDraft}
                </p>
                <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500">
                  {nextScheduledItem.thumbnailName && (
                    <span className="inline-flex items-center gap-1 truncate max-w-[150px]">
                      <ImageIcon className="w-2.5 h-2.5" />
                      {nextScheduledItem.thumbnailName}
                    </span>
                  )}
                  {typeof nextScheduledItem.readabilityScore === 'number' && (
                    <span>Score: {nextScheduledItem.readabilityScore}/100</span>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No videos currently queued or scheduled in pipeline.
              </div>
            )}
          </div>

          <div className="flex gap-2 mt-3">
            {nextScheduledItem && (
              <button
                type="button"
                onClick={() => {
                  onSendTitleToStudio(nextScheduledItem.titleDraft);
                  onNavigateToStudioTab('editor');
                }}
                className="flex-1 py-1.5 px-2.5 rounded-lg text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 text-center cursor-pointer"
              >
                Draft in Studio
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateToStudioTab('visual-lab')}
              className="flex-1 py-1.5 px-2.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-center cursor-pointer"
            >
              Visual Lab
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
