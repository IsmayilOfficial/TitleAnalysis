import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Film,
  Globe,
  ImagePlus,
  LayoutGrid,
  Monitor,
  Palette,
  Search,
  Smartphone,
  Tv2,
  X,
} from 'lucide-react';
import { getCodePointLength } from '../../lib/titleAnalysis';
import { PIXEL_SURFACES, truncateByPixelWidth } from '../../lib/pixelTruncation';
import { loadThumbnailDrafts, saveThumbnailDrafts } from '../../lib/storage';
import { compressThumbnailFile } from '../../lib/thumbnailInspector';
import { analyzeThumbnailTitleRedundancy } from '../../lib/titleHookAudit';
import { ThumbnailDraft } from '../../types/analysis';

interface YouTubePreviewCardProps {
  title: string;
  datasetMedian?: number | null;
  neighborTitles?: string[];
  selectedThumbId?: string | null;
  onSelectThumbId?: (id: string | null) => void;
  onOpenThumbnailStudio?: () => void;
}

type SurfaceFilter = 'compare' | 'all' | 'feed' | 'desktop' | 'mobile' | 'shorts' | 'search' | 'google' | 'watch';
type PreviewTheme = 'light' | 'dark';

const YOUTUBE_MAX_TITLE_LENGTH = 100;

export const YouTubePreviewCard: React.FC<YouTubePreviewCardProps> = ({
  title,
  datasetMedian,
  neighborTitles = [],
  selectedThumbId,
  onSelectThumbId,
  onOpenThumbnailStudio,
}) => {
  const [surface, setSurface] = useState<SurfaceFilter>('compare');
  const [previewTheme, setPreviewTheme] = useState<PreviewTheme>('dark');
  const [channelName, setChannelName] = useState('Your Channel');
  const [savedDrafts, setSavedDrafts] = useState<ThumbnailDraft[]>(() => loadThumbnailDrafts());
  const [uncontrolledThumbId, setUncontrolledThumbId] = useState<string | null>(null);
  const [localThumbUrl, setLocalThumbUrl] = useState<string | null>(null);
  const [localThumbName, setLocalThumbName] = useState<string>('');

  useEffect(() => {
    const sync = () => setSavedDrafts(loadThumbnailDrafts());
    window.addEventListener('ta-thumbnails-updated', sync);
    return () => window.removeEventListener('ta-thumbnails-updated', sync);
  }, []);

  const activeThumbId = selectedThumbId !== undefined ? selectedThumbId : uncontrolledThumbId;
  const setActiveThumbId = (id: string | null) => {
    if (onSelectThumbId) onSelectThumbId(id);
    else setUncontrolledThumbId(id);
  };

  const activeSavedThumb = useMemo(
    () => savedDrafts.find((d) => d.id === activeThumbId) ?? null,
    [savedDrafts, activeThumbId],
  );

  const thumbnailUrl = activeSavedThumb?.dataUrl ?? localThumbUrl;
  const thumbnailName = activeSavedThumb?.name ?? localThumbName;

  const handleThumbnailUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const compressedUrl = await compressThumbnailFile(file);
    const created: ThumbnailDraft = {
      id: `thumb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name.replace(/\.[^.]+$/, '').slice(0, 32) || 'Uploaded Thumbnail',
      overlayText: '',
      dataUrl: compressedUrl,
      createdAt: new Date().toISOString(),
    };
    const updated = [created, ...loadThumbnailDrafts()].slice(0, 12);
    saveThumbnailDrafts(updated);
    setSavedDrafts(updated);
    setActiveThumbId(created.id);
    setLocalThumbUrl(compressedUrl);
    setLocalThumbName(file.name);
  };

  const trimmed = title.trim();
  const displayTitle =
    trimmed || 'How to Edit Cinematic Travel Videos in 10 Minutes (Beginner Workflow)';
  const charCount = getCodePointLength(trimmed);
  const isPlaceholder = trimmed.length === 0;
  const remainingTo100 = YOUTUBE_MAX_TITLE_LENGTH - charCount;

  const pixelChecks = useMemo(() => {
    return PIXEL_SURFACES.map((spec) => truncateByPixelWidth(displayTitle, spec));
  }, [displayTitle]);

  const checkById = useMemo(() => {
    const map = new Map<string, (typeof pixelChecks)[number]>();
    for (const item of pixelChecks) map.set(item.spec.id, item);
    return map;
  }, [pixelChecks]);

  const desktopCheck = checkById.get('desktop')!;
  const mobileCheck = checkById.get('mobile')!;
  const shortsCheck = checkById.get('shorts')!;
  const sidebarCheck = checkById.get('sidebar')!;
  const searchCheck = checkById.get('search')!;
  const googleCheck = checkById.get('google')!;

  const frameClass =
    previewTheme === 'dark'
      ? 'bg-[#0f0f0f] text-[#f1f1f1] border-slate-800'
      : 'bg-white text-[#0f0f0f] border-slate-200';
  const metaTextClass =
    previewTheme === 'dark' ? 'text-[#aaaaaa]' : 'text-[#606060]';
  const thumbBgClass =
    previewTheme === 'dark'
      ? 'from-slate-800 via-indigo-950/80 to-slate-900 border-white/10'
      : 'from-slate-200 via-indigo-100 to-slate-100 border-slate-200';
  const avatarBgClass =
    previewTheme === 'dark' ? 'bg-indigo-500/80 text-white' : 'bg-indigo-600 text-white';

  const initials = (channelName.trim() || 'YC')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const showFeed = surface === 'feed';
  const showDesktop = surface === 'compare' || surface === 'all' || surface === 'desktop';
  const showMobile = surface === 'compare' || surface === 'all' || surface === 'mobile';
  const showShorts = surface === 'compare' || surface === 'all' || surface === 'shorts';
  const showSearch = surface === 'all' || surface === 'search';
  const showGoogle = surface === 'all' || surface === 'google';
  const showWatch = surface === 'all' || surface === 'watch';

  const feedNeighbors = useMemo(() => {
    const clean = neighborTitles.filter(Boolean).slice(0, 5);
    while (clean.length < 5) {
      clean.push(`Reference Feed Video Slot #${clean.length + 1}`);
    }
    return clean;
  }, [neighborTitles]);

  return (
    <section className="surface-card rounded-xl p-6 space-y-5">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Pixel-Width Truncation &amp; Multi-Platform Previews
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Canvas-measured Roboto/Arial pixel widths for Desktop, Mobile, Shorts, Search, and Google
            SERP.
            {datasetMedian
              ? ` Active dataset median is ${datasetMedian.toFixed(0)} chars.`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 text-[11px]">
            {(
              [
                { id: 'compare', label: 'Desktop + Mobile + Shorts' },
                { id: 'all', label: 'All Surfaces' },
                { id: 'feed', label: 'Feed Grid' },
                { id: 'desktop', label: 'Desktop' },
                { id: 'mobile', label: 'Mobile' },
                { id: 'shorts', label: 'Shorts' },
                { id: 'search', label: 'YT Search' },
                { id: 'google', label: 'Google SERP' },
                { id: 'watch', label: 'Watch' },
              ] as Array<{ id: SurfaceFilter; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSurface(opt.id)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  surface === opt.id
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 text-[11px]">
            {(['dark', 'light'] as PreviewTheme[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPreviewTheme(mode)}
                className={`px-2.5 py-1 rounded-md font-medium capitalize transition-colors cursor-pointer ${
                  previewTheme === mode
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Pixel-Width Status Strip + Channel Input */}
      <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 flex-1">
          {pixelChecks.map((item) => {
            const isDanger = !isPlaceholder && item.truncated;
            return (
              <div
                key={item.spec.id}
                className={`rounded-lg border px-3 py-2 text-xs ${
                  isPlaceholder
                    ? 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50'
                    : isDanger
                      ? 'border-amber-300 dark:border-amber-800/80 bg-amber-50/60 dark:bg-amber-950/25'
                      : 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/50 dark:bg-emerald-950/20'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate text-[11px]">
                    {item.spec.label}
                  </span>
                  {!isPlaceholder &&
                    (isDanger ? (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                    ))}
                </div>
                <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums text-[11px]">
                  <span className="text-slate-800 dark:text-slate-100 font-semibold">
                    {isPlaceholder ? '—' : `${item.measuredPx}px`}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    / {item.spec.maxPixelWidth}px
                  </span>
                </div>
                <div className="mt-1 h-1 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      item.pctOfLimit > 100
                        ? 'bg-amber-500'
                        : item.pctOfLimit > 88
                          ? 'bg-indigo-500'
                          : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, isPlaceholder ? 0 : item.pctOfLimit)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 pt-1">
          <label className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">Channel:</span>
            <input
              type="text"
              value={channelName}
              maxLength={40}
              onChange={(e) => setChannelName(e.target.value)}
              className="w-32 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </label>

          {savedDrafts.length > 0 && (
            <select
              aria-label="Select saved thumbnail draft"
              value={activeThumbId ?? ''}
              onChange={(e) => {
                const nextId = e.target.value || null;
                setActiveThumbId(nextId);
                if (!nextId) {
                  setLocalThumbUrl(null);
                  setLocalThumbName('');
                }
              }}
              className="max-w-[160px] px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value="">No saved thumbnail</option>
              {savedDrafts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}

          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer whitespace-nowrap">
            <ImagePlus className="w-3.5 h-3.5" />
            <span>{thumbnailUrl ? 'New Upload' : 'Upload'}</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleThumbnailUpload}
              className="sr-only"
              aria-label="Upload local thumbnail image"
            />
          </label>

          {onOpenThumbnailStudio && (
            <button
              type="button"
              onClick={onOpenThumbnailStudio}
              title="Open Visual Thumbnail Studio & Safe-Zone Inspector"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 rounded-lg hover:bg-violet-100 dark:hover:bg-violet-900/60 cursor-pointer whitespace-nowrap"
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Visual Studio</span>
            </button>
          )}

          {thumbnailUrl && (
            <button
              type="button"
              onClick={() => {
                setActiveThumbId(null);
                setLocalThumbUrl(null);
                setLocalThumbName('');
              }}
              title={thumbnailName ? `Clear ${thumbnailName}` : 'Clear thumbnail'}
              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Clear
            </button>
          )}
        </div>
      </div>

      {activeSavedThumb?.overlayText && trimmed && (
        (() => {
          const check = analyzeThumbnailTitleRedundancy(trimmed, activeSavedThumb.overlayText);
          return (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3.5 py-2 text-xs">
              <span className="text-slate-700 dark:text-slate-300">
                Thumbnail overlay <strong className="font-mono">&ldquo;{activeSavedThumb.overlayText}&rdquo;</strong> vs. Title:
              </span>
              <span
                className={`font-mono font-medium ${
                  check.verdict === 'high-redundancy'
                    ? 'text-rose-600 dark:text-rose-400'
                    : check.verdict === 'moderate-overlap'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {check.overlapPct.toFixed(0)}% overlap · {check.verdictLabel}
              </span>
            </div>
          );
        })()
      )}

      {/* Live Safe-Zone Character Bar */}
      {!isPlaceholder && (
        <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Truncation Cutoff Visualizer (code points)
            </span>
            <span
              className={`font-mono tabular-nums font-medium ${
                remainingTo100 < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {charCount} / {YOUTUBE_MAX_TITLE_LENGTH} chars (
              {remainingTo100 >= 0
                ? `${remainingTo100} remaining`
                : `${Math.abs(remainingTo100)} over limit`}
              )
            </span>
          </div>
          <p className="font-mono text-xs leading-relaxed break-words bg-white dark:bg-[#0d1324] rounded-lg px-3 py-2 border border-slate-200/80 dark:border-slate-800">
            <span className="text-emerald-700 dark:text-emerald-400">
              {Array.from(trimmed).slice(0, 50).join('')}
            </span>
            <span className="text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50">
              {Array.from(trimmed).slice(50, 60).join('')}
            </span>
            <span className="text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50">
              {Array.from(trimmed).slice(60, 100).join('')}
            </span>
            <span className="text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-950/70 underline decoration-rose-500">
              {Array.from(trimmed).slice(100).join('')}
            </span>
          </p>
        </div>
      )}

      {/* Multi-Surface Realistic Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Crowded 3-Column YouTube Feed Grid */}
        {showFeed && (
          <div className={`rounded-xl border p-5 space-y-4 lg:col-span-12 ${frameClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className={`inline-flex items-center gap-1.5 font-medium ${metaTextClass}`}>
                <LayoutGrid className="w-3.5 h-3.5" />
                Crowded YouTube Home Feed Simulation (3-Column)
              </span>
              <span className={`font-mono ${metaTextClass}`}>
                Compare scanability alongside {neighborTitles.length > 0 ? 'dataset' : 'neutral'} neighbor titles
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { kind: 'neighbor' as const, title: feedNeighbors[0], slot: 0 },
                { kind: 'draft' as const, title: desktopCheck.previewText, slot: 1 },
                { kind: 'neighbor' as const, title: feedNeighbors[1], slot: 2 },
                { kind: 'neighbor' as const, title: feedNeighbors[2], slot: 3 },
                { kind: 'neighbor' as const, title: feedNeighbors[3], slot: 4 },
                { kind: 'neighbor' as const, title: feedNeighbors[4], slot: 5 },
              ].map((card) => {
                const isDraft = card.kind === 'draft';
                const truncatedNeighbor = isDraft
                  ? card.title
                  : truncateByPixelWidth(card.title, desktopCheck.spec).previewText;
                return (
                  <div
                    key={card.slot}
                    className={`rounded-xl p-2 transition-all ${
                      isDraft
                        ? 'ring-2 ring-indigo-500/80 bg-indigo-500/5'
                        : 'opacity-75'
                    }`}
                  >
                    <div
                      className={`aspect-video w-full rounded-lg border relative overflow-hidden flex items-center justify-center ${
                        isDraft
                          ? `bg-gradient-to-br ${thumbBgClass}`
                          : previewTheme === 'dark'
                            ? 'bg-neutral-800 border-white/5'
                            : 'bg-slate-200 border-slate-300/60'
                      }`}
                    >
                      {isDraft && thumbnailUrl ? (
                        <img
                          src={thumbnailUrl}
                          alt="Draft thumbnail in feed grid"
                          referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                        />
                      ) : (
                        <Tv2 className={`w-5 h-5 opacity-35 ${metaTextClass}`} />
                      )}
                      {isDraft && (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[9px] font-semibold uppercase tracking-wide">
                          Your Draft
                        </span>
                      )}
                      <span className="absolute bottom-1.5 right-1.5 px-1 py-0.5 rounded bg-black/80 text-white text-[9px] font-mono">
                        16:9
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-start gap-2">
                      <div
                        className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[10px] font-semibold ${
                          isDraft
                            ? avatarBgClass
                            : previewTheme === 'dark'
                              ? 'bg-neutral-700 text-neutral-300'
                              : 'bg-slate-300 text-slate-700'
                        }`}
                      >
                        {isDraft ? initials : `C${card.slot + 1}`}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-semibold leading-[18px] break-words">
                          {truncatedNeighbor}
                        </div>
                        <p className={`mt-0.5 text-[11px] truncate ${metaTextClass}`}>
                          {isDraft
                            ? `${channelName.trim() || 'Your Channel'} · Draft preview`
                            : neighborTitles.length > 0
                              ? 'Dataset neighbor title'
                              : 'Feed slot'}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Desktop Home Feed Card */}
        {showDesktop && (
          <div
            className={`rounded-xl border p-4 space-y-3 ${frameClass} ${
              surface === 'desktop' ? 'lg:col-span-6' : 'lg:col-span-4'
            }`}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className={`inline-flex items-center gap-1.5 font-medium ${metaTextClass}`}>
                <Monitor className="w-3.5 h-3.5" />
                Desktop Home
              </span>
              <span className={`font-mono ${metaTextClass}`}>
                {desktopCheck.measuredPx} / {desktopCheck.spec.maxPixelWidth}px
              </span>
            </div>

            <div className="max-w-[320px]">
              <div
                className={`aspect-video w-full rounded-xl bg-gradient-to-br border relative overflow-hidden flex items-center justify-center ${thumbBgClass}`}
              >
                {thumbnailUrl ? (
                  <img
                    src={thumbnailUrl}
                    alt="Uploaded thumbnail preview"
                    referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                  />
                ) : (
                  <Tv2 className={`w-7 h-7 opacity-40 ${metaTextClass}`} />
                )}
                <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono font-medium">
                  16:9
                </span>
              </div>
              <div className="mt-3 flex items-start gap-2.5">
                <div
                  className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-semibold ${avatarBgClass}`}
                >
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-semibold leading-[20px] break-words">
                    {desktopCheck.previewText}
                  </div>
                  <p className={`mt-1 text-[12px] leading-[16px] truncate ${metaTextClass}`}>
                    {channelName.trim() || 'Your Channel'} · Draft preview
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Feed Card */}
        {showMobile && (
          <div
            className={`rounded-xl border p-4 space-y-3 ${frameClass} ${
              surface === 'mobile' ? 'lg:col-span-6' : 'lg:col-span-4'
            }`}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className={`inline-flex items-center gap-1.5 font-medium ${metaTextClass}`}>
                <Smartphone className="w-3.5 h-3.5" />
                Mobile Feed
              </span>
              <span className={`font-mono ${metaTextClass}`}>
                {mobileCheck.measuredPx} / {mobileCheck.spec.maxPixelWidth}px
              </span>
            </div>

            <div className="max-w-[290px] mx-auto rounded-lg overflow-hidden">
              <div
                className={`aspect-video w-full rounded-lg bg-gradient-to-br border relative overflow-hidden flex items-center justify-center ${thumbBgClass}`}
              >
                {thumbnailUrl ? (
                  <img
                    src={thumbnailUrl}
                    alt="Uploaded thumbnail preview"
                    referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                  />
                ) : (
                  <Smartphone className={`w-6 h-6 opacity-40 ${metaTextClass}`} />
                )}
                <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono font-medium">
                  16:9
                </span>
              </div>
              <div className="mt-2.5 flex items-start gap-2.5 px-0.5">
                <div
                  className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[11px] font-semibold ${avatarBgClass}`}
                >
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-medium leading-[19px] break-words">
                    {mobileCheck.previewText}
                  </div>
                  <p className={`mt-1 text-[11px] leading-[15px] truncate ${metaTextClass}`}>
                    {channelName.trim() || 'Your Channel'} · Draft preview
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* YouTube Shorts Vertical Overlay */}
        {showShorts && (
          <div
            className={`rounded-xl border p-4 space-y-3 ${frameClass} ${
              surface === 'shorts' ? 'lg:col-span-5' : 'lg:col-span-4'
            }`}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className={`inline-flex items-center gap-1.5 font-medium ${metaTextClass}`}>
                <Film className="w-3.5 h-3.5" />
                YouTube Shorts (9:16)
              </span>
              <span className={`font-mono ${metaTextClass}`}>
                {shortsCheck.measuredPx} / {shortsCheck.spec.maxPixelWidth}px
              </span>
            </div>

            <div className="w-[180px] aspect-[9/14] mx-auto rounded-xl bg-gradient-to-b from-slate-800 via-indigo-950 to-black border border-white/10 relative overflow-hidden p-3 flex flex-col justify-end text-white">
              {thumbnailUrl && (
                <>
                  <img
                    src={thumbnailUrl}
                    alt="Uploaded Shorts background preview"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/15" />
                </>
              )}
              <div className="absolute right-2.5 bottom-12 flex flex-col items-center gap-3 opacity-75 z-10">
                <div className="w-5 h-5 rounded-full bg-white/20" />
                <div className="w-5 h-5 rounded-full bg-white/20" />
                <div className="w-5 h-5 rounded-full bg-white/20" />
              </div>
              <div className="pr-7 space-y-1.5 relative z-10">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[8px] ${avatarBgClass}`}>
                    {initials}
                  </span>
                  <span className="truncate">@{channelName.trim().toLowerCase().replace(/\s+/g, '') || 'yourchannel'}</span>
                </div>
                <p className="text-[12px] font-medium leading-[15px] break-words">
                  {shortsCheck.previewText}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Google Search SERP Blue-Link Snippet */}
        {showGoogle && (
          <div
            className={`rounded-xl border p-4 space-y-3 ${
              previewTheme === 'dark'
                ? 'bg-[#202124] text-[#bdc1c6] border-slate-800'
                : 'bg-white text-[#4d5156] border-slate-200'
            } ${surface === 'google' ? 'lg:col-span-12' : 'lg:col-span-6'}`}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-medium opacity-80">
                <Globe className="w-3.5 h-3.5" />
                Google Search SERP (Video Snippet)
              </span>
              <span className="font-mono opacity-80">
                {googleCheck.measuredPx} / {googleCheck.spec.maxPixelWidth}px
              </span>
            </div>

            <div className="space-y-1.5 max-w-[600px]">
              <div className="flex items-center gap-2 text-[12px]">
                <span className="w-5 h-5 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                  ▶
                </span>
                <span className="font-medium">YouTube</span>
                <span className="opacity-70">› {channelName.trim() || 'Your Channel'}</span>
              </div>
              <div
                className={`text-[19px] font-normal leading-[25px] hover:underline cursor-pointer ${
                  previewTheme === 'dark' ? 'text-[#8ab4f8]' : 'text-[#1a0dab]'
                }`}
              >
                {googleCheck.previewText}
              </div>
              <div className="flex items-center gap-3 pt-1">
                <div
                  className={`w-[116px] aspect-video rounded-lg bg-gradient-to-br border shrink-0 overflow-hidden flex items-center justify-center ${thumbBgClass}`}
                >
                  {thumbnailUrl ? (
                    <img
                      src={thumbnailUrl}
                      alt="Uploaded SERP thumbnail preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Tv2 className="w-4 h-4 opacity-40" />
                  )}
                </div>
                <p className="text-[12px] leading-[17px] opacity-85 line-clamp-2">
                  Uploaded by {channelName.trim() || 'Your Channel'} · Draft video preview showing
                  approximate 580px Google Search blue-link width cutoff.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* YouTube Search Results Row */}
        {showSearch && (
          <div
            className={`rounded-xl border p-4 space-y-3 ${frameClass} ${
              surface === 'search' ? 'lg:col-span-12' : 'lg:col-span-6'
            }`}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className={`inline-flex items-center gap-1.5 font-medium ${metaTextClass}`}>
                <Search className="w-3.5 h-3.5" />
                YouTube Search Results
              </span>
              <span className={`font-mono ${metaTextClass}`}>
                {searchCheck.measuredPx} / {searchCheck.spec.maxPixelWidth}px
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-start gap-3">
              <div
                className={`w-full sm:w-[190px] aspect-video rounded-xl bg-gradient-to-br border shrink-0 relative overflow-hidden flex items-center justify-center ${thumbBgClass}`}
              >
                {thumbnailUrl ? (
                  <img
                    src={thumbnailUrl}
                    alt="Uploaded search thumbnail preview"
                    referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                  />
                ) : (
                  <Tv2 className={`w-6 h-6 opacity-40 ${metaTextClass}`} />
                )}
                <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono font-medium">
                  16:9
                </span>
              </div>
              <div className="min-w-0 flex-1 pt-0.5">
                <div className="text-[16px] font-normal leading-[22px] break-words">
                  {searchCheck.previewText}
                </div>
                <p className={`text-[12px] mt-1 ${metaTextClass}`}>Draft preview</p>
                <div className="mt-2 flex items-center gap-2">
                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-semibold ${avatarBgClass}`}
                  >
                    {initials}
                  </div>
                  <span className={`text-[12px] truncate ${metaTextClass}`}>
                    {channelName.trim() || 'Your Channel'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Watch Page + Compact Sidebar */}
        {showWatch && (
          <div className={`rounded-xl border p-4 space-y-3 ${frameClass} lg:col-span-12`}>
            <div className="flex items-center justify-between text-[11px]">
              <span className={`inline-flex items-center gap-1.5 font-medium ${metaTextClass}`}>
                <Tv2 className="w-3.5 h-3.5" />
                Watch Page &amp; Up Next Sidebar
              </span>
              <span
                className={`font-mono ${
                  remainingTo100 < 0 ? 'text-rose-500 font-semibold' : metaTextClass
                }`}
              >
                {isPlaceholder ? 'Max 100 chars' : `${charCount}/100 chars`} · Sidebar:{' '}
                {sidebarCheck.measuredPx}/{sidebarCheck.spec.maxPixelWidth}px
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-8 space-y-1.5">
                <div className="text-[18px] font-bold leading-[24px] break-words">
                  {displayTitle}
                </div>
                <p className={`text-xs ${metaTextClass}`}>
                  Full title displayed on Watch page (up to YouTube&apos;s 100-character limit).
                </p>
              </div>
              <div className="md:col-span-4 flex items-start gap-2.5 p-2.5 rounded-lg border border-white/10 bg-black/5 dark:bg-white/5">
                <div
                  className={`w-[104px] aspect-video rounded-md bg-gradient-to-br border shrink-0 overflow-hidden flex items-center justify-center ${thumbBgClass}`}
                >
                  {thumbnailUrl ? (
                    <img
                      src={thumbnailUrl}
                      alt="Uploaded sidebar thumbnail preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Tv2 className={`w-4 h-4 opacity-40 ${metaTextClass}`} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-medium leading-[16px] break-words">
                    {sidebarCheck.previewText}
                  </div>
                  <p className={`mt-1 text-[10px] truncate ${metaTextClass}`}>
                    {channelName.trim() || 'Your Channel'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Pixel widths are measured directly using HTML5 Canvas Roboto/Arial font metrics so ALL-CAPS
        or wide characters (&ldquo;W&rdquo;, &ldquo;M&rdquo;) accurately trigger earlier truncation
        warnings than narrow letters (&ldquo;i&rdquo;, &ldquo;l&rdquo;).
      </p>
    </section>
  );
};
