import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Monitor,
  Search,
  Smartphone,
  Tv2,
} from 'lucide-react';
import { getCodePointLength } from '../../lib/titleAnalysis';

interface YouTubePreviewCardProps {
  title: string;
  datasetMedian?: number | null;
}

type SurfaceFilter = 'all' | 'desktop' | 'mobile' | 'search' | 'watch';
type PreviewTheme = 'light' | 'dark';

interface SurfaceCheckResult {
  id: 'desktop' | 'mobile' | 'search' | 'sidebar' | 'watch';
  label: string;
  softLimit: number;
  limitNote: string;
  truncated: boolean;
  overflowChars: number;
}

const YOUTUBE_MAX_TITLE_LENGTH = 100;

function estimateSurfaceCheck(
  id: SurfaceCheckResult['id'],
  label: string,
  softLimit: number,
  limitNote: string,
  charCount: number,
  domTruncated: boolean,
): SurfaceCheckResult {
  const truncated = charCount > 0 && (domTruncated || charCount > softLimit);
  return {
    id,
    label,
    softLimit,
    limitNote,
    truncated,
    overflowChars: Math.max(0, charCount - softLimit),
  };
}

export const YouTubePreviewCard: React.FC<YouTubePreviewCardProps> = ({
  title,
  datasetMedian,
}) => {
  const [surface, setSurface] = useState<SurfaceFilter>('all');
  const [previewTheme, setPreviewTheme] = useState<PreviewTheme>('dark');
  const [channelName, setChannelName] = useState('Your Channel');

  const desktopTitleRef = useRef<HTMLDivElement>(null);
  const mobileTitleRef = useRef<HTMLDivElement>(null);
  const searchTitleRef = useRef<HTMLDivElement>(null);
  const sidebarTitleRef = useRef<HTMLDivElement>(null);

  const [domTruncation, setDomTruncation] = useState({
    desktop: false,
    mobile: false,
    search: false,
    sidebar: false,
  });

  const displayTitle = title.trim() || 'How to Edit Cinematic Travel Videos in 10 Minutes (Beginner Workflow)';
  const charCount = getCodePointLength(title.trim());
  const isPlaceholder = title.trim().length === 0;
  const remainingTo100 = YOUTUBE_MAX_TITLE_LENGTH - charCount;

  useEffect(() => {
    const measure = () => {
      const check = (el: HTMLDivElement | null) =>
        el ? el.scrollHeight > el.clientHeight + 1 : false;

      setDomTruncation({
        desktop: check(desktopTitleRef.current),
        mobile: check(mobileTitleRef.current),
        search: check(searchTitleRef.current),
        sidebar: check(sidebarTitleRef.current),
      });
    };

    const raf = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
    };
  }, [displayTitle, surface, previewTheme]);

  const checks = useMemo<SurfaceCheckResult[]>(() => {
    const effectiveLen = isPlaceholder ? 0 : charCount;
    return [
      estimateSurfaceCheck(
        'mobile',
        'Mobile Feed',
        50,
        '~50 chars (2-line card)',
        effectiveLen,
        !isPlaceholder && domTruncation.mobile,
      ),
      estimateSurfaceCheck(
        'sidebar',
        'Up Next Sidebar',
        52,
        '~52 chars (compact card)',
        effectiveLen,
        !isPlaceholder && domTruncation.sidebar,
      ),
      estimateSurfaceCheck(
        'desktop',
        'Desktop Home',
        60,
        '~60 chars (2-line card)',
        effectiveLen,
        !isPlaceholder && domTruncation.desktop,
      ),
      estimateSurfaceCheck(
        'search',
        'Search Results',
        70,
        '~70 chars (wide snippet)',
        effectiveLen,
        !isPlaceholder && domTruncation.search,
      ),
      {
        id: 'watch',
        label: 'YouTube Upload Cap',
        softLimit: YOUTUBE_MAX_TITLE_LENGTH,
        limitNote: '100 chars hard limit',
        truncated: effectiveLen > YOUTUBE_MAX_TITLE_LENGTH,
        overflowChars: Math.max(0, effectiveLen - YOUTUBE_MAX_TITLE_LENGTH),
      },
    ];
  }, [charCount, domTruncation, isPlaceholder]);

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

  const showDesktop = surface === 'all' || surface === 'desktop';
  const showMobile = surface === 'all' || surface === 'mobile';
  const showSearch = surface === 'all' || surface === 'search';
  const showWatch = surface === 'all' || surface === 'watch';

  return (
    <section className="surface-card rounded-xl p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            YouTube Desktop &amp; Mobile Truncation Previews
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Live multi-surface rendering showing approximate ellipsis cutoffs and YouTube&apos;s
            100-character upload limit.
            {datasetMedian
              ? ` Active dataset median is ${datasetMedian.toFixed(0)} chars.`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 text-[11px]">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'desktop', label: 'Desktop' },
                { id: 'mobile', label: 'Mobile' },
                { id: 'search', label: 'Search' },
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

      {/* Quick Truncation Status Strip + Channel Input */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 flex-1">
          {checks.map((item) => (
            <div
              key={item.id}
              className={`rounded-lg border px-3 py-2 text-xs ${
                isPlaceholder
                  ? 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50'
                  : item.truncated
                    ? item.id === 'watch'
                      ? 'border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30'
                      : 'border-amber-300 dark:border-amber-800/80 bg-amber-50/60 dark:bg-amber-950/25'
                    : 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/50 dark:bg-emerald-950/20'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                  {item.label}
                </span>
                {!isPlaceholder &&
                  (item.truncated ? (
                    <AlertTriangle
                      className={`w-3.5 h-3.5 shrink-0 ${
                        item.id === 'watch' ? 'text-rose-500' : 'text-amber-500'
                      }`}
                    />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                  ))}
              </div>
              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                {isPlaceholder
                  ? item.limitNote
                  : item.truncated
                    ? item.id === 'watch'
                      ? `${item.overflowChars} over 100 max`
                      : `May clip ~${item.overflowChars || 1}+ ch`
                    : `Fits (${item.softLimit} ch guide)`}
              </p>
            </div>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs shrink-0">
          <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">Channel:</span>
          <input
            type="text"
            value={channelName}
            maxLength={40}
            onChange={(e) => setChannelName(e.target.value)}
            className="w-36 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
          />
        </label>
      </div>

      {/* Live Safe-Zone Character Bar (0–100+ chars) */}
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
              {Array.from(title.trim()).slice(0, 50).join('')}
            </span>
            <span className="text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50">
              {Array.from(title.trim()).slice(50, 60).join('')}
            </span>
            <span className="text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50">
              {Array.from(title.trim()).slice(60, 100).join('')}
            </span>
            <span className="text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-950/70 underline decoration-rose-500">
              {Array.from(title.trim()).slice(100).join('')}
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-4 text-[10px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              1–50: Mobile-safe core
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-500" />
              51–60: Desktop Home band
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              61–100: Search &amp; Watch page only
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              101+: Exceeds YouTube max length
            </span>
          </div>
        </div>
      )}

      {/* Realistic Surface Previews */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Desktop Home Feed Card */}
        {showDesktop && (
          <div className={`rounded-xl border p-4 space-y-3 ${frameClass} ${surface === 'desktop' ? 'lg:col-span-6' : 'lg:col-span-5'}`}>
            <div className="flex items-center justify-between text-[11px]">
              <span className={`inline-flex items-center gap-1.5 font-medium ${metaTextClass}`}>
                <Monitor className="w-3.5 h-3.5" />
                Desktop Home Feed (~320px card)
              </span>
              <span className={`font-mono ${metaTextClass}`}>2-line clamp</span>
            </div>

            <div className="max-w-[320px]">
              <div className={`aspect-video w-full rounded-xl bg-gradient-to-br border relative flex items-center justify-center ${thumbBgClass}`}>
                <Tv2 className={`w-7 h-7 opacity-40 ${metaTextClass}`} />
                <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono font-medium">
                  16:9
                </span>
              </div>
              <div className="mt-3 flex items-start gap-2.5">
                <div className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-semibold ${avatarBgClass}`}>
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    ref={desktopTitleRef}
                    className="text-[14px] font-semibold leading-[20px] line-clamp-2 break-words"
                  >
                    {displayTitle}
                  </div>
                  <p className={`mt-1 text-[12px] leading-[16px] truncate ${metaTextClass}`}>
                    {channelName.trim() || 'Your Channel'}
                  </p>
                  <p className={`text-[12px] leading-[16px] ${metaTextClass}`}>
                    Draft preview
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Feed Card */}
        {showMobile && (
          <div className={`rounded-xl border p-4 space-y-3 ${frameClass} ${surface === 'mobile' ? 'lg:col-span-6' : 'lg:col-span-4'}`}>
            <div className="flex items-center justify-between text-[11px]">
              <span className={`inline-flex items-center gap-1.5 font-medium ${metaTextClass}`}>
                <Smartphone className="w-3.5 h-3.5" />
                Mobile Feed (~290px viewport)
              </span>
              <span className={`font-mono ${metaTextClass}`}>2-line clamp</span>
            </div>

            <div className="max-w-[290px] mx-auto rounded-lg overflow-hidden">
              <div className={`aspect-video w-full rounded-lg bg-gradient-to-br border relative flex items-center justify-center ${thumbBgClass}`}>
                <Smartphone className={`w-6 h-6 opacity-40 ${metaTextClass}`} />
                <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono font-medium">
                  16:9
                </span>
              </div>
              <div className="mt-2.5 flex items-start gap-2.5 px-0.5">
                <div className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[11px] font-semibold ${avatarBgClass}`}>
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    ref={mobileTitleRef}
                    className="text-[14px] font-medium leading-[19px] line-clamp-2 break-words"
                  >
                    {displayTitle}
                  </div>
                  <p className={`mt-1 text-[11px] leading-[15px] truncate ${metaTextClass}`}>
                    {channelName.trim() || 'Your Channel'} · Draft preview
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Compact Up Next Sidebar */}
        {(surface === 'all' || surface === 'desktop') && (
          <div className={`rounded-xl border p-4 space-y-3 ${frameClass} lg:col-span-3`}>
            <div className="flex items-center justify-between text-[11px]">
              <span className={`font-medium ${metaTextClass}`}>Up Next Sidebar</span>
              <span className={`font-mono ${metaTextClass}`}>Compact</span>
            </div>

            <div className="flex items-start gap-2 max-w-[300px]">
              <div className={`w-[120px] aspect-video rounded-lg bg-gradient-to-br border shrink-0 relative flex items-center justify-center ${thumbBgClass}`}>
                <Tv2 className={`w-4 h-4 opacity-40 ${metaTextClass}`} />
              </div>
              <div className="min-w-0 flex-1">
                <div
                  ref={sidebarTitleRef}
                  className="text-[13px] font-medium leading-[18px] line-clamp-2 break-words"
                >
                  {displayTitle}
                </div>
                <p className={`mt-1 text-[11px] truncate ${metaTextClass}`}>
                  {channelName.trim() || 'Your Channel'}
                </p>
                <p className={`text-[11px] ${metaTextClass}`}>Draft preview</p>
              </div>
            </div>
          </div>
        )}

        {/* Desktop Search Results Row */}
        {showSearch && (
          <div className={`rounded-xl border p-4 space-y-3 ${frameClass} ${surface === 'search' ? 'lg:col-span-12' : 'lg:col-span-7'}`}>
            <div className="flex items-center justify-between text-[11px]">
              <span className={`inline-flex items-center gap-1.5 font-medium ${metaTextClass}`}>
                <Search className="w-3.5 h-3.5" />
                Desktop Search Results
              </span>
              <span className={`font-mono ${metaTextClass}`}>~70 char single/dual line</span>
            </div>

            <div className="flex flex-col sm:flex-row items-start gap-3">
              <div className={`w-full sm:w-[210px] aspect-video rounded-xl bg-gradient-to-br border shrink-0 relative flex items-center justify-center ${thumbBgClass}`}>
                <Tv2 className={`w-6 h-6 opacity-40 ${metaTextClass}`} />
                <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono font-medium">
                  16:9
                </span>
              </div>
              <div className="min-w-0 flex-1 pt-0.5">
                <div
                  ref={searchTitleRef}
                  className="text-[16px] font-normal leading-[22px] line-clamp-2 break-words"
                >
                  {displayTitle}
                </div>
                <p className={`text-[12px] mt-1 ${metaTextClass}`}>Draft preview</p>
                <div className="mt-2 flex items-center gap-2">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-semibold ${avatarBgClass}`}>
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

        {/* Watch Page Full Title */}
        {showWatch && (
          <div className={`rounded-xl border p-4 space-y-3 ${frameClass} ${surface === 'watch' ? 'lg:col-span-12' : 'lg:col-span-5'}`}>
            <div className="flex items-center justify-between text-[11px]">
              <span className={`inline-flex items-center gap-1.5 font-medium ${metaTextClass}`}>
                <Tv2 className="w-3.5 h-3.5" />
                Watch Page (Full Title)
              </span>
              <span className={`font-mono ${remainingTo100 < 0 ? 'text-rose-500 font-semibold' : metaTextClass}`}>
                {isPlaceholder ? 'Max 100 chars' : `${charCount}/100`}
              </span>
            </div>

            <div className={`aspect-[16/6] w-full rounded-xl bg-gradient-to-br border flex items-center justify-center ${thumbBgClass}`}>
              <span className={`text-[11px] font-mono opacity-60 ${metaTextClass}`}>
                Video Player Area
              </span>
            </div>
            <div className="space-y-2">
              <div className="text-[18px] font-bold leading-[24px] break-words">
                {displayTitle}
              </div>
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-semibold ${avatarBgClass}`}>
                  {initials}
                </div>
                <span className="text-[13px] font-semibold">
                  {channelName.trim() || 'Your Channel'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Actual YouTube ellipsis cutoffs depend on rendered font pixel width, device DPI, and letter
        case (ALL CAPS clips sooner than narrow lowercase letters). Place your primary hook within
        the first 50 characters.
      </p>
    </section>
  );
};
