import React, { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  Gauge,
  Percent,
  PlayCircle,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { TitleRecord } from '../../types/analysis';
import {
  computeYouTubeStudioReport,
  generateSampleYouTubeStudioCsv,
} from '../../lib/youtubeStudioMetrics';

interface YouTubeStudioFunnelCardProps {
  records: TitleRecord[];
  onSendTitleToStudio?: (title: string) => void;
  onJumpToPipeline?: () => void;
  onNotify?: (title: string, description?: string) => void;
}

export const YouTubeStudioFunnelCard: React.FC<YouTubeStudioFunnelCardProps> = ({
  records,
  onJumpToPipeline,
  onNotify,
}) => {
  const [videoFilter, setVideoFilter] = useState<'all' | 'long-form' | 'shorts'>('all');

  const report = useMemo(() => computeYouTubeStudioReport(records), [records]);

  const activeStats = useMemo(() => {
    if (videoFilter === 'long-form') return report.longForm;
    if (videoFilter === 'shorts') return report.shorts;
    return report.overall;
  }, [videoFilter, report]);

  const handleDownloadSampleCsv = () => {
    const csv = generateSampleYouTubeStudioCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-youtube-studio-content-metrics.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify?.('Downloaded YouTube Studio sample CSV', 'Import this file to test CTR and retention funnels.');
  };

  const maxCtr = useMemo(() => {
    if (report.lengthTiers.length === 0) return 10;
    return Math.max(...report.lengthTiers.map((t) => t.averageCtr), 10);
  }, [report.lengthTiers]);

  return (
    <section className="surface-card rounded-xl p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-500/12 flex items-center justify-center shrink-0">
            <PlayCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                YouTube Studio Funnel &amp; Shorts vs Long-Form Analytics
              </h3>
              {report.hasStudioMetrics && (
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Real Studio Metrics Active
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Break down impressions, CTR, and retention by video format and title length sweet spots.
            </p>
          </div>
        </div>

        {/* Filter Toggle + Sample CSV Action */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setVideoFilter('all')}
              className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                videoFilter === 'all'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All ({report.totalVideos})
            </button>
            <button
              type="button"
              onClick={() => setVideoFilter('long-form')}
              className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                videoFilter === 'long-form'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Long-Form ({report.longForm.count})
            </button>
            <button
              type="button"
              onClick={() => setVideoFilter('shorts')}
              className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                videoFilter === 'shorts'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Shorts ({report.shorts.count})
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadSampleCsv}
            title="Download ready-to-import YouTube Studio CSV template"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Sample CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Funnel Ribbon */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Impressions */}
        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">Total Impressions</span>
            <Eye className="w-3.5 h-3.5 text-blue-500" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
            {activeStats.totalImpressions > 0
              ? activeStats.totalImpressions.toLocaleString()
              : `${activeStats.count.toLocaleString()} videos`}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            {activeStats.totalImpressions > 0 ? 'Home feed & search reach' : 'Estimated reach'}
          </p>
        </div>

        {/* Views */}
        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">Total Views</span>
            <PlayCircle className="w-3.5 h-3.5 text-red-500" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
            {activeStats.totalViews > 0
              ? activeStats.totalViews.toLocaleString()
              : 'N/A'}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            {activeStats.totalViews > 0
              ? `Avg ${(activeStats.totalViews / Math.max(1, activeStats.count)).toFixed(0)} views/video`
              : 'Outcome views'}
          </p>
        </div>

        {/* Average CTR */}
        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">Impressions CTR</span>
            <Percent className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
            {activeStats.averageCtr > 0
              ? `${activeStats.averageCtr.toFixed(2)}%`
              : '—'}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            {report.bestCtrTier
              ? `Best tier: ${report.bestCtrTier.averageCtr.toFixed(1)}%`
              : 'Click-through rate'}
          </p>
        </div>

        {/* Retention */}
        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">Avg Percentage Viewed</span>
            <Gauge className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
            {activeStats.averageRetention > 0
              ? `${activeStats.averageRetention.toFixed(1)}%`
              : `${activeStats.meanLength.toFixed(0)} chars`}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            {activeStats.averageRetention > 0
              ? 'Audience retention'
              : `Avg title length (${videoFilter})`}
          </p>
        </div>
      </div>

      {/* Length Sweet-Spot vs CTR Matrix */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1324] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Title Length Sweet-Spot vs. Impressions CTR (%)
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Observe how title character lengths impact click-through rates across video formats.
            </p>
          </div>

          {report.bestCtrTier && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Sweet Spot: {report.bestCtrTier.tierLabel}</span>
            </div>
          )}
        </div>

        {report.lengthTiers.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No video length tiers available in the active dataset.
          </div>
        ) : (
          <div className="space-y-3">
            {report.lengthTiers.map((tier) => {
              const isBest = report.bestCtrTier?.tierLabel === tier.tierLabel;
              const barWidth = maxCtr > 0 ? Math.max(8, (tier.averageCtr / maxCtr) * 100) : 50;

              return (
                <div key={tier.tierLabel} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`font-semibold ${isBest ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-700 dark:text-slate-300'}`}>
                        {tier.tierLabel}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        ({tier.videoCount} video{tier.videoCount === 1 ? '' : 's'})
                      </span>
                    </div>

                    <div className="flex items-center gap-3 font-mono text-[11px]">
                      {tier.averageCtr > 0 ? (
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {tier.averageCtr.toFixed(2)}% CTR
                        </span>
                      ) : (
                        <span className="text-slate-400">No CTR data</span>
                      )}
                      {tier.averageRetention > 0 && (
                        <span className="text-slate-500 dark:text-slate-400">
                          {tier.averageRetention.toFixed(1)}% ret
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden relative">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isBest
                          ? 'bg-gradient-to-r from-emerald-500 to-indigo-600'
                          : 'bg-indigo-500/70 dark:bg-indigo-600/60'
                      }`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Strategic Creator Takeaways & Quick Actions */}
      <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            <span>Format &amp; Packaging Recommendations</span>
          </div>
          {onJumpToPipeline && (
            <button
              type="button"
              onClick={onJumpToPipeline}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              <span>Apply to Pipeline</span>
              <span className="font-mono">→</span>
            </button>
          )}
        </div>

        <ul className="space-y-1.5 text-slate-600 dark:text-slate-300">
          {report.keyTakeaways.map((takeaway, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0 mt-1.5" />
              <span>{takeaway}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};
