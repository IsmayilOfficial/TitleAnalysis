import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  Contrast,
  Eye,
  ImagePlus,
  Layers,
  Loader2,
  Sparkles,
  Trash2,
  Wand2,
  Zap,
} from 'lucide-react';
import { HookArchetypeStat } from '../../lib/contentIntelligence';
import {
  analyzeThumbnailTitleRedundancy,
  auditTitleHooksAndPowerWords,
} from '../../lib/titleHookAudit';
import { loadThumbnailDrafts, saveThumbnailDrafts } from '../../lib/storage';
import {
  ThumbnailInspectionResult,
  compressThumbnailFile,
  inspectThumbnailImage,
} from '../../lib/thumbnailInspector';
import { AiThumbnailConcept, ThumbnailDraft } from '../../types/analysis';

interface HookPowerAuditCardProps {
  draftTitle: string;
  datasetName?: string;
  topKeywords?: string[];
  datasetHooks: HookArchetypeStat[];
  activeThumbId: string | null;
  onSelectThumbId: (id: string | null) => void;
  onNotify: (title: string, description?: string) => void;
}

export const HookPowerAuditCard: React.FC<HookPowerAuditCardProps> = ({
  draftTitle,
  datasetName = 'Active Dataset',
  topKeywords = [],
  datasetHooks,
  activeThumbId,
  onSelectThumbId,
  onNotify,
}) => {
  const [thumbnailDrafts, setThumbnailDrafts] = useState<ThumbnailDraft[]>(() =>
    loadThumbnailDrafts(),
  );
  const [quickOverlayText, setQuickOverlayText] = useState('');
  const [newThumbName, setNewThumbName] = useState('');
  const [newThumbOverlay, setNewThumbOverlay] = useState('');
  const [pendingDataUrl, setPendingDataUrl] = useState<string | null>(null);

  // Thumbnail canvas readability & contrast inspection
  const [inspection, setInspection] = useState<ThumbnailInspectionResult | null>(null);
  const [inspectError, setInspectError] = useState<string | null>(null);

  // AI thumbnail concepts state
  const [concepts, setConcepts] = useState<AiThumbnailConcept[]>([]);
  const [conceptsLoading, setConceptsLoading] = useState(false);
  const [conceptsError, setConceptsError] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      setThumbnailDrafts(loadThumbnailDrafts());
    };
    window.addEventListener('ta-thumbnails-updated', sync);
    return () => window.removeEventListener('ta-thumbnails-updated', sync);
  }, []);

  const activeThumb = useMemo(
    () => thumbnailDrafts.find((d) => d.id === activeThumbId) ?? null,
    [thumbnailDrafts, activeThumbId],
  );

  const effectiveOverlayText = activeThumb ? activeThumb.overlayText : quickOverlayText;
  const inspectedImageSrc = pendingDataUrl ?? activeThumb?.dataUrl ?? null;

  useEffect(() => {
    if (!inspectedImageSrc) {
      setInspection(null);
      setInspectError(null);
      return;
    }
    let active = true;
    inspectThumbnailImage(inspectedImageSrc, effectiveOverlayText)
      .then((res) => {
        if (!active) return;
        setInspection(res);
        setInspectError(null);
      })
      .catch(() => {
        if (!active) return;
        setInspection(null);
        setInspectError('Could not inspect image pixels.');
      });
    return () => {
      active = false;
    };
  }, [inspectedImageSrc, effectiveOverlayText]);

  const hookAudit = useMemo(
    () => auditTitleHooksAndPowerWords(draftTitle, datasetHooks),
    [draftTitle, datasetHooks],
  );

  const redundancy = useMemo(
    () => analyzeThumbnailTitleRedundancy(draftTitle, effectiveOverlayText),
    [draftTitle, effectiveOverlayText],
  );

  const handleStageImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const compressedUrl = await compressThumbnailFile(file);
    setPendingDataUrl(compressedUrl);
    if (!newThumbName.trim()) {
      setNewThumbName(file.name.replace(/\.[^.]+$/, '').slice(0, 32));
    }
  };

  const handleSaveThumbnailDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingDataUrl) {
      onNotify('Upload a thumbnail image first');
      return;
    }
    const next: ThumbnailDraft = {
      id: `thumb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: newThumbName.trim() || `Thumbnail ${thumbnailDrafts.length + 1}`,
      overlayText: newThumbOverlay.trim(),
      dataUrl: pendingDataUrl,
      createdAt: new Date().toISOString(),
    };
    const updated = [next, ...thumbnailDrafts].slice(0, 12);
    saveThumbnailDrafts(updated);
    setThumbnailDrafts(updated);
    onSelectThumbId(next.id);
    setPendingDataUrl(null);
    setNewThumbName('');
    setNewThumbOverlay('');
    onNotify('Saved thumbnail draft', `"${next.name}" added for preview & A/B compare.`);
  };

  const handleUpdateActiveOverlay = (nextOverlay: string) => {
    if (!activeThumb) {
      setQuickOverlayText(nextOverlay);
      return;
    }
    const updated = thumbnailDrafts.map((d) =>
      d.id === activeThumb.id ? { ...d, overlayText: nextOverlay } : d,
    );
    saveThumbnailDrafts(updated);
    setThumbnailDrafts(updated);
  };

  const handleDeleteThumb = (id: string) => {
    const updated = thumbnailDrafts.filter((d) => d.id !== id);
    saveThumbnailDrafts(updated);
    setThumbnailDrafts(updated);
    if (activeThumbId === id) {
      onSelectThumbId(updated[0]?.id ?? null);
    }
    onNotify('Removed thumbnail draft');
  };

  const handleGenerateAiConcepts = async () => {
    const title = draftTitle.trim();
    if (!title) {
      onNotify('Enter a draft title first');
      return;
    }
    setConceptsLoading(true);
    setConceptsError(null);
    try {
      const res = await fetch('/api/thumbnail-concepts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          datasetName,
          topKeywords: topKeywords.slice(0, 8),
          hookArchetypes: datasetHooks.slice(0, 5).map((h) => h.label),
        }),
      });
      const json = (await res.json()) as {
        concepts?: AiThumbnailConcept[];
        error?: string;
      };
      if (!res.ok) {
        setConceptsError(json.error || `Request failed (${res.status}).`);
        return;
      }
      setConcepts(Array.isArray(json.concepts) ? json.concepts : []);
      onNotify('Generated AI thumbnail concepts');
    } catch {
      setConceptsError('Network error while generating thumbnail concepts.');
    } finally {
      setConceptsLoading(false);
    }
  };

  const verdictStyle =
    redundancy.verdict === 'high-redundancy'
      ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
      : redundancy.verdict === 'moderate-overlap'
        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
        : redundancy.verdict === 'complementary'
          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700';

  return (
    <section className="surface-card rounded-xl p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
            <Zap className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Hook &amp; Power-Word Audit + Thumbnail Packaging Lab
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Audits opening-50-char hooks, measures uploaded thumbnail contrast &amp; mobile legibility, checks overlay redundancy, and suggests AI packaging concepts.
          </p>
        </div>

        <button
          type="button"
          disabled={!draftTitle.trim() || conceptsLoading}
          onClick={handleGenerateAiConcepts}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-45 transition-colors cursor-pointer self-start sm:self-auto shrink-0 whitespace-nowrap"
        >
          {conceptsLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Wand2 className="w-3.5 h-3.5" />
          )}
          {conceptsLoading ? 'Generating Concepts...' : 'AI Thumbnail Concepts'}
        </button>
      </div>

      {/* AI Thumbnail Concepts Drawer */}
      {(conceptsError || concepts.length > 0) && (
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
              AI Packaging &amp; Thumbnail Concept Suggestions
            </span>
            {concepts.length > 0 && (
              <button
                type="button"
                onClick={() => setConcepts([])}
                className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Dismiss
              </button>
            )}
          </div>

          {conceptsError && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{conceptsError}</p>
          )}

          {concepts.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {concepts.map((c, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-lg bg-white dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {c.conceptName}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                        Overlay: &ldquo;{c.overlayText}&rdquo;
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        handleUpdateActiveOverlay(c.overlayText);
                        onNotify('Applied thumbnail overlay text', c.overlayText);
                      }}
                      className="px-2 py-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded hover:bg-indigo-100 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      Use Overlay
                    </button>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    <span className="font-medium text-slate-900 dark:text-slate-100">Scene:</span>{' '}
                    {c.visualScene}
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">
                    <span className="font-medium text-slate-800 dark:text-slate-200">Color:</span>{' '}
                    {c.colorDirection}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {c.synergyNote}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Hook & Power-Word Audit */}
        <div className="xl:col-span-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Hook &amp; Power-Word Diagnostics
            </h3>
            {draftTitle.trim() && (
              <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
                <span
                  className={`px-2 py-0.5 rounded-md border ${
                    hookAudit.hookFrontLoaded
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                  }`}
                >
                  {hookAudit.hookFrontLoaded ? 'Front-Loaded (≤50ch)' : 'Hook Late (>50ch)'}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {hookAudit.totalPowerSignals} signal{hookAudit.totalPowerSignals === 1 ? '' : 's'}
                </span>
              </div>
            )}
          </div>

          {!draftTitle.trim() ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              Enter a draft title above to audit hook archetypes, power-word triggers, and mobile front-loading.
            </p>
          ) : (
            <div className="space-y-4 text-xs">
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Detected Hook Archetypes
                </p>
                {hookAudit.matchedArchetypes.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {hookAudit.matchedArchetypes.map((arch) => (
                      <span
                        key={arch.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-medium"
                      >
                        {arch.label}
                        {arch.datasetLiftPct !== null && (
                          <span className="font-mono text-[10px] opacity-85">
                            ({arch.datasetLiftPct >= 0 ? '+' : ''}
                            {arch.datasetLiftPct.toFixed(0)}% lift)
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-500 dark:text-slate-400">
                    None detected — consider adding a question, numeric listicle, contrarian, or how-to frame.
                  </p>
                )}
              </div>

              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Power-Word Triggers
                </p>
                {hookAudit.powerWordHits.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {hookAudit.powerWordHits.map((hit) => (
                      <div
                        key={hit.category}
                        className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800"
                      >
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {hit.category}
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                          {hit.matched.join(', ')}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-500 dark:text-slate-400">
                    No curated curiosity, proof, speed, clarity, or contrast trigger words detected yet.
                  </p>
                )}
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Mobile Opening Window (first 50 characters)
                </div>
                <div className="mt-1 font-mono text-xs text-slate-900 dark:text-slate-100 break-words">
                  &ldquo;{hookAudit.openingSegment}&rdquo;
                </div>
              </div>

              <div className="space-y-1.5">
                {hookAudit.strengths.map((s, idx) => (
                  <p
                    key={`str-${idx}`}
                    className="flex items-start gap-2 text-emerald-700 dark:text-emerald-400"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{s}</span>
                  </p>
                ))}
                {hookAudit.risks.map((r, idx) => (
                  <p
                    key={`risk-${idx}`}
                    className="flex items-start gap-2 text-amber-700 dark:text-amber-300"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{r}</span>
                  </p>
                ))}
              </div>

              {hookAudit.fixes.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-1">
                  <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-indigo-500" />
                    Recommended Hook Refinements
                  </p>
                  {hookAudit.fixes.map((fix, idx) => (
                    <p key={idx} className="text-slate-600 dark:text-slate-400">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {fix.label}:
                      </span>{' '}
                      {fix.description}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Thumbnail Contrast Inspector + Text Redundancy + Saved Drafts */}
        <div className="xl:col-span-6 space-y-4 xl:border-l xl:border-slate-100 dark:xl:border-slate-800/80 xl:pl-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Thumbnail Readability, Contrast &amp; Synergy
            </h3>
            <span className={`px-2 py-0.5 rounded-md border text-[11px] font-mono font-medium ${verdictStyle}`}>
              {redundancy.verdict === 'empty'
                ? 'Awaiting overlay text'
                : `${redundancy.overlapPct.toFixed(0)}% overlap · ${redundancy.verdictLabel}`}
            </span>
          </div>

          <div className="space-y-2.5 text-xs">
            <label className="block">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {activeThumb
                  ? `Overlay Text on "${activeThumb.name}"`
                  : 'Thumbnail Overlay Text (quick check or active draft)'}
              </span>
              <input
                type="text"
                value={effectiveOverlayText}
                onChange={(e) => handleUpdateActiveOverlay(e.target.value)}
                placeholder="e.g., 3X FASTER or I LOST $4,200"
                maxLength={80}
                className="mt-1 w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                <span>
                  Thumb words: <strong>{redundancy.thumbWordCount}</strong> (ideal: 1–4)
                </span>
                <span>
                  Jaccard: <strong>{redundancy.jaccardPct.toFixed(0)}%</strong>
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {redundancy.advice}
              </p>
              {redundancy.sharedWords.length > 0 && (
                <p className="text-[11px] font-mono text-amber-700 dark:text-amber-300">
                  Repeated terms: {redundancy.sharedWords.join(', ')}
                </p>
              )}
            </div>
          </div>

          {/* Canvas Contrast & Small-Mobile Legibility Inspector */}
          {(inspection || inspectError) && (
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                  <Contrast className="w-3.5 h-3.5 text-indigo-500" />
                  Thumbnail Contrast &amp; Legibility Check
                </span>
                {inspection && (
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      inspection.verdictLabel === 'Crisp Mobile Contrast'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : inspection.verdictLabel === 'Moderate Contrast'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {inspection.mobileLegibilityScore}/100 · {inspection.verdictLabel}
                  </span>
                )}
              </div>

              {inspectError ? (
                <p className="text-slate-500">{inspectError}</p>
              ) : (
                inspection && (
                  <>
                    <div className="grid grid-cols-3 gap-2 font-mono tabular-nums text-[11px]">
                      <div className="p-2 rounded bg-white dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                        <div className="font-sans text-[10px] text-slate-500">Tonal Contrast</div>
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {inspection.contrastScore}/100
                        </div>
                      </div>
                      <div className="p-2 rounded bg-white dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                        <div className="font-sans text-[10px] text-slate-500">Edge Clutter</div>
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {inspection.clutterScore}/100
                        </div>
                      </div>
                      <div className="p-2 rounded bg-white dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                        <div className="font-sans text-[10px] text-slate-500">WCAG Ratio</div>
                        <div
                          className={`font-bold ${
                            inspection.wcagLargeTextPass
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {inspection.estimatedContrastRatio}:1
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Recommended overlay color:{' '}
                      <strong className="font-mono">{inspection.bestOverlayColor}</strong>
                    </p>
                    <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                      {inspection.recommendations.map((rec, i) => (
                        <li key={i}>• {rec}</li>
                      ))}
                    </ul>
                  </>
                )
              )}
            </div>
          )}

          {/* Save New Thumbnail Draft */}
          <form
            onSubmit={handleSaveThumbnailDraft}
            className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-indigo-500" />
                Saved Thumbnail Drafts ({thumbnailDrafts.length}/12)
              </span>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{pendingDataUrl ? 'Change Image' : 'Add Thumbnail Image'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleStageImage}
                  className="sr-only"
                />
              </label>
            </div>

            {pendingDataUrl && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-indigo-200 dark:border-indigo-800/70 space-y-2.5">
                <div className="flex items-start gap-3">
                  <img
                    src={pendingDataUrl}
                    alt="Staged thumbnail preview"
                    referrerPolicy="no-referrer"
                    className="w-28 aspect-video rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div className="flex-1 grid grid-cols-1 gap-2">
                    <input
                      type="text"
                      value={newThumbName}
                      onChange={(e) => setNewThumbName(e.target.value)}
                      placeholder="Draft name (e.g., High-Contrast Hook V1)"
                      maxLength={40}
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={newThumbOverlay}
                      onChange={(e) => setNewThumbOverlay(e.target.value)}
                      placeholder="Overlay text shown on thumbnail (optional)"
                      maxLength={80}
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingDataUrl(null)}
                    className="px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-md cursor-pointer"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    Save Thumbnail Draft
                  </button>
                </div>
              </div>
            )}

            {thumbnailDrafts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Save 2+ thumbnail images here to inspect contrast and compare them inside Previews and Side-by-Side A/B Feed Grid.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {thumbnailDrafts.map((thumb) => {
                  const isActive = thumb.id === activeThumbId;
                  const thumbRedundancy = analyzeThumbnailTitleRedundancy(
                    draftTitle,
                    thumb.overlayText,
                  );
                  return (
                    <div
                      key={thumb.id}
                      className={`rounded-lg border p-2.5 space-y-2 transition-colors ${
                        isActive
                          ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/25'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40'
                      }`}
                    >
                      <div className="relative aspect-video w-full rounded-md overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900">
                        <img
                          src={thumb.dataUrl}
                          alt={thumb.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {thumb.overlayText && (
                          <span className="absolute bottom-1.5 left-1.5 max-w-[90%] truncate px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-medium">
                            {thumb.overlayText}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {thumb.name}
                          </div>
                          {thumb.overlayText && (
                            <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              Overlap: {thumbRedundancy.overlapPct.toFixed(0)}%
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onSelectThumbId(isActive ? null : thumb.id)}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium cursor-pointer ${
                              isActive
                                ? 'bg-indigo-600 text-white'
                                : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                            }`}
                          >
                            <Eye className="w-3 h-3" />
                            {isActive ? 'Active' : 'Preview'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteThumb(thumb.id)}
                            aria-label={`Delete ${thumb.name}`}
                            className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </form>
        </div>
      </div>
    </section>
  );
};
