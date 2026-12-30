import React, { useState } from 'react';
import {
  CheckCircle2,
  Link2,
  Loader2,
  PenTool,
  Plus,
  Rss,
  Youtube,
} from 'lucide-react';
import { DatasetEntry, PageId } from '../../types/analysis';
import {
  ImportedYouTubeItem,
  appendItemsToDataset,
  buildYouTubeDatasetEntry,
  parseYouTubeFeedXml,
} from '../../lib/youtubeImport';
import { getCodePointLength } from '../../lib/titleAnalysis';

interface YouTubeImportCardProps {
  activeDataset: DatasetEntry;
  onAddDataset: (entry: DatasetEntry) => void;
  onUpdateDataset: (entry: DatasetEntry) => void;
  onSendTitleToStudio: (title: string) => void;
  onNavigate: (page: PageId) => void;
  onNotify: (
    type: 'success' | 'error' | 'info',
    title: string,
    description?: string,
  ) => void;
}

export const YouTubeImportCard: React.FC<YouTubeImportCardProps> = ({
  activeDataset,
  onAddDataset,
  onUpdateDataset,
  onSendTitleToStudio,
  onNavigate,
  onNotify,
}) => {
  const [mode, setMode] = useState<'rss' | 'urls'>('rss');

  // RSS Feed mode state
  const [feedInput, setFeedInput] = useState('');
  const [showRawXml, setShowRawXml] = useState(false);
  const [rawXmlText, setRawXmlText] = useState('');
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedResult, setFeedResult] = useState<{
    channelTitle: string;
    items: ImportedYouTubeItem[];
  } | null>(null);

  // Watch URLs mode state
  const [urlsText, setUrlsText] = useState('');
  const [urlsLoading, setUrlsLoading] = useState(false);
  const [urlsError, setUrlsError] = useState<string | null>(null);
  const [inspectedItems, setInspectedItems] = useState<ImportedYouTubeItem[]>([]);
  const [failedUrls, setFailedUrls] = useState<Array<{ input: string; reason: string }>>(
    [],
  );

  const handleFetchRss = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedError(null);

    if (showRawXml) {
      const parsed = parseYouTubeFeedXml(rawXmlText);
      if (parsed.items.length === 0) {
        setFeedError('No <entry> video titles found in the pasted XML.');
        return;
      }
      setFeedResult({ channelTitle: parsed.channelTitle, items: parsed.items });
      onNotify(
        'success',
        `Parsed ${parsed.items.length} feed titles`,
        parsed.channelTitle,
      );
      return;
    }

    if (!feedInput.trim()) {
      setFeedError('Enter a YouTube channel URL, @handle, UC... ID, or playlist ID.');
      return;
    }

    setFeedLoading(true);
    try {
      const res = await fetch('/api/youtube/feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: feedInput.trim() }),
      });
      const json = (await res.json()) as {
        channelTitle?: string;
        items?: ImportedYouTubeItem[];
        error?: string;
      };
      if (!res.ok || !json.items) {
        setFeedError(json.error ?? 'Failed to fetch YouTube RSS feed.');
        return;
      }
      setFeedResult({
        channelTitle: json.channelTitle ?? 'YouTube Feed',
        items: json.items,
      });
      onNotify(
        'success',
        `Loaded ${json.items.length} RSS titles`,
        json.channelTitle,
      );
    } catch {
      setFeedError(
        'Network request failed. You can switch to "Paste RSS XML" to import offline.',
      );
    } finally {
      setFeedLoading(false);
    }
  };

  const handleInspectWatchUrls = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlsError(null);
    setFailedUrls([]);
    const lines = urlsText
      .split(/[\r\n,]+/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 25);
    if (lines.length === 0) {
      setUrlsError('Paste 1 to 25 YouTube watch URLs or video IDs.');
      return;
    }

    setUrlsLoading(true);
    try {
      const res = await fetch('/api/youtube/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: lines }),
      });
      const json = (await res.json()) as {
        items?: ImportedYouTubeItem[];
        failed?: Array<{ input: string; reason: string }>;
        error?: string;
      };
      if (!res.ok && (!json.items || json.items.length === 0)) {
        setUrlsError(json.error ?? 'Could not inspect those YouTube URLs.');
        setFailedUrls(json.failed ?? []);
        return;
      }
      const found = json.items ?? [];
      setInspectedItems(found);
      setFailedUrls(json.failed ?? []);
      if (found.length > 0) {
        onNotify('success', `Inspected ${found.length} YouTube title${found.length === 1 ? '' : 's'}`);
      } else {
        setUrlsError('No titles could be retrieved from those URLs.');
      }
    } catch {
      setUrlsError('Failed to reach server YouTube inspector endpoint.');
    } finally {
      setUrlsLoading(false);
    }
  };

  const createDatasetFromItems = (
    items: ImportedYouTubeItem[],
    name: string,
    description: string,
  ) => {
    const entry = buildYouTubeDatasetEntry({ name, description, items });
    onAddDataset(entry);
    onNotify(
      'success',
      `Created "${entry.name}"`,
      `${entry.records.length} titles imported`,
    );
  };

  const appendToActive = (items: ImportedYouTubeItem[]) => {
    if (activeDataset.isBuiltIn || activeDataset.records.length === 0) {
      onNotify(
        'error',
        'Cannot append directly to built-in baseline',
        'Switch to an imported/custom dataset first, or save as a new dataset.',
      );
      return;
    }
    const { updated, addedCount, skippedDuplicates } = appendItemsToDataset(
      activeDataset,
      items,
      true,
    );
    onUpdateDataset(updated);
    onNotify(
      'success',
      `Appended ${addedCount} title${addedCount === 1 ? '' : 's'}`,
      skippedDuplicates > 0
        ? `${skippedDuplicates} exact duplicate(s) skipped.`
        : `Updated "${activeDataset.name}".`,
    );
  };

  const canAppendToActive =
    !activeDataset.isBuiltIn && activeDataset.records.length > 0;

  return (
    <section className="surface-card rounded-xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <Youtube className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              YouTube RSS Feed &amp; Watch URL Importer
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pull recent channel uploads via YouTube Atom RSS or inspect pasted watch URLs directly.
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-0.5 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setMode('rss')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
              mode === 'rss'
                ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Rss className="w-3.5 h-3.5" />
            Channel RSS
          </button>
          <button
            type="button"
            onClick={() => setMode('urls')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
              mode === 'urls'
                ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            Watch URLs
          </button>
        </div>
      </div>

      {mode === 'rss' ? (
        <div className="space-y-4">
          <form onSubmit={handleFetchRss} className="space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {showRawXml
                  ? 'Paste YouTube Atom XML (feeds/videos.xml)'
                  : 'Channel URL, @handle, UC... Channel ID, or Playlist ID'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowRawXml((v) => !v);
                  setFeedError(null);
                }}
                className="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {showRawXml ? 'Switch to URL / @handle fetch' : 'Or paste raw RSS XML offline'}
              </button>
            </div>

            {showRawXml ? (
              <textarea
                rows={4}
                value={rawXmlText}
                onChange={(e) => setRawXmlText(e.target.value)}
                placeholder="<feed xmlns:yt=&quot;http://www.youtube.com/xml/schemas/2015&quot;>...</feed>"
                aria-label="Paste YouTube RSS XML"
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            ) : (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={feedInput}
                  onChange={(e) => setFeedInput(e.target.value)}
                  placeholder="https://www.youtube.com/@mkbhd  or  UCBJycsmduvYEL83R_U4JriQ"
                  aria-label="YouTube channel URL, handle, or feed ID"
                  className="flex-1 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={feedLoading}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {feedLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Rss className="w-3.5 h-3.5" />
                  )}
                  {feedLoading ? 'Fetching...' : 'Import Feed'}
                </button>
              </div>
            )}

            {showRawXml && (
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
              >
                Parse Feed XML
              </button>
            )}
          </form>

          {feedError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {feedError}
            </div>
          )}

          {feedResult && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    {feedResult.channelTitle} ({feedResult.items.length} recent videos)
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Includes titles, publish dates, and view counts when reported in feed metadata.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canAppendToActive && (
                    <button
                      type="button"
                      onClick={() => appendToActive(feedResult.items)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg cursor-pointer"
                    >
                      Append to Active
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      createDatasetFromItems(
                        feedResult.items,
                        `YT Feed: ${feedResult.channelTitle}`,
                        `Imported ${feedResult.items.length} titles from YouTube RSS (${feedResult.channelTitle}).`,
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Save as Dataset
                  </button>
                </div>
              </div>

              <div className="max-h-56 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800 bg-white dark:bg-slate-950/60 rounded-lg border border-slate-200/80 dark:border-slate-800">
                {feedResult.items.map((item, idx) => (
                  <div
                    key={`${item.videoId ?? idx}-${item.title}`}
                    className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {getCodePointLength(item.title)} chars
                        {item.publishedAt ? ` · ${item.publishedAt}` : ''}
                        {typeof item.views === 'number'
                          ? ` · ${item.views.toLocaleString()} views`
                          : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onSendTitleToStudio(item.title);
                        onNavigate('title-studio');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
                    >
                      <PenTool className="w-3 h-3" />
                      Studio
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <form onSubmit={handleInspectWatchUrls} className="space-y-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Paste YouTube watch, Shorts, or <code className="font-mono">youtu.be</code> URLs (one per line, max 25)
            </label>
            <textarea
              rows={3}
              value={urlsText}
              onChange={(e) => setUrlsText(e.target.value)}
              placeholder={'https://www.youtube.com/watch?v=dQw4w9WgXcQ\nhttps://youtu.be/jNQXAC9IVRw'}
              aria-label="YouTube watch URLs to inspect"
              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={urlsLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg disabled:opacity-50 cursor-pointer"
            >
              {urlsLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Link2 className="w-3.5 h-3.5" />
              )}
              {urlsLoading ? 'Inspecting URLs...' : 'Inspect Video Titles'}
            </button>
          </form>

          {urlsError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {urlsError}
            </div>
          )}

          {failedUrls.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 space-y-1">
              <div className="font-semibold">
                {failedUrls.length} URL{failedUrls.length === 1 ? '' : 's'} skipped:
              </div>
              {failedUrls.slice(0, 5).map((f, i) => (
                <div key={i} className="truncate font-mono text-[11px]">
                  {f.input} — {f.reason}
                </div>
              ))}
            </div>
          )}

          {inspectedItems.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Inspected Titles ({inspectedItems.length})
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canAppendToActive && (
                    <button
                      type="button"
                      onClick={() => appendToActive(inspectedItems)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg cursor-pointer"
                    >
                      Append to Active
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      createDatasetFromItems(
                        inspectedItems,
                        `Inspected YouTube URLs (${inspectedItems.length})`,
                        `Inspected ${inspectedItems.length} YouTube watch URLs via oEmbed metadata.`,
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Save as Dataset
                  </button>
                </div>
              </div>

              <div className="max-h-56 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800 bg-white dark:bg-slate-950/60 rounded-lg border border-slate-200/80 dark:border-slate-800">
                {inspectedItems.map((item, idx) => (
                  <div
                    key={`${item.videoId ?? idx}-${item.title}`}
                    className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {getCodePointLength(item.title)} chars
                        {item.authorName ? ` · ${item.authorName}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onSendTitleToStudio(item.title);
                        onNavigate('title-studio');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
                    >
                      <PenTool className="w-3 h-3" />
                      Studio
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
