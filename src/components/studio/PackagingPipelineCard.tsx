import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  FlaskConical,
  Image as ImageIcon,
  Kanban,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  AbExperimentEntry,
  PackagingPipelineItem,
  PackagingStage,
  ThumbnailDraft,
  TitleVariation,
} from '../../types/analysis';
import {
  loadAbExperiments,
  loadPipelineItems,
  loadThumbnailDrafts,
  saveAbExperiments,
  savePipelineItems,
} from '../../lib/storage';
import { analyzeReadability } from '../../lib/titleScoring';
import { ContentCalendarView } from './ContentCalendarView';

interface PackagingPipelineCardProps {
  currentDraft: string;
  activeThumbId: string | null;
  variations: TitleVariation[];
  onLoadDraft: (title: string) => void;
  onSelectThumbId?: (id: string | null) => void;
  onJumpToAbLab?: () => void;
  onNotify: (title: string, description?: string) => void;
  onCountChange?: (count: number) => void;
}

const STAGES: Array<{
  id: PackagingStage;
  label: string;
  hint: string;
  badgeCls: string;
}> = [
  {
    id: 'idea',
    label: 'Idea',
    hint: 'Topic & angle',
    badgeCls: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
  },
  {
    id: 'drafting',
    label: 'Drafting',
    hint: 'Title + thumb pairs',
    badgeCls: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300',
  },
  {
    id: 'ready',
    label: 'Ready',
    hint: 'Passed QA checks',
    badgeCls: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
  },
  {
    id: 'ab-testing',
    label: 'A/B Testing',
    hint: 'Live experiment',
    badgeCls: 'bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300',
  },
  {
    id: 'published',
    label: 'Published',
    hint: 'Shipped & archived',
    badgeCls: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300',
  },
];

export const PackagingPipelineCard: React.FC<PackagingPipelineCardProps> = ({
  currentDraft,
  activeThumbId,
  variations,
  onLoadDraft,
  onSelectThumbId,
  onJumpToAbLab,
  onNotify,
  onCountChange,
}) => {
  const [items, setItems] = useState<PackagingPipelineItem[]>(() => loadPipelineItems());
  const [thumbs, setThumbs] = useState<ThumbnailDraft[]>(() => loadThumbnailDrafts());
  const [showAddForm, setShowAddForm] = useState(false);
  const [stageFilter, setStageFilter] = useState<'all' | PackagingStage>('all');
  const [viewMode, setViewMode] = useState<'board' | 'calendar'>('board');

  const [topic, setTopic] = useState('');
  const [titleDraft, setTitleDraft] = useState('');
  const [altTitleDraft, setAltTitleDraft] = useState('');
  const [targetSlot, setTargetSlot] = useState('');
  const [selectedThumb, setSelectedThumb] = useState<string>(activeThumbId ?? '');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    const syncPipeline = () => setItems(loadPipelineItems());
    const syncThumbs = () => setThumbs(loadThumbnailDrafts());
    window.addEventListener('ta-pipeline-updated', syncPipeline);
    window.addEventListener('ta-thumbnails-updated', syncThumbs);
    return () => {
      window.removeEventListener('ta-pipeline-updated', syncPipeline);
      window.removeEventListener('ta-thumbnails-updated', syncThumbs);
    };
  }, []);

  useEffect(() => {
    onCountChange?.(items.length);
  }, [items.length, onCountChange]);

  const persist = (next: PackagingPipelineItem[]) => {
    setItems(next);
    savePipelineItems(next);
  };

  const activeThumbObj = useMemo(
    () => thumbs.find((t) => t.id === activeThumbId) ?? null,
    [thumbs, activeThumbId],
  );

  const handleQuickCaptureDraft = () => {
    const cleanTitle = currentDraft.trim();
    if (!cleanTitle) {
      onNotify('Enter a draft title first');
      return;
    }
    const now = new Date().toISOString();
    const altCandidate =
      variations.find((v) => v.title.trim().toLowerCase() !== cleanTitle.toLowerCase())?.title ??
      undefined;
    const readability = analyzeReadability(cleanTitle);

    const newItem: PackagingPipelineItem = {
      id: `pipe-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      topic: cleanTitle.split(/\s+/).slice(0, 4).join(' '),
      titleDraft: cleanTitle,
      altTitleDraft: altCandidate,
      thumbnailId: activeThumbObj?.id,
      thumbnailName: activeThumbObj?.name,
      stage: 'drafting',
      readabilityScore: readability.score,
      createdAt: now,
      updatedAt: now,
    };

    persist([newItem, ...items]);
    onNotify(
      'Added package to pipeline',
      activeThumbObj
        ? `Paired with thumbnail "${activeThumbObj.name}"`
        : 'Stage set to Drafting',
    );
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = titleDraft.trim() || currentDraft.trim();
    const cleanTopic = topic.trim() || cleanTitle.split(/\s+/).slice(0, 4).join(' ');
    if (!cleanTitle && !cleanTopic) return;

    const thumbObj = thumbs.find((t) => t.id === selectedThumb) ?? null;
    const now = new Date().toISOString();
    const readability = cleanTitle ? analyzeReadability(cleanTitle) : null;

    const newItem: PackagingPipelineItem = {
      id: `pipe-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      topic: cleanTopic,
      titleDraft: cleanTitle || cleanTopic,
      altTitleDraft: altTitleDraft.trim() || undefined,
      thumbnailId: thumbObj?.id,
      thumbnailName: thumbObj?.name,
      targetSlot: targetSlot.trim() || undefined,
      stage: cleanTitle ? 'drafting' : 'idea',
      readabilityScore: readability?.score,
      notes: notes.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };

    persist([newItem, ...items]);
    setTopic('');
    setTitleDraft('');
    setAltTitleDraft('');
    setTargetSlot('');
    setNotes('');
    setShowAddForm(false);
    onNotify('Created packaging card', newItem.topic);
  };

  const handleMoveStage = (id: string, nextStage: PackagingStage) => {
    const now = new Date().toISOString();
    persist(
      items.map((item) =>
        item.id === id ? { ...item, stage: nextStage, updatedAt: now } : item,
      ),
    );
  };

  const handleStepStage = (item: PackagingPipelineItem, direction: -1 | 1) => {
    const idx = STAGES.findIndex((s) => s.id === item.stage);
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= STAGES.length) return;
    handleMoveStage(item.id, STAGES[nextIdx].id);
  };

  const handleLaunchAbTest = (item: PackagingPipelineItem) => {
    if (item.abExperimentId) {
      onJumpToAbLab?.();
      return;
    }
    const existing = loadAbExperiments();
    const now = new Date().toISOString();
    const expId = `ab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const variantB =
      item.altTitleDraft?.trim() ||
      variations.find((v) => v.title.trim().toLowerCase() !== item.titleDraft.trim().toLowerCase())
        ?.title ||
      `${item.titleDraft} (Shorter Hook)`;

    const newExperiment: AbExperimentEntry = {
      id: expId,
      label: item.topic,
      variantA: item.titleDraft,
      variantB,
      startDate: now.slice(0, 10),
      status: 'running',
      notes: item.targetSlot ? `Scheduled slot: ${item.targetSlot}` : undefined,
      checkpoints: [],
      createdAt: now,
      updatedAt: now,
    };

    saveAbExperiments([newExperiment, ...existing]);
    persist(
      items.map((p) =>
        p.id === item.id
          ? { ...p, stage: 'ab-testing', abExperimentId: expId, updatedAt: now }
          : p,
      ),
    );
    onNotify('Launched Live A/B Test', `Created experiment for "${item.topic}"`);
    onJumpToAbLab?.();
  };

  const handleDelete = (id: string) => {
    persist(items.filter((i) => i.id !== id));
    onNotify('Removed item from pipeline');
  };

  const countsByStage = useMemo(() => {
    const map: Record<PackagingStage, number> = {
      idea: 0,
      drafting: 0,
      ready: 0,
      'ab-testing': 0,
      published: 0,
    };
    for (const item of items) {
      map[item.stage]++;
    }
    return map;
  }, [items]);

  const visibleStages = stageFilter === 'all' ? STAGES : STAGES.filter((s) => s.id === stageFilter);

  return (
    <section className="surface-card rounded-xl p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-start gap-2.5">
          <Kanban className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-1 shrink-0" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Video Packaging Pipeline
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Move video concepts from idea and title/thumbnail drafting through QA readiness into live A/B tests.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                viewMode === 'board'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                viewMode === 'calendar'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Calendar
            </button>
          </div>

          <button
            type="button"
            disabled={!currentDraft.trim()}
            onClick={handleQuickCaptureDraft}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Save Current Draft{activeThumbObj ? ' + Thumb' : ''}
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            {showAddForm ? 'Close Form' : 'New Idea Card'}
          </button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleCreateCustom}
          className="rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <label className="block space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Video Topic / Slug</span>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Postgres indexing deep dive"
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Target Publish Slot</span>
              <input
                type="text"
                value={targetSlot}
                onChange={(e) => setTargetSlot(e.target.value)}
                placeholder="e.g. Thu 15:00 UTC"
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Primary Title Draft (Variant A)</span>
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                placeholder={currentDraft || 'How to speed up SQL queries 10x'}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Alt Title (Variant B for A/B)</span>
              <input
                type="text"
                value={altTitleDraft}
                onChange={(e) => setAltTitleDraft(e.target.value)}
                placeholder="Optional alternative title angle"
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Attach Thumbnail Draft</span>
              <select
                value={selectedThumb}
                onChange={(e) => setSelectedThumb(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="">None attached</option>
                {thumbs.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.overlayText || 'no overlay'})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Packaging Notes</span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Angle, hook target, or thumbnail contrast cue"
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
            >
              Add to Pipeline
            </button>
          </div>
        </form>
      )}

      {viewMode === 'calendar' ? (
        <ContentCalendarView
          items={items}
          onUpdateItem={(updated) => {
            persist(items.map((i) => (i.id === updated.id ? updated : i)));
          }}
          onDeleteItem={handleDelete}
          onLoadDraft={onLoadDraft}
          onJumpToAbLab={onJumpToAbLab}
          onNotify={onNotify}
        />
      ) : (
        <>
          {/* Stage Filter Strip */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStageFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                stageFilter === 'all'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              All Stages ({items.length})
            </button>
            {STAGES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStageFilter(s.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  stageFilter === s.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {s.label} ({countsByStage[s.id]})
              </button>
            ))}
          </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
          Your packaging pipeline is empty. Click{' '}
          <span className="font-semibold text-indigo-600 dark:text-indigo-400">
            Save Current Draft
          </span>{' '}
          to track the active title and thumbnail from idea through live A/B testing.
        </div>
      ) : (
        <div
          className={`grid gap-3 ${
            visibleStages.length === 1
              ? 'grid-cols-1'
              : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-5'
          }`}
        >
          {visibleStages.map((stage) => {
            const stageItems = items.filter((item) => item.stage === stage.id);
            return (
              <div
                key={stage.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3 space-y-2.5 min-h-[160px]"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-800">
                  <div>
                    <span
                      className={`inline-block px-2 py-0.5 text-[10px] font-semibold rounded ${stage.badgeCls}`}
                    >
                      {stage.label}
                    </span>
                    <p className="text-[10px] text-slate-400 mt-0.5">{stage.hint}</p>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-semibold text-slate-500 dark:text-slate-400">
                    {stageItems.length}
                  </span>
                </div>

                {stageItems.length === 0 ? (
                  <p className="text-[11px] text-slate-400 py-4 text-center">No items</p>
                ) : (
                  <div className="space-y-2.5">
                    {stageItems.map((item) => {
                      const stageIdx = STAGES.findIndex((s) => s.id === item.stage);
                      return (
                        <div
                          key={item.id}
                          className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0d1324] p-3 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400 truncate">
                              {item.topic}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              aria-label={`Remove ${item.topic}`}
                              className="text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              onLoadDraft(item.titleDraft);
                              if (item.thumbnailId && onSelectThumbId) {
                                onSelectThumbId(item.thumbnailId);
                              }
                              onNotify('Loaded pipeline draft', item.titleDraft);
                            }}
                            className="text-left text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 leading-snug cursor-pointer block w-full"
                          >
                            {item.titleDraft}
                          </button>

                          {item.altTitleDraft && (
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              Alt B: {item.altTitleDraft}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                            {typeof item.readabilityScore === 'number' && (
                              <span>Read {item.readabilityScore}/100</span>
                            )}
                            {item.thumbnailName && (
                              <span className="inline-flex items-center gap-1 truncate max-w-[120px]">
                                <ImageIcon className="w-2.5 h-2.5 shrink-0" />
                                {item.thumbnailName}
                              </span>
                            )}
                            {item.targetSlot && (
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="w-2.5 h-2.5 shrink-0" />
                                {item.targetSlot}
                              </span>
                            )}
                          </div>

                          <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={stageIdx <= 0}
                                onClick={() => handleStepStage(item, -1)}
                                title="Move back one stage"
                                aria-label="Move back one stage"
                                className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowLeft className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={stageIdx >= STAGES.length - 1}
                                onClick={() => handleStepStage(item, 1)}
                                title="Advance stage"
                                aria-label="Advance stage"
                                className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleLaunchAbTest(item)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 hover:bg-violet-100 dark:hover:bg-violet-900/60 cursor-pointer whitespace-nowrap"
                            >
                              <FlaskConical className="w-2.5 h-2.5" />
                              {item.abExperimentId ? 'View A/B' : 'Start A/B'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  )}
</section>
);
};
