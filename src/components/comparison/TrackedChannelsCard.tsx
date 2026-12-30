import React, { useEffect, useState } from 'react';
import {
  Check,
  Plus,
  RefreshCw,
  Rss,
  Trash2,
} from 'lucide-react';
import { DatasetEntry, TrackedCompetitorChannel } from '../../types/analysis';
import {
  ImportedYouTubeItem,
  appendItemsToDataset,
  buildYouTubeDatasetEntry,
} from '../../lib/youtubeImport';
import { loadTrackedChannels, saveTrackedChannels } from '../../lib/storage';

interface TrackedChannelsCardProps {
  datasets: DatasetEntry[];
  selectedIds: string[];
  onToggleSelectDataset: (id: string) => void;
  onAutoSelectDataset: (id: string) => void;
  onAddDataset?: (dataset: DatasetEntry) => void;
  onUpdateDataset?: (dataset: DatasetEntry) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

interface FeedApiResponse {
  channelTitle: string;
  channelId: string | null;
  feedUrl: string;
  items: ImportedYouTubeItem[];
  error?: string;
}

export const TrackedChannelsCard: React.FC<TrackedChannelsCardProps> = ({
  datasets,
  selectedIds,
  onToggleSelectDataset,
  onAutoSelectDataset,
  onAddDataset,
  onUpdateDataset,
  onNotify,
}) => {
  const [channels, setChannels] = useState<TrackedCompetitorChannel[]>(() =>
    loadTrackedChannels(),
  );
  const [feedInput, setFeedInput] = useState('');
  const [loadingAdd, setLoadingAdd] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setChannels(loadTrackedChannels());
    window.addEventListener('ta-channels-updated', sync);
    return () => window.removeEventListener('ta-channels-updated', sync);
  }, []);

  const fetchFeed = async (input: string): Promise<FeedApiResponse> => {
    const res = await fetch('/api/youtube/feed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input }),
    });
    const data = (await res.json()) as FeedApiResponse;
    if (!res.ok) {
      throw new Error(data.error || `Failed to load YouTube feed (${res.status}).`);
    }
    return data;
  };

  const upsertChannelFromResponse = (
    rawInput: string,
    data: FeedApiResponse,
    existingTarget?: TrackedCompetitorChannel,
  ) => {
    const now = new Date().toISOString();
    const matchedChannel =
      existingTarget ??
      channels.find(
        (c) =>
          (data.channelId && c.channelId === data.channelId) ||
          c.feedUrl === data.feedUrl,
      );

    const existingDataset = matchedChannel
      ? datasets.find((d) => d.id === matchedChannel.datasetId)
      : undefined;

    let finalDatasetId: string;
    let finalVideoCount: number;
    let addedNewCount = data.items.length;

    if (existingDataset && onUpdateDataset) {
      const merged = appendItemsToDataset(existingDataset, data.items, true);
      onUpdateDataset(merged.updated);
      finalDatasetId = merged.updated.id;
      finalVideoCount = merged.updated.records.length;
      addedNewCount = merged.addedCount;
    } else {
      const created = buildYouTubeDatasetEntry({
        name: `${data.channelTitle} (YT RSS)`,
        description: `Tracked competitor YouTube RSS feed (${data.feedUrl}).`,
        items: data.items,
        sourceLabel: 'youtube_rss_title',
      });
      onAddDataset?.(created);
      finalDatasetId = created.id;
      finalVideoCount = created.records.length;
    }

    const updatedRecord: TrackedCompetitorChannel = {
      id: matchedChannel?.id ?? `ytch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      channelTitle: data.channelTitle,
      feedInput: matchedChannel?.feedInput ?? rawInput,
      channelId: data.channelId ?? matchedChannel?.channelId ?? null,
      feedUrl: data.feedUrl,
      datasetId: finalDatasetId,
      videoCount: finalVideoCount,
      lastFetchedAt: now,
    };

    const nextChannels = matchedChannel
      ? channels.map((c) => (c.id === matchedChannel.id ? updatedRecord : c))
      : [updatedRecord, ...channels];

    setChannels(nextChannels);
    saveTrackedChannels(nextChannels);
    onAutoSelectDataset(finalDatasetId);

    return {
      channelTitle: data.channelTitle,
      finalVideoCount,
      addedNewCount,
      wasRefresh: Boolean(existingDataset),
    };
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = feedInput.trim();
    if (!raw || loadingAdd) return;

    setLoadingAdd(true);
    setErrorMsg(null);
    try {
      const data = await fetchFeed(raw);
      const outcome = upsertChannelFromResponse(raw, data);
      setFeedInput('');
      onNotify(
        'success',
        outcome.wasRefresh
          ? `Refreshed ${outcome.channelTitle}`
          : `Tracked ${outcome.channelTitle}`,
        outcome.wasRefresh
          ? `Added ${outcome.addedNewCount} new videos (${outcome.finalVideoCount} total).`
          : `Imported ${outcome.finalVideoCount} latest videos into comparison.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to track channel feed.';
      setErrorMsg(msg);
      onNotify('error', 'YouTube feed import failed', msg);
    } finally {
      setLoadingAdd(false);
    }
  };

  const handleRefreshOne = async (ch: TrackedCompetitorChannel) => {
    if (refreshingId || refreshingAll) return;
    setRefreshingId(ch.id);
    setErrorMsg(null);
    try {
      const data = await fetchFeed(ch.channelId || ch.feedUrl || ch.feedInput);
      const outcome = upsertChannelFromResponse(ch.feedInput, data, ch);
      onNotify(
        'success',
        `Refreshed ${outcome.channelTitle}`,
        outcome.addedNewCount > 0
          ? `+${outcome.addedNewCount} new titles merged (${outcome.finalVideoCount} total).`
          : `Up to date (${outcome.finalVideoCount} titles).`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Refresh failed.';
      setErrorMsg(msg);
      onNotify('error', `Failed to refresh ${ch.channelTitle}`, msg);
    } finally {
      setRefreshingId(null);
    }
  };

  const handleRefreshAll = async () => {
    if (channels.length === 0 || refreshingAll || refreshingId) return;
    setRefreshingAll(true);
    setErrorMsg(null);
    let updatedList = [...channels];
    let totalNew = 0;
    let refreshedCount = 0;

    for (const ch of channels) {
      try {
        const data = await fetchFeed(ch.channelId || ch.feedUrl || ch.feedInput);
        const existingDataset = datasets.find((d) => d.id === ch.datasetId);
        let finalDatasetId = ch.datasetId;
        let finalVideoCount = ch.videoCount;

        if (existingDataset && onUpdateDataset) {
          const merged = appendItemsToDataset(existingDataset, data.items, true);
          onUpdateDataset(merged.updated);
          finalVideoCount = merged.updated.records.length;
          totalNew += merged.addedCount;
        } else {
          const created = buildYouTubeDatasetEntry({
            name: `${data.channelTitle} (YT RSS)`,
            description: `Tracked competitor YouTube RSS feed (${data.feedUrl}).`,
            items: data.items,
            sourceLabel: 'youtube_rss_title',
          });
          onAddDataset?.(created);
          finalDatasetId = created.id;
          finalVideoCount = created.records.length;
          totalNew += created.records.length;
        }

        updatedList = updatedList.map((item) =>
          item.id === ch.id
            ? {
                ...item,
                channelTitle: data.channelTitle,
                datasetId: finalDatasetId,
                videoCount: finalVideoCount,
                lastFetchedAt: new Date().toISOString(),
              }
            : item,
        );
        refreshedCount++;
      } catch {
        // continue refreshing remaining feeds
      }
    }

    setChannels(updatedList);
    saveTrackedChannels(updatedList);
    setRefreshingAll(false);
    onNotify(
      refreshedCount > 0 ? 'success' : 'error',
      `Refreshed ${refreshedCount}/${channels.length} competitor feeds`,
      totalNew > 0 ? `${totalNew} new titles merged across channels.` : 'All feeds up to date.',
    );
  };

  const handleRemove = (id: string) => {
    const target = channels.find((c) => c.id === id);
    const next = channels.filter((c) => c.id !== id);
    setChannels(next);
    saveTrackedChannels(next);
    if (target) {
      onNotify('info', `Untracked ${target.channelTitle}`, 'Dataset remains saved in Explorer.');
    }
  };

  return (
    <section className="surface-card rounded-xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-start gap-2.5">
          <Rss className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-1 shrink-0" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Tracked Competitor YouTube RSS Feeds
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Save multiple competitor channels by @handle, channel URL, or UC... ID to refresh feeds and compare side by side.
            </p>
          </div>
        </div>

        {channels.length > 1 && (
          <button
            type="button"
            disabled={refreshingAll || refreshingId !== null}
            onClick={handleRefreshAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingAll ? 'animate-spin' : ''}`} />
            {refreshingAll ? 'Refreshing All...' : 'Refresh All Feeds'}
          </button>
        )}
      </div>

      <form onSubmit={handleAddSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={feedInput}
          onChange={(e) => setFeedInput(e.target.value)}
          placeholder="Paste @handle, youtube.com/channel/UC..., or UC... ID"
          aria-label="Competitor YouTube channel URL, handle, or ID"
          className="flex-1 px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
        />
        <button
          type="submit"
          disabled={!feedInput.trim() || loadingAdd}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          {loadingAdd ? 'Fetching RSS...' : 'Track Channel'}
        </button>
      </form>

      {errorMsg && (
        <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-lg px-3 py-2">
          {errorMsg}
        </p>
      )}

      {channels.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No competitor channels tracked yet. Add any YouTube @handle or UC... channel ID above to monitor upload cadence, hook mix, and topic gaps.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {channels.map((ch) => {
            const linkedDataset = datasets.find((d) => d.id === ch.datasetId);
            const isSelected = selectedIds.includes(ch.datasetId);
            const isRefreshing = refreshingId === ch.id;

            return (
              <div
                key={ch.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {ch.channelTitle}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {linkedDataset
                      ? `${linkedDataset.records.length} videos`
                      : `${ch.videoCount} videos (dataset deleted)`}{' '}
                    · Synced {new Date(ch.lastFetchedAt).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {linkedDataset && (
                    <button
                      type="button"
                      onClick={() => onToggleSelectDataset(ch.datasetId)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer whitespace-nowrap ${
                        isSelected
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                      {isSelected ? 'Compared' : 'Compare'}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isRefreshing || refreshingAll}
                    onClick={() => handleRefreshOne(ch)}
                    title="Refresh channel RSS feed"
                    aria-label={`Refresh ${ch.channelTitle}`}
                    className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 disabled:opacity-40 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRemove(ch.id)}
                    title="Stop tracking channel"
                    aria-label={`Remove ${ch.channelTitle}`}
                    className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
