import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  PlayCircle,
  X,
} from 'lucide-react';
import { PageId } from '../../types/analysis';

interface OnboardingTourModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: PageId) => void;
  onTrySampleWorkflow: () => void;
}

interface TourStep {
  title: string;
  subtitle: string;
  summary: string;
  checklist: string[];
  targetPage: PageId;
  targetLabel: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    title: '1. Import Channel Feeds or CSV Datasets',
    subtitle: 'Bring your own video catalog or niche templates in seconds',
    summary:
      'Start with real channel data by importing YouTube RSS feeds, pasting watch URLs, or uploading studio CSV exports. All analytics, charts, and scoring adapt automatically to the active dataset.',
    checklist: [
      'Open Dataset Explorer to import YouTube RSS feeds or paste up to 25 watch URLs.',
      'Download niche CSV templates if you want ready-to-edit date & view columns.',
      'Merge multiple CSV exports into one unified channel archive.',
    ],
    targetPage: 'dataset-explorer',
    targetLabel: 'Open Dataset Explorer',
  },
  {
    title: '2. Benchmark Competitors & Spot Topic Gaps',
    subtitle: 'Track multiple YouTube channels side by side',
    summary:
      'Save competitor YouTube RSS feeds inside Dataset Comparison, refresh them with one click, and compare hook archetypes, content pillars, keyword gaps, and upload cadence overlap.',
    checklist: [
      'Paste competitor @handles or UC... channel IDs in Tracked Competitor Feeds.',
      'Use the Topic Gap Matrix to spot high-frequency topics competitors cover that you miss.',
      'Check Weekday Overlap and export a full Competitor Audit in HTML or PDF.',
    ],
    targetPage: 'comparison',
    targetLabel: 'Open Competitor Comparison',
  },
  {
    title: '3. Craft Titles & Visual Packaging Together',
    subtitle: 'Preview Desktop, Mobile, Shorts & inspect thumbnail contrast',
    summary:
      'Title Studio scores draft titles against your channel sweet spot and shows Desktop Home, Mobile Feed, and Shorts 9:16 truncation simultaneously alongside uploaded thumbnail contrast checks.',
    checklist: [
      'Upload a thumbnail draft to verify luminance, clutter, and WCAG overlay contrast.',
      'Run AI Thumbnail Concepts to generate complementary 1–4 word overlay text angles.',
      'Verify title-vs-thumbnail redundancy so you never repeat the same phrase twice.',
    ],
    targetPage: 'title-studio',
    targetLabel: 'Open Title Studio',
  },
  {
    title: '4. Pre-Publish Readiness & Packaging Pipeline',
    subtitle: 'Move concepts cleanly from idea to QA-ready draft',
    summary:
      'Check reading grade level, 1-second glance scannability, brand voice guardrails, and save title + thumbnail pairs into the 5-stage Video Packaging Pipeline.',
    checklist: [
      'Run the Readiness & Audits tab to catch clipping, passive wording, or duplicate topics.',
      'Save drafts into Packaging Pipeline stages: Idea → Drafting → Ready → A/B Testing.',
      'Launch a live A/B test directly from any pipeline card in one click.',
    ],
    targetPage: 'title-studio',
    targetLabel: 'Open Pipeline in Studio',
  },
  {
    title: '5. Track Live A/B Experiments & Back Up Locally',
    subtitle: 'Log real performance checkpoints and export full reports',
    summary:
      'Monitor running A/B title experiments with multi-checkpoint CTR and watch-share trajectories, inspect 30-day length trends, and export portable Workspace Backup JSON files.',
    checklist: [
      'Add timed check-ins to live A/B tests in the Variations & A/B Lab tab.',
      'Visit Report Center to export executive HTML/PDF audits with all charts.',
      'Back up datasets, tracked channels, pipeline cards, and experiments in Settings.',
    ],
    targetPage: 'reports',
    targetLabel: 'Open Report Center',
  },
];

export const OnboardingTourModal: React.FC<OnboardingTourModalProps> = ({
  open,
  onClose,
  onNavigate,
  onTrySampleWorkflow,
}) => {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const step = TOUR_STEPS[stepIdx];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-tour-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1324] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2
                id="guided-tour-title"
                className="text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                Interactive Creator Workflow Walkthrough
              </h2>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Step {stepIdx + 1} of {TOUR_STEPS.length}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guided tour"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="px-6 pt-4 flex items-center gap-1.5">
          {TOUR_STEPS.map((s, idx) => (
            <button
              key={s.title}
              type="button"
              onClick={() => setStepIdx(idx)}
              aria-label={`Jump to step ${idx + 1}: ${s.title}`}
              className={`h-1.5 flex-1 rounded-full transition-colors cursor-pointer ${
                idx <= stepIdx
                  ? 'bg-indigo-600 dark:bg-indigo-400'
                  : 'bg-slate-200 dark:bg-slate-800'
              }`}
            />
          ))}
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <div>
            <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              {step.subtitle}
            </p>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50 mt-0.5">
              {step.title}
            </h3>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {step.summary}
          </p>

          <ul className="space-y-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4">
            {step.checklist.map((line) => (
              <li
                key={line}
                className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                <span>{line}</span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onTrySampleWorkflow();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <PlayCircle className="w-3.5 h-3.5" />
              Try Sample Creator Workflow
            </button>

            <button
              type="button"
              onClick={() => {
                onNavigate(step.targetPage);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <span>{step.targetLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Footer Controls */}
        <div className="px-6 py-3.5 bg-slate-50/80 dark:bg-slate-900/60 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Previous
          </button>

          {stepIdx < TOUR_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
            >
              <span>Next Step</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
            >
              Finish Tour
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
