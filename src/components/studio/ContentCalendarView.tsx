import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  FlaskConical,
  Image as ImageIcon,
  Plus,
  X,
} from 'lucide-react';
import { PackagingPipelineItem, PackagingStage } from '../../types/analysis';

interface ContentCalendarViewProps {
  items: PackagingPipelineItem[];
  onUpdateItem: (item: PackagingPipelineItem) => void;
  onDeleteItem: (id: string) => void;
  onLoadDraft: (title: string) => void;
  onJumpToAbLab?: () => void;
  onNotify: (title: string, description?: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const STAGE_COLORS: Record<PackagingStage, { bg: string; text: string; dot: string }> = {
  idea: {
    bg: 'bg-slate-100 dark:bg-slate-800',
    text: 'text-slate-700 dark:text-slate-300',
    dot: 'bg-slate-400',
  },
  drafting: {
    bg: 'bg-indigo-50 dark:bg-indigo-950/60',
    text: 'text-indigo-700 dark:text-indigo-300',
    dot: 'bg-indigo-500',
  },
  ready: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/60',
    text: 'text-emerald-700 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  'ab-testing': {
    bg: 'bg-violet-50 dark:bg-violet-950/60',
    text: 'text-violet-700 dark:text-violet-300',
    dot: 'bg-violet-500',
  },
  published: {
    bg: 'bg-amber-50 dark:bg-amber-950/60',
    text: 'text-amber-700 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
};

export const ContentCalendarView: React.FC<ContentCalendarViewProps> = ({
  items,
  onUpdateItem,
  onLoadDraft,
  onJumpToAbLab,
  onNotify,
}) => {
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [customSlotTime, setCustomSlotTime] = useState('15:00 UTC');
  const [activeItemDetail, setActiveItemDetail] = useState<PackagingPipelineItem | null>(null);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthLabel = useMemo(() => {
    return currentDate.toLocaleString('default', { month: 'long', year: 'numeric' });
  }, [currentDate]);

  const daysInMonth = useMemo(() => {
    return new Date(year, month + 1, 0).getDate();
  }, [year, month]);

  const firstDayWeekday = useMemo(() => {
    return new Date(year, month, 1).getDay();
  }, [year, month]);

  // Map packaging items to calendar date keys ("YYYY-MM-DD")
  const itemsByDate = useMemo(() => {
    const map = new Map<string, PackagingPipelineItem[]>();

    for (const item of items) {
      let dateKey: string | null = null;
      if (item.targetSlot) {
        const match = item.targetSlot.match(/\d{4}-\d{2}-\d{2}/);
        if (match) dateKey = match[0];
      }
      if (!dateKey && item.createdAt) {
        dateKey = item.createdAt.slice(0, 10);
      }
      if (dateKey) {
        const list = map.get(dateKey) ?? [];
        list.push(item);
        map.set(dateKey, list);
      }
    }
    return map;
  }, [items]);

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  const handleOpenScheduleForDay = (dayNum: number) => {
    const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    setSelectedDay(dStr);
    setSelectedItemId(items[0]?.id ?? '');
    setScheduleModalOpen(true);
  };

  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDay || !selectedItemId) return;

    const target = items.find((i) => i.id === selectedItemId);
    if (!target) return;

    const slotString = `${selectedDay} ${customSlotTime}`.trim();
    const updated: PackagingPipelineItem = {
      ...target,
      targetSlot: slotString,
      updatedAt: new Date().toISOString(),
    };
    onUpdateItem(updated);
    setScheduleModalOpen(false);
    onNotify('Scheduled video release', `${target.topic} on ${slotString}`);
  };

  const scheduledCountInMonth = useMemo(() => {
    let count = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const dKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      count += itemsByDate.get(dKey)?.length ?? 0;
    }
    return count;
  }, [daysInMonth, year, month, itemsByDate]);

  return (
    <div className="space-y-4">
      {/* Month Navigation & Cadence Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 font-sans">
            {monthLabel}
          </h3>

          <button
            type="button"
            onClick={handleToday}
            className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Today
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <CalendarIcon className="w-3.5 h-3.5 text-indigo-500" />
          <span>
            {scheduledCountInMonth} video{scheduledCountInMonth === 1 ? '' : 's'} scheduled this month
          </span>
        </div>
      </div>

      {/* 7-Column Calendar Grid */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0d1324] shadow-xs">
        {/* Weekday Header */}
        <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 py-2.5">
          {WEEKDAYS.map((day) => (
            <div key={day}>{day}</div>
          ))}
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800/80">
          {/* Empty pre-month padding */}
          {Array.from({ length: firstDayWeekday }).map((_, i) => (
            <div
              key={`empty-${i}`}
              className="min-h-[100px] p-2 bg-slate-50/40 dark:bg-slate-950/20 text-slate-300 dark:text-slate-700"
            />
          ))}

          {/* Month Days */}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const dayNum = i + 1;
            const dKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            const dayItems = itemsByDate.get(dKey) ?? [];
            const isToday =
              new Date().toISOString().slice(0, 10) === dKey;

            return (
              <div
                key={dKey}
                className={`min-h-[105px] p-2 flex flex-col justify-between group transition-colors relative ${
                  isToday
                    ? 'bg-indigo-50/25 dark:bg-indigo-950/20'
                    : 'hover:bg-slate-50/60 dark:hover:bg-slate-900/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-mono font-semibold ${
                      isToday
                        ? 'w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {dayNum}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleOpenScheduleForDay(dayNum)}
                    title={`Schedule video for ${dKey}`}
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer transition-opacity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Items on this day */}
                <div className="mt-1.5 space-y-1 flex-1 overflow-y-auto max-h-[85px]">
                  {dayItems.map((item) => {
                    const stageColor = STAGE_COLORS[item.stage];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveItemDetail(item)}
                        className={`w-full text-left p-1.5 rounded-md border border-slate-200/80 dark:border-slate-800 text-[11px] cursor-pointer transition-all hover:scale-[1.02] block ${stageColor.bg}`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${stageColor.dot}`} />
                          <span className={`font-semibold truncate ${stageColor.text}`}>
                            {item.topic}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                          {item.titleDraft}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Schedule Item Modal */}
      {scheduleModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setScheduleModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0d1324] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Schedule Video for {selectedDay}
              </h4>
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit} className="space-y-3.5 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Select Pipeline Video
                </span>
                <select
                  value={selectedItemId}
                  onChange={(e) => setSelectedItemId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      [{i.stage.toUpperCase()}] {i.topic} — {i.titleDraft}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Target Time Window
                </span>
                <input
                  type="text"
                  value={customSlotTime}
                  onChange={(e) => setCustomSlotTime(e.target.value)}
                  placeholder="15:00 UTC (peak channel window)"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setScheduleModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg text-white font-medium bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
                >
                  Confirm Slot
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Item Detail Popover / Modal */}
      {activeItemDetail && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setActiveItemDetail(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0d1324] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${
                  STAGE_COLORS[activeItemDetail.stage].bg
                } ${STAGE_COLORS[activeItemDetail.stage].text}`}
              >
                {activeItemDetail.stage}
              </span>
              <button
                type="button"
                onClick={() => setActiveItemDetail(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {activeItemDetail.topic}
              </h4>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-snug">
                {activeItemDetail.titleDraft}
              </p>
            </div>

            {activeItemDetail.altTitleDraft && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Alt B: {activeItemDetail.altTitleDraft}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
              {activeItemDetail.targetSlot && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {activeItemDetail.targetSlot}
                </span>
              )}
              {activeItemDetail.thumbnailName && (
                <span className="inline-flex items-center gap-1">
                  <ImageIcon className="w-3.5 h-3.5" />
                  {activeItemDetail.thumbnailName}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  onLoadDraft(activeItemDetail.titleDraft);
                  setActiveItemDetail(null);
                  onNotify('Loaded title draft into Studio');
                }}
                className="px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
              >
                Load in Studio
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onJumpToAbLab) onJumpToAbLab();
                  setActiveItemDetail(null);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/60 border border-violet-200 dark:border-violet-800 rounded-lg hover:bg-violet-100 cursor-pointer"
              >
                <FlaskConical className="w-3 h-3" />
                A/B Lab
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
