import React, { useRef, useState } from 'react';
import {
  Download,
  Monitor,
  Moon,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppSettings, DatasetEntry, ThemeMode } from '../types/analysis';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import {
  WorkspaceBackupPayload,
  validateAndParseWorkspaceBackup,
} from '../lib/workspaceBackup';

interface SettingsPageProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetSettings: () => void;
  datasets: DatasetEntry[];
  customDatasetCount: number;
  variationCount: number;
  collectionCount: number;
  historyCount: number;
  onClearCustomDatasets: () => void;
  onClearHistory: () => void;
  onExportWorkspace: () => void;
  onRestoreWorkspace: (backup: WorkspaceBackupPayload) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onUpdateSettings,
  onResetSettings,
  datasets,
  customDatasetCount,
  variationCount,
  collectionCount,
  historyCount,
  onClearCustomDatasets,
  onClearHistory,
  onExportWorkspace,
  onRestoreWorkspace,
  onNotify,
}) => {
  const [confirmAction, setConfirmAction] = useState<
    'reset' | 'datasets' | 'history' | 'restore' | null
  >(null);
  const [pendingBackup, setPendingBackup] = useState<WorkspaceBackupPayload | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const handleBackupFileSelected = async (file: File) => {
    try {
      const rawText = await file.text();
      const parsed = validateAndParseWorkspaceBackup(rawText);
      if (!parsed.ok) {
        onNotify('error', 'Invalid Backup File', parsed.error);
        return;
      }
      setPendingBackup(parsed.data);
      setConfirmAction('restore');
    } catch {
      onNotify('error', 'Could not read backup file');
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <section className="surface-card rounded-xl p-6">
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
          Workspace Settings
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Preferences are saved automatically in your browser.
        </p>

        {/* Appearance */}
        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800/80">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Appearance
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Choose Light, Dark, or follow your operating system preference.
          </p>

          <div className="mt-3 grid grid-cols-3 gap-3 max-w-md">
            {(
              [
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'system', label: 'System', icon: Monitor },
              ] as Array<{
                id: ThemeMode;
                label: string;
                icon: React.ComponentType<{ className?: string }>;
              }>
            ).map((opt) => {
              const Icon = opt.icon;
              const active = settings.theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: opt.id })}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Default Dataset & CSV Preferences */}
        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800/80 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Dataset &amp; Chart Defaults
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Default Dataset on Startup
              </span>
              <select
                value={settings.defaultDatasetId}
                onChange={(e) =>
                  onUpdateSettings({ defaultDatasetId: e.target.value })
                }
                className="mt-1.5 w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {datasets.map((ds) => (
                  <option key={ds.id} value={ds.id}>
                    {ds.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Default CSV Encoding
              </span>
              <select
                value={settings.defaultCsvEncoding}
                onChange={(e) =>
                  onUpdateSettings({
                    defaultCsvEncoding: e.target.value as 'utf-8' | 'iso-8859-1',
                  })
                }
                className="mt-1.5 w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono cursor-pointer"
              >
                <option value="iso-8859-1">latin1 (ISO-8859-1)</option>
                <option value="utf-8">UTF-8</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
            <label className="block text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Default Histogram Bins:{' '}
                <span className="font-mono tabular-nums">
                  {settings.defaultBinCount}
                </span>
              </span>
              <input
                type="range"
                min={5}
                max={40}
                value={settings.defaultBinCount}
                onChange={(e) =>
                  onUpdateSettings({ defaultBinCount: Number(e.target.value) })
                }
                className="mt-2 w-full accent-indigo-600 dark:accent-indigo-400 cursor-pointer"
              />
            </label>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.defaultShowKde}
                onChange={(e) =>
                  onUpdateSettings({ defaultShowKde: e.target.checked })
                }
                className="rounded accent-indigo-600 w-4 h-4"
              />
              <span>Enable KDE curve by default</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.defaultShowMarkers}
                onChange={(e) =>
                  onUpdateSettings({ defaultShowMarkers: e.target.checked })
                }
                className="rounded accent-indigo-600 w-4 h-4"
              />
              <span>Show Mean &amp; Median lines</span>
            </label>
          </div>
        </div>

        {/* Workspace Backup & Restore */}
        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Workspace Backup &amp; Restore (Local JSON)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Save all custom datasets ({customDatasetCount}), Title Studio variations (
              {variationCount}), saved collections ({collectionCount}), history ({historyCount}),
              metric snapshots, A/B experiment logs, brand voice rules, filter presets, thumbnail
              drafts, stop words, scoring weights, and preferences into a single portable JSON file.
            </p>
          </div>

          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleBackupFileSelected(f);
              e.target.value = '';
            }}
            className="hidden"
            aria-label="Restore workspace backup JSON file"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onExportWorkspace}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Workspace Backup JSON
            </button>

            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              Restore from Backup JSON
            </button>
          </div>
        </div>

        {/* Data Management */}
        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Data Management
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={customDatasetCount === 0}
              onClick={() => setConfirmAction('datasets')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove Custom Datasets ({customDatasetCount})
            </button>

            <button
              type="button"
              disabled={historyCount === 0}
              onClick={() => setConfirmAction('history')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Title History ({historyCount})
            </button>

            <button
              type="button"
              onClick={() => setConfirmAction('reset')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Preferences
            </button>
          </div>
        </div>

        {/* Application Info */}
        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400 space-y-1">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Application Information
          </h2>
          <p>
            TitleAnalysis Studio processes CSV files, descriptive statistics,
            KDE curves, and title checks entirely inside your browser.
          </p>
          <p>
            Character length uses Unicode code-point counting matching Python 3{' '}
            <code className="font-mono">len(title)</code>.
          </p>
        </div>
      </section>

      <ConfirmDialog
        open={confirmAction !== null}
        title={
          confirmAction === 'restore'
            ? 'Restore workspace from backup?'
            : confirmAction === 'reset'
              ? 'Reset workspace preferences?'
              : confirmAction === 'datasets'
                ? 'Remove all custom datasets?'
                : 'Clear title analysis history?'
        }
        description={
          confirmAction === 'restore' && pendingBackup
            ? `Replaces current custom datasets, variations, collections, history, stop words, scoring weights, and preferences with backup exported ${pendingBackup.exportedAt.slice(0, 10)} (${pendingBackup.customDatasets.length} custom datasets, ${pendingBackup.variations.length} variations, ${pendingBackup.collections.length} collections). Built-in datasets remain intact.`
            : confirmAction === 'reset'
              ? 'Restores theme, default dataset, bin count, and encoding preferences to defaults.'
              : confirmAction === 'datasets'
                ? 'Deletes all user-imported and manual datasets from local storage. Built-in datasets remain.'
                : 'Deletes all saved title analyses from Title Studio history.'
        }
        confirmLabel={confirmAction === 'restore' ? 'Restore Backup' : 'Confirm'}
        destructive={confirmAction === 'datasets' || confirmAction === 'history'}
        onConfirm={() => {
          if (confirmAction === 'restore' && pendingBackup) {
            void onRestoreWorkspace(pendingBackup);
            setPendingBackup(null);
          } else if (confirmAction === 'reset') onResetSettings();
          else if (confirmAction === 'datasets') onClearCustomDatasets();
          else if (confirmAction === 'history') onClearHistory();
          setConfirmAction(null);
        }}
        onCancel={() => {
          setPendingBackup(null);
          setConfirmAction(null);
        }}
      />
    </div>
  );
};
