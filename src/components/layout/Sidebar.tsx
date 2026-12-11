import React from 'react';
import {
  BarChart3,
  Bot,
  ChevronLeft,
  ChevronRight,
  Database,
  FileSpreadsheet,
  GitCompare,
  Hash,
  LayoutDashboard,
  PenTool,
  Settings,
  X,
} from 'lucide-react';
import { PageId } from '../../types/analysis';

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  datasetCount: number;
}

const ANALYTICS_ITEMS: Array<{
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'comparison', label: 'Comparison', icon: GitCompare },
  { id: 'keywords', label: 'Keywords', icon: Hash },
];

const STUDIO_ITEMS: Array<{
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'title-studio', label: 'Title Studio', icon: PenTool },
  { id: 'ai-analyst', label: 'AI Analyst', icon: Bot },
];

const SYSTEM_ITEMS: Array<{
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dataset-explorer', label: 'Dataset Explorer', icon: Database },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  datasetCount,
}) => {
  const handleSelect = (id: PageId) => {
    onNavigate(id);
    onCloseMobile();
  };

  const renderNavGroup = (
    items: typeof ANALYTICS_ITEMS,
    isCompact: boolean,
  ) =>
    items.map((item) => {
      const Icon = item.icon;
      const isActive = activePage === item.id;
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => handleSelect(item.id)}
          title={isCompact ? item.label : undefined}
          aria-current={isActive ? 'page' : undefined}
          className={`group relative w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium transition-all duration-150 cursor-pointer min-h-[38px] ${
            isCompact ? 'justify-center px-2' : ''
          } ${
            isActive
              ? 'bg-indigo-50/90 dark:bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 shadow-[inset_0_0_0_1px_rgba(79,70,229,0.14)] dark:shadow-[inset_0_0_0_1px_rgba(129,140,248,0.2)]'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Icon
            className={`w-4 h-4 shrink-0 transition-colors ${
              isActive
                ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-300'
            }`}
          />
          {!isCompact && (
            <span className="flex-1 text-left truncate whitespace-nowrap">
              {item.label}
            </span>
          )}
          {!isCompact && item.id === 'dataset-explorer' && (
            <span className="font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
              {datasetCount}
            </span>
          )}
        </button>
      );
    });

  const renderContent = (isMobile: boolean) => {
    const isCompact = !isMobile && collapsed;

    return (
      <div className="flex flex-col h-full bg-white dark:bg-[#0A0F1D] border-r border-slate-200/80 dark:border-slate-800/80">
        {/* Brand Header */}
        <div
          className={`h-16 flex items-center border-b border-slate-200/80 dark:border-slate-800/80 px-4 ${
            isCompact ? 'justify-center' : 'justify-between'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelect('overview')}
            className="flex items-center gap-3 text-left focus:outline-none cursor-pointer min-w-0 group"
          >
            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 dark:from-indigo-500 dark:to-violet-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-indigo-600/20">
              <svg
                viewBox="0 0 24 24"
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                aria-hidden="true"
              >
                <path d="M4 19V12" strokeLinecap="round" />
                <path d="M9.5 19V5" strokeLinecap="round" />
                <path d="M15 19V8.5" strokeLinecap="round" />
                <path d="M20 19V14" strokeLinecap="round" />
              </svg>
            </span>
            {!isCompact && (
              <span className="min-w-0">
                <span className="block text-sm font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap leading-tight">
                  TitleAnalysis
                </span>
                <span className="block text-[11px] font-medium text-indigo-600 dark:text-indigo-400 whitespace-nowrap leading-tight mt-0.5">
                  Studio
                </span>
              </span>
            )}
          </button>

          {isMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav
          className="flex-1 px-3 py-4 space-y-5 overflow-y-auto"
          aria-label="Primary navigation"
        >
          <div className="space-y-1">
            {!isCompact && (
              <p className="px-3 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Analytics
              </p>
            )}
            {renderNavGroup(ANALYTICS_ITEMS, isCompact)}
          </div>

          <div className="space-y-1 pt-3 border-t border-slate-100 dark:border-slate-800/70">
            {!isCompact && (
              <p className="px-3 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Studio &amp; AI
              </p>
            )}
            {renderNavGroup(STUDIO_ITEMS, isCompact)}
          </div>

          <div className="space-y-1 pt-3 border-t border-slate-100 dark:border-slate-800/70">
            {!isCompact && (
              <p className="px-3 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Data &amp; Outputs
              </p>
            )}
            {renderNavGroup(SYSTEM_ITEMS, isCompact)}
          </div>
        </nav>

        {/* Collapse Footer (Desktop) */}
        {!isMobile && (
          <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/80">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer ${
                isCompact ? 'justify-center' : ''
              }`}
            >
              {collapsed ? (
                <ChevronRight className="w-4 h-4 shrink-0" />
              ) : (
                <>
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">Collapse sidebar</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 no-print ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 w-64 max-w-[80vw] h-full shadow-2xl">
            {renderContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
