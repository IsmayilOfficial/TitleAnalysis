import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  GitCompare,
  Layers,
  Pencil,
  PenTool,
  Plus,
  Scissors,
  Search,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DatasetEntry, ExplorerFilterPreset, FullStats, PageId } from '../types/analysis';
import {
  DeduplicationStrategy,
  MAX_CSV_ROWS,
  ParsedCsvResult,
  decodeCsvBuffer,
  extractTitlesFromParsedCsv,
  parseCsvText,
} from '../lib/csvParser';
import { getCodePointLength } from '../lib/titleAnalysis';
import {
  buildSlicedDatasetEntry,
  cleanAndSliceDataset,
  mergeMultipleDatasets,
  recomputeDatasetQuality,
  switchDatasetOutcomeColumn,
} from '../lib/datasetTransform';
import {
  exportDatasetRecordsCsv,
  exportSampleYouTubeCsv,
} from '../lib/exportUtils';
import {
  NICHE_CSV_TEMPLATES,
  buildNicheTemplateCsv,
  downloadNicheTemplateCsv,
} from '../lib/youtubeImport';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { MetricSnapshotsCard } from '../components/explorer/MetricSnapshotsCard';
import { YouTubeImportCard } from '../components/explorer/YouTubeImportCard';
import { loadExplorerPresets, saveExplorerPresets } from '../lib/storage';

interface StagedCsv {
  fileName: string;
  buffer: ArrayBuffer;
  encoding: 'utf-8' | 'iso-8859-1';
  delimiter: string;
  parsed: ParsedCsvResult;
  columnIndex: number;
  dateColumnIndex: number | null;
  outcomeColumnIndex: number | null;
}

interface DatasetExplorerPageProps {
  datasets: DatasetEntry[];
  activeDataset: DatasetEntry;
  stats: FullStats | null;
  defaultEncoding: 'utf-8' | 'iso-8859-1';
  globalSearch: string;
  onGlobalSearchChange: (q: string) => void;
  onSelectDataset: (id: string) => void;
  onAddDataset: (entry: DatasetEntry) => void;
  onUpdateDataset: (entry: DatasetEntry) => void;
  onRemoveDataset: (id: string) => void;
  onSendTitleToStudio: (title: string) => void;
  onNavigate: (page: PageId) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const DatasetExplorerPage: React.FC<DatasetExplorerPageProps> = ({
  datasets,
  activeDataset,
  stats,
  defaultEncoding,
  globalSearch,
  onGlobalSearchChange,
  onSelectDataset,
  onAddDataset,
  onUpdateDataset,
  onRemoveDataset,
  onSendTitleToStudio,
  onNavigate,
  onNotify,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [stagedCsv, setStagedCsv] = useState<StagedCsv | null>(null);
  const [deduplicateOnImport, setDeduplicateOnImport] = useState(false);
  const [dedupStrategy, setDedupStrategy] = useState<DeduplicationStrategy>('first');
  const [csvError, setCsvError] = useState<string | null>(null);
  const [manualName, setManualName] = useState('');
  const [manualLines, setManualLines] = useState('');
  const [datasetSearch, setDatasetSearch] = useState('');
  const [sortBy, setSortBy] = useState<'order' | 'length-asc' | 'length-desc'>('order');
  const [pageSize, setPageSize] = useState(100);
  const [datasetToDelete, setDatasetToDelete] = useState<DatasetEntry | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Slice & Clean state
  const [sliceKeyword, setSliceKeyword] = useState('');
  const [sliceMinLen, setSliceMinLen] = useState('');
  const [sliceMaxLen, setSliceMaxLen] = useState('');
  const [sliceExcludeOutliers, setSliceExcludeOutliers] = useState(false);
  const [sliceTrimWhitespace, setSliceTrimWhitespace] = useState(true);
  const [sliceStripTags, setSliceStripTags] = useState(false);
  const [sliceDeduplicate, setSliceDeduplicate] = useState(false);
  const [sliceName, setSliceName] = useState('');
  const [explorerPresets, setExplorerPresets] = useState<ExplorerFilterPreset[]>(() =>
    loadExplorerPresets(),
  );
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetNameInput, setPresetNameInput] = useState('');

  const handleSaveExplorerPreset = () => {
    const name = presetNameInput.trim();
    if (!name) return;
    const preset: ExplorerFilterPreset = {
      id: `ep-${Date.now()}`,
      name,
      globalSearch,
      sliceKeyword,
      sliceMinLen,
      sliceMaxLen,
      sliceExcludeOutliers,
      sliceTrimWhitespace,
      sliceStripTags,
      sliceDeduplicate,
      createdAt: new Date().toISOString(),
    };
    const next = [preset, ...explorerPresets].slice(0, 30);
    setExplorerPresets(next);
    saveExplorerPresets(next);
    setPresetNameInput('');
    setSavingPreset(false);
    onNotify('success', `Saved Explorer preset "${name}"`);
  };

  const applyExplorerPreset = (p: ExplorerFilterPreset) => {
    onGlobalSearchChange(p.globalSearch);
    setSliceKeyword(p.sliceKeyword);
    setSliceMinLen(p.sliceMinLen);
    setSliceMaxLen(p.sliceMaxLen);
    setSliceExcludeOutliers(p.sliceExcludeOutliers);
    setSliceTrimWhitespace(p.sliceTrimWhitespace);
    setSliceStripTags(p.sliceStripTags);
    setSliceDeduplicate(p.sliceDeduplicate);
    onNotify('info', `Applied Explorer preset "${p.name}"`);
  };

  const deleteExplorerPreset = (id: string) => {
    const next = explorerPresets.filter((p) => p.id !== id);
    setExplorerPresets(next);
    saveExplorerPresets(next);
  };

  // Multi-dataset merge state (2+ datasets)
  const [selectedMergeIds, setSelectedMergeIds] = useState<string[]>(() => {
    const init = [datasets[0]?.id, datasets[1]?.id].filter(Boolean) as string[];
    return Array.from(new Set(init));
  });
  const [mergeDeduplicate, setMergeDeduplicate] = useState(true);
  const [mergeName, setMergeName] = useState('');
  const [selectedNicheTemplate, setSelectedNicheTemplate] = useState<
    (typeof NICHE_CSV_TEMPLATES)[number]['id']
  >(NICHE_CSV_TEMPLATES[0].id);
  const [stagedMultiCsv, setStagedMultiCsv] = useState<{
    fileCount: number;
    fileNames: string[];
    entries: DatasetEntry[];
  } | null>(null);
  const [multiCsvDedup, setMultiCsvDedup] = useState(true);

  // Inline row editing state
  const [editingRowId, setEditingRowId] = useState<number | null>(null);
  const [editingTitleValue, setEditingTitleValue] = useState('');

  // Dataset notes & tags inline editor
  const [editingMetaId, setEditingMetaId] = useState<string | null>(null);
  const [metaTagsInput, setMetaTagsInput] = useState('');
  const [metaNotesInput, setMetaNotesInput] = useState('');

  const stageFile = async (file: File) => {
    try {
      setCsvError(null);
      setStagedMultiCsv(null);
      const buffer = await file.arrayBuffer();
      const text = decodeCsvBuffer(buffer, defaultEncoding);
      const parsed = parseCsvText(text);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setCsvError('The selected CSV file contains no readable data rows.');
        return;
      }
      setDeduplicateOnImport(false);
      setDedupStrategy('first');
      setStagedCsv({
        fileName: file.name,
        buffer,
        encoding: defaultEncoding,
        delimiter: parsed.delimiter,
        parsed,
        columnIndex: parsed.suggestedTitleColumnIndex,
        dateColumnIndex: parsed.suggestedDateColumnIndex,
        outcomeColumnIndex: parsed.suggestedOutcomeColumnIndex,
      });
    } catch {
      setCsvError('Unable to read the selected CSV file.');
    }
  };

  const stageFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.size > 0);
    if (list.length === 0) return;
    if (list.length === 1) {
      await stageFile(list[0]);
      return;
    }

    try {
      setCsvError(null);
      setStagedCsv(null);
      const parsedEntries: DatasetEntry[] = [];
      const names: string[] = [];

      for (const file of list) {
        const buffer = await file.arrayBuffer();
        const text = decodeCsvBuffer(buffer, defaultEncoding);
        const parsed = parseCsvText(text);
        if (parsed.headers.length === 0 || parsed.rows.length === 0) continue;
        const ext = extractTitlesFromParsedCsv(
          parsed,
          parsed.suggestedTitleColumnIndex,
          defaultEncoding,
          {
            dateColumnIndex: parsed.suggestedDateColumnIndex,
            outcomeColumnIndex: parsed.suggestedOutcomeColumnIndex,
            deduplicateByTitle: false,
          },
        );
        if (ext.records.length === 0) continue;
        const now = new Date().toISOString();
        names.push(file.name);
        parsedEntries.push({
          id: `multi-${Date.now()}-${parsedEntries.length}`,
          name: file.name,
          description: `CSV batch part (${ext.records.length} titles)`,
          provenance: 'imported-csv',
          isBuiltIn: false,
          createdAt: now,
          updatedAt: now,
          lengths: ext.lengths,
          records: ext.records,
          quality: ext.quality,
          availableOutcomeColumns: ext.availableOutcomeColumns,
        });
      }

      if (parsedEntries.length === 0) {
        setCsvError('None of the selected CSV files contained readable title rows.');
        return;
      }

      if (parsedEntries.length === 1) {
        await stageFile(list[0]);
        return;
      }

      setStagedMultiCsv({
        fileCount: parsedEntries.length,
        fileNames: names,
        entries: parsedEntries,
      });
    } catch {
      setCsvError('Unable to read one or more of the selected CSV files.');
    }
  };

  const updateStagedParsing = (
    nextEncoding: 'utf-8' | 'iso-8859-1',
    nextDelimiter: string,
  ) => {
    if (!stagedCsv) return;
    const text = decodeCsvBuffer(stagedCsv.buffer, nextEncoding);
    const parsed = parseCsvText(
      text,
      nextDelimiter === 'auto' ? undefined : nextDelimiter,
    );
    setStagedCsv({
      ...stagedCsv,
      encoding: nextEncoding,
      delimiter: parsed.delimiter,
      parsed,
      columnIndex: Math.min(
        stagedCsv.columnIndex,
        Math.max(0, parsed.headers.length - 1),
      ),
      dateColumnIndex: parsed.suggestedDateColumnIndex,
      outcomeColumnIndex: parsed.suggestedOutcomeColumnIndex,
    });
  };

  const stagedExtraction = useMemo(() => {
    if (!stagedCsv) return null;
    return extractTitlesFromParsedCsv(
      stagedCsv.parsed,
      stagedCsv.columnIndex,
      stagedCsv.encoding,
      {
        dateColumnIndex: stagedCsv.dateColumnIndex,
        outcomeColumnIndex: stagedCsv.outcomeColumnIndex,
        deduplicateByTitle: deduplicateOnImport,
        deduplicationStrategy: dedupStrategy,
      },
    );
  }, [stagedCsv, deduplicateOnImport, dedupStrategy]);

  const handleCommitCsv = () => {
    if (!stagedCsv || !stagedExtraction) return;
    if (stagedExtraction.records.length === 0) {
      onNotify(
        'error',
        'No valid titles found',
        'Choose a different column or check your CSV content.',
      );
      return;
    }

    const dedupNote =
      stagedExtraction.quality.deduplicatedRows && stagedExtraction.quality.deduplicatedRows > 0
        ? `; ${stagedExtraction.quality.deduplicatedRows.toLocaleString()} duplicate rows collapsed`
        : '';

    const now = new Date().toISOString();
    const newEntry: DatasetEntry = {
      id: `csv-${Date.now()}`,
      name: stagedCsv.fileName,
      description: `Imported CSV dataset (${stagedExtraction.records.length.toLocaleString()} valid titles from column "${stagedExtraction.quality.titleColumn}"${dedupNote}).`,
      provenance: 'imported-csv',
      isBuiltIn: false,
      createdAt: now,
      updatedAt: now,
      lengths: stagedExtraction.lengths,
      records: stagedExtraction.records,
      quality: stagedExtraction.quality,
      availableOutcomeColumns: stagedExtraction.availableOutcomeColumns,
      rawCsvPreview: {
        headers: stagedCsv.parsed.headers,
        rows: stagedCsv.parsed.rows.slice(0, 10),
        selectedColumnIndex: stagedCsv.columnIndex,
      },
    };

    onAddDataset(newEntry);
    setStagedCsv(null);
    onNotify(
      'success',
      `Imported ${newEntry.name}`,
      `${newEntry.lengths.length.toLocaleString()} titles loaded${dedupNote}.`,
    );
  };

  const handleCreateManualDataset = (e: React.FormEvent) => {
    e.preventDefault();
    const rawLines = manualLines.split(/\r?\n/);
    const nonEmpty = rawLines.map((l) => l.trim()).filter((l) => l.length > 0);
    if (nonEmpty.length === 0) {
      onNotify('error', 'Enter at least one non-empty title line.');
      return;
    }

    const seen = new Set<string>();
    let duplicateCount = 0;
    const records = nonEmpty.map((title, id) => {
      if (seen.has(title)) duplicateCount++;
      else seen.add(title);
      return { id, title, length: getCodePointLength(title) };
    });

    const now = new Date().toISOString();
    const name = manualName.trim() || `Custom Title Batch (${records.length})`;
    const entry: DatasetEntry = {
      id: `manual-${Date.now()}`,
      name,
      description: `Manual text dataset (${records.length} title entries).`,
      provenance: 'manual-text',
      isBuiltIn: false,
      createdAt: now,
      updatedAt: now,
      lengths: records.map((r) => r.length),
      records,
      quality: {
        totalRowsDetected: rawLines.length,
        validCount: records.length,
        emptyRows: rawLines.length - nonEmpty.length,
        invalidRows: 0,
        duplicateCount,
        uniqueTitleCount: seen.size,
        truncated: false,
        maxRowLimit: MAX_CSV_ROWS,
        encoding: 'utf-8',
        titleColumn: 'manual_input',
      },
    };

    onAddDataset(entry);
    setManualName('');
    setManualLines('');
    onNotify('success', `Created "${name}"`, `${records.length} titles loaded.`);
  };

  const filteredDatasets = useMemo(() => {
    const q = datasetSearch.trim().toLowerCase();
    if (!q) return datasets;
    return datasets.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.provenance.toLowerCase().includes(q) ||
        (d.notes ?? '').toLowerCase().includes(q) ||
        (d.tags ?? []).some((t) => t.toLowerCase().includes(q)),
    );
  }, [datasets, datasetSearch]);

  const filteredRecords = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    const base = q
      ? activeDataset.records.filter((r) => r.title.toLowerCase().includes(q))
      : activeDataset.records;

    if (sortBy === 'length-asc') {
      return [...base].sort((a, b) => a.length - b.length);
    }
    if (sortBy === 'length-desc') {
      return [...base].sort((a, b) => b.length - a.length);
    }
    return base;
  }, [activeDataset.records, globalSearch, sortBy]);

  const slicePreview = useMemo(() => {
    const minParsed = sliceMinLen.trim() === '' ? null : Number(sliceMinLen);
    const maxParsed = sliceMaxLen.trim() === '' ? null : Number(sliceMaxLen);
    return cleanAndSliceDataset(activeDataset, {
      keyword: sliceKeyword,
      minLen: minParsed !== null && Number.isFinite(minParsed) ? minParsed : null,
      maxLen: maxParsed !== null && Number.isFinite(maxParsed) ? maxParsed : null,
      excludeOutliers: sliceExcludeOutliers,
      trimWhitespace: sliceTrimWhitespace,
      stripChannelTags: sliceStripTags,
      deduplicate: sliceDeduplicate,
    });
  }, [
    activeDataset,
    sliceKeyword,
    sliceMinLen,
    sliceMaxLen,
    sliceExcludeOutliers,
    sliceTrimWhitespace,
    sliceStripTags,
    sliceDeduplicate,
  ]);

  const handleSaveSlicedDataset = (e: React.FormEvent) => {
    e.preventDefault();
    if (slicePreview.afterCount === 0) {
      onNotify('error', 'No rows remain after filtering', 'Relax your filter criteria to save a dataset.');
      return;
    }
    const entry = buildSlicedDatasetEntry(
      activeDataset,
      slicePreview,
      sliceName || `${activeDataset.name} (Cleaned)`,
    );
    onAddDataset(entry);
    setSliceName('');
    onNotify(
      'success',
      `Saved "${entry.name}"`,
      `${slicePreview.beforeCount.toLocaleString()} → ${slicePreview.afterCount.toLocaleString()} rows`,
    );
  };

  const multiCsvPreview = useMemo(() => {
    if (!stagedMultiCsv || stagedMultiCsv.entries.length < 2) return null;
    return mergeMultipleDatasets(stagedMultiCsv.entries, {
      name: `Combined CSVs (${stagedMultiCsv.fileCount} files)`,
      deduplicate: multiCsvDedup,
    });
  }, [stagedMultiCsv, multiCsvDedup]);

  const handleCommitMultiCsv = (appendToActive: boolean) => {
    if (!multiCsvPreview || !stagedMultiCsv) return;
    if (appendToActive) {
      if (activeDataset.isBuiltIn || activeDataset.records.length === 0) {
        onNotify(
          'error',
          'Cannot append into built-in baseline',
          'Switch to an imported dataset first or import as a new combined dataset.',
        );
        return;
      }
      const combined = mergeMultipleDatasets(
        [activeDataset, ...stagedMultiCsv.entries],
        {
          name: activeDataset.name,
          deduplicate: multiCsvDedup,
        },
      );
      onUpdateDataset({
        ...activeDataset,
        updatedAt: new Date().toISOString(),
        records: combined.entry.records,
        lengths: combined.entry.lengths,
        quality: combined.entry.quality,
      });
      setStagedMultiCsv(null);
      onNotify(
        'success',
        `Appended ${stagedMultiCsv.fileCount} CSVs into "${activeDataset.name}"`,
        `${combined.entry.lengths.length.toLocaleString()} total rows`,
      );
      return;
    }

    onAddDataset(multiCsvPreview.entry);
    setStagedMultiCsv(null);
    onNotify(
      'success',
      `Imported "${multiCsvPreview.entry.name}"`,
      `${multiCsvPreview.entry.lengths.length.toLocaleString()} titles combined from ${stagedMultiCsv.fileCount} CSV files.`,
    );
  };

  const handleLoadNicheTemplate = () => {
    const built = buildNicheTemplateCsv(selectedNicheTemplate);
    const parsed = parseCsvText(built.csv, ',');
    const ext = extractTitlesFromParsedCsv(
      parsed,
      parsed.suggestedTitleColumnIndex,
      'utf-8',
      {
        dateColumnIndex: parsed.suggestedDateColumnIndex,
        outcomeColumnIndex: parsed.suggestedOutcomeColumnIndex,
      },
    );
    const meta = NICHE_CSV_TEMPLATES.find((t) => t.id === selectedNicheTemplate);
    const now = new Date().toISOString();
    const entry: DatasetEntry = {
      id: `niche-${Date.now()}`,
      name: meta?.label ?? 'Niche Sample',
      description: `${meta?.description ?? 'Sample niche CSV template'} (${ext.records.length} rows).`,
      provenance: 'imported-csv',
      isBuiltIn: false,
      createdAt: now,
      updatedAt: now,
      lengths: ext.lengths,
      records: ext.records,
      quality: ext.quality,
      availableOutcomeColumns: ext.availableOutcomeColumns,
    };
    onAddDataset(entry);
    onNotify('success', `Loaded "${entry.name}"`, `${entry.records.length} sample titles ready.`);
  };

  const selectedMergeSources = useMemo(
    () =>
      selectedMergeIds
        .map((id) => datasets.find((d) => d.id === id))
        .filter((d): d is DatasetEntry => Boolean(d)),
    [datasets, selectedMergeIds],
  );

  const mergePreview = useMemo(() => {
    if (selectedMergeSources.length < 2) return null;
    return mergeMultipleDatasets(selectedMergeSources, {
      name: mergeName,
      deduplicate: mergeDeduplicate,
    });
  }, [selectedMergeSources, mergeName, mergeDeduplicate]);

  const toggleMergeSelection = (id: string) => {
    setSelectedMergeIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleCommitMerge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mergePreview || selectedMergeSources.length < 2) {
      onNotify('error', 'Select at least two datasets to merge.');
      return;
    }
    onAddDataset(mergePreview.entry);
    setMergeName('');
    onNotify(
      'success',
      `Merged ${selectedMergeSources.length} datasets into "${mergePreview.entry.name}"`,
      `${mergePreview.entry.lengths.length.toLocaleString()} combined rows`,
    );
  };

  const handleStartEditRow = (rowId: number, currentTitle: string) => {
    setEditingRowId(rowId);
    setEditingTitleValue(currentTitle);
  };

  const handleSaveEditRow = (rowId: number) => {
    const cleaned = editingTitleValue.trim();
    if (!cleaned) {
      onNotify('error', 'Title cannot be empty.');
      return;
    }
    const nextRecords = activeDataset.records.map((r) =>
      r.id === rowId ? { ...r, title: cleaned, length: getCodePointLength(cleaned) } : r,
    );
    const updated: DatasetEntry = {
      ...activeDataset,
      records: nextRecords,
      lengths: nextRecords.map((r) => r.length),
      quality: recomputeDatasetQuality(nextRecords, activeDataset.quality),
    };
    onUpdateDataset(updated);
    setEditingRowId(null);
    setEditingTitleValue('');
    onNotify('success', 'Updated title row', `New length: ${getCodePointLength(cleaned)} chars`);
  };

  const handleDeleteRow = (rowId: number) => {
    const deleteIdx = activeDataset.records.findIndex((r) => r.id === rowId);
    const nextRecords = activeDataset.records.filter((r) => r.id !== rowId);
    let nextAvailableOutcomeColumns = activeDataset.availableOutcomeColumns;
    if (deleteIdx >= 0 && activeDataset.availableOutcomeColumns) {
      nextAvailableOutcomeColumns = {};
      for (const [col, vals] of Object.entries(activeDataset.availableOutcomeColumns)) {
        nextAvailableOutcomeColumns[col] = vals.filter((_, idx) => idx !== deleteIdx);
      }
    }
    const updated: DatasetEntry = {
      ...activeDataset,
      records: nextRecords,
      lengths: nextRecords.map((r) => r.length),
      quality: recomputeDatasetQuality(nextRecords, activeDataset.quality),
      availableOutcomeColumns: nextAvailableOutcomeColumns,
    };
    onUpdateDataset(updated);
    if (editingRowId === rowId) {
      setEditingRowId(null);
      setEditingTitleValue('');
    }
    onNotify('info', 'Removed title row', `${nextRecords.length.toLocaleString()} rows remaining`);
  };

  return (
    <div className="space-y-6">
      {/* CSV Dropzone & Manual Creator */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Dropzone */}
        <section className="xl:col-span-7 surface-card rounded-xl p-6">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                Dataset Explorer &amp; CSV Importer
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Import YouTube CSV files up to{' '}
                <span className="font-mono tabular-nums">
                  {MAX_CSV_ROWS.toLocaleString()}
                </span>{' '}
                rows with IndexedDB persistence, date mapping, and column validation.
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            multiple
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void stageFiles(e.target.files);
              }
              e.target.value = '';
            }}
            className="hidden"
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                void stageFiles(e.dataTransfer.files);
              }
            }}
            className={`mt-5 border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30'
                : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-600'
            }`}
          >
            <Upload className="w-8 h-8 mx-auto text-indigo-600 dark:text-indigo-400 mb-2.5" />
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Drag and drop one or multiple CSV files here
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Drop 1 CSV for custom column mapping, or drop 2+ CSVs to auto-merge/append into one dataset.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg transition-colors cursor-pointer"
              >
                Browse CSV File(s)
              </button>
              <button
                type="button"
                onClick={() => {
                  const filename = exportSampleYouTubeCsv();
                  onNotify(
                    'success',
                    'Downloaded Sample CSV',
                    `${filename} (30 titles with dates & views)`,
                  );
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Sample CSV
              </button>
            </div>
          </div>

          {/* Sample Niche CSV Templates */}
          <div className="mt-4 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="min-w-0">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                Sample Niche CSV Templates
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {NICHE_CSV_TEMPLATES.find((t) => t.id === selectedNicheTemplate)?.description}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={selectedNicheTemplate}
                onChange={(e) =>
                  setSelectedNicheTemplate(
                    e.target.value as (typeof NICHE_CSV_TEMPLATES)[number]['id'],
                  )
                }
                aria-label="Select sample niche CSV template"
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {NICHE_CSV_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const res = downloadNicheTemplateCsv(selectedNicheTemplate);
                  onNotify('success', 'Downloaded niche CSV template', `${res.filename} (${res.rowCount} rows)`);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
              >
                <Download className="w-3 h-3" />
                CSV
              </button>
              <button
                type="button"
                onClick={handleLoadNicheTemplate}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Load
              </button>
            </div>
          </div>

          {csvError && (
            <div className="mt-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {csvError}
            </div>
          )}
        </section>

        {/* Manual Paste Creator */}
        <section className="xl:col-span-5 surface-card rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Quick Batch Paste
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Create an interactive dataset directly from pasted video titles (one per line).
          </p>

          <form onSubmit={handleCreateManualDataset} className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="manual-ds-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Dataset Name
              </label>
              <input
                id="manual-ds-name"
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="e.g. Channel Q4 Title Candidates"
                className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="manual-ds-lines"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Titles (one per line)
              </label>
              <textarea
                id="manual-ds-lines"
                rows={4}
                value={manualLines}
                onChange={(e) => setManualLines(e.target.value)}
                placeholder="Paste titles here..."
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-indigo-500 hover:bg-slate-800 dark:hover:bg-indigo-600 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Dataset
            </button>
          </form>
        </section>
      </div>

      {/* Multi-CSV Combine Banner */}
      {stagedMultiCsv && multiCsvPreview && (
        <section className="surface-card ring-1 ring-indigo-500/25 dark:ring-indigo-400/25 rounded-xl p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Multi-CSV Batch Ready ({stagedMultiCsv.fileCount} files)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {stagedMultiCsv.fileNames.join(', ')} —{' '}
                <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                  {multiCsvPreview.entry.lengths.length.toLocaleString()} combined titles
                </span>
                {multiCsvPreview.removedDuplicates > 0
                  ? ` (${multiCsvPreview.removedDuplicates.toLocaleString()} duplicates skipped)`
                  : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setStagedMultiCsv(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              {!activeDataset.isBuiltIn && activeDataset.records.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleCommitMultiCsv(true)}
                  className="px-3.5 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
                >
                  Append to Active ({activeDataset.name})
                </button>
              )}
              <button
                type="button"
                onClick={() => handleCommitMultiCsv(false)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Save Combined Dataset
              </button>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={multiCsvDedup}
              onChange={(e) => setMultiCsvDedup(e.target.checked)}
              className="rounded accent-indigo-600 w-3.5 h-3.5"
            />
            <span>Deduplicate exact titles across the combined CSV files</span>
          </label>
        </section>
      )}

      {/* YouTube RSS Feed & Watch URL Importer */}
      <YouTubeImportCard
        activeDataset={activeDataset}
        onAddDataset={onAddDataset}
        onUpdateDataset={onUpdateDataset}
        onSendTitleToStudio={onSendTitleToStudio}
        onNavigate={onNavigate}
        onNotify={onNotify}
      />

      {/* Staged CSV Mapping & Validation Preview */}
      {stagedCsv && stagedExtraction && (
        <section className="surface-card ring-1 ring-indigo-500/25 dark:ring-indigo-400/25 rounded-xl p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Configure Import: {stagedCsv.fileName}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Map your title column plus optional date and outcome columns for Trend Analysis
                  and Scoring.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStagedCsv(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCommitCsv}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Import {stagedExtraction.records.length.toLocaleString()} Titles
              </button>
            </div>
          </div>

          {stagedExtraction.quality.truncated && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                File exceeded the browser processing limit of {MAX_CSV_ROWS.toLocaleString()} rows.
                Detected {stagedExtraction.quality.totalRowsDetected.toLocaleString()} rows;
                importing the first {MAX_CSV_ROWS.toLocaleString()} rows.
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>Encoding:</span>
              <select
                value={stagedCsv.encoding}
                onChange={(e) =>
                  updateStagedParsing(
                    e.target.value as 'utf-8' | 'iso-8859-1',
                    stagedCsv.delimiter,
                  )
                }
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
              >
                <option value="iso-8859-1">latin1 (ISO-8859-1)</option>
                <option value="utf-8">UTF-8</option>
              </select>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>Delimiter:</span>
              <select
                value={stagedCsv.delimiter}
                onChange={(e) => updateStagedParsing(stagedCsv.encoding, e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
              >
                <option value=",">Comma (,)</option>
                <option value=";">Semicolon (;)</option>
                <option value={'\t'}>Tab (\t)</option>
              </select>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>Title Column:</span>
              <select
                value={stagedCsv.columnIndex}
                onChange={(e) =>
                  setStagedCsv({
                    ...stagedCsv,
                    columnIndex: Number(e.target.value),
                  })
                }
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
              >
                {stagedCsv.parsed.headers.map((h, idx) => (
                  <option key={`${h}-${idx}`} value={idx}>
                    {h}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>Date Column (optional):</span>
              <select
                value={stagedCsv.dateColumnIndex ?? -1}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setStagedCsv({
                    ...stagedCsv,
                    dateColumnIndex: val >= 0 ? val : null,
                  });
                }}
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
              >
                <option value={-1}>None</option>
                {stagedCsv.parsed.headers.map((h, idx) => (
                  <option key={`dt-${h}-${idx}`} value={idx}>
                    {h}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>Outcome Column (optional):</span>
              <select
                value={stagedCsv.outcomeColumnIndex ?? -1}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setStagedCsv({
                    ...stagedCsv,
                    outcomeColumnIndex: val >= 0 ? val : null,
                  });
                }}
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-slate-100"
              >
                <option value={-1}>None</option>
                {stagedCsv.parsed.headers.map((h, idx) => (
                  <option key={`out-${h}-${idx}`} value={idx}>
                    {h}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* One-Click Duplicate Title Removal */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-xs">
            <label className="flex items-center gap-2.5 font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={deduplicateOnImport}
                onChange={(e) => setDeduplicateOnImport(e.target.checked)}
                className="rounded accent-indigo-600 w-4 h-4"
              />
              <span>
                Remove duplicate titles on import{' '}
                {stagedExtraction.quality.duplicateCount > 0 ? (
                  <span className="font-mono text-indigo-600 dark:text-indigo-400">
                    ({stagedExtraction.quality.duplicateCount.toLocaleString()} duplicate
                    {stagedExtraction.quality.duplicateCount === 1 ? '' : 's'} detected)
                  </span>
                ) : (
                  <span className="text-slate-400">(0 duplicates detected)</span>
                )}
              </span>
            </label>

            {deduplicateOnImport && (
              <label className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                <span>Keep row:</span>
                <select
                  value={dedupStrategy}
                  onChange={(e) => setDedupStrategy(e.target.value as DeduplicationStrategy)}
                  aria-label="Duplicate resolution strategy"
                  className="px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <option value="first">First occurrence</option>
                  {stagedCsv.outcomeColumnIndex !== null && (
                    <option value="highest-outcome">Highest outcome value</option>
                  )}
                  {stagedCsv.dateColumnIndex !== null && (
                    <option value="latest-date">Most recent date</option>
                  )}
                </select>
              </label>
            )}
          </div>

          {/* Import Validation Feedback */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 pt-2 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Rows Detected</div>
              <div className="font-mono tabular-nums font-semibold text-sm text-slate-900 dark:text-slate-100 mt-0.5">
                {stagedExtraction.quality.totalRowsDetected.toLocaleString()}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">
                {deduplicateOnImport ? 'Unique Titles Kept' : 'Valid Titles'}
              </div>
              <div className="font-mono tabular-nums font-semibold text-sm text-emerald-600 dark:text-emerald-400 mt-0.5">
                {stagedExtraction.quality.validCount.toLocaleString()}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Invalid / Blank</div>
              <div className="font-mono tabular-nums font-semibold text-sm text-slate-900 dark:text-slate-100 mt-0.5">
                {stagedExtraction.quality.invalidRows.toLocaleString()}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Empty Rows</div>
              <div className="font-mono tabular-nums font-semibold text-sm text-slate-900 dark:text-slate-100 mt-0.5">
                {stagedExtraction.quality.emptyRows.toLocaleString()}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">
                {deduplicateOnImport ? 'Duplicates Removed' : 'Duplicates'}
              </div>
              <div className="font-mono tabular-nums font-semibold text-sm text-slate-900 dark:text-slate-100 mt-0.5">
                {deduplicateOnImport
                  ? (stagedExtraction.quality.deduplicatedRows ?? 0).toLocaleString()
                  : stagedExtraction.quality.duplicateCount.toLocaleString()}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Dated / Outcome</div>
              <div className="font-mono tabular-nums font-semibold text-sm text-indigo-600 dark:text-indigo-400 mt-0.5">
                {(stagedExtraction.quality.datedRowCount ?? 0).toLocaleString()} /{' '}
                {(stagedExtraction.quality.outcomeRowCount ?? 0).toLocaleString()}
              </div>
            </div>
          </div>

          {/* Raw CSV Preview Table */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  {stagedCsv.parsed.headers.slice(0, 8).map((h, idx) => (
                    <th
                      key={`${h}-${idx}`}
                      className={`py-2 px-3 text-left font-mono whitespace-nowrap ${
                        idx === stagedCsv.columnIndex
                          ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                          : idx === stagedCsv.dateColumnIndex
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : idx === stagedCsv.outcomeColumnIndex
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-slate-500 dark:text-slate-400 font-medium'
                      }`}
                    >
                      {h}
                      {idx === stagedCsv.columnIndex
                        ? ' (title)'
                        : idx === stagedCsv.dateColumnIndex
                          ? ' (date)'
                          : idx === stagedCsv.outcomeColumnIndex
                            ? ' (outcome)'
                            : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {stagedCsv.parsed.rows.slice(0, 6).map((row, rIdx) => (
                  <tr key={rIdx}>
                    {stagedCsv.parsed.headers.slice(0, 8).map((_, cIdx) => (
                      <td
                        key={cIdx}
                        className={`py-2 px-3 truncate max-w-[200px] ${
                          cIdx === stagedCsv.columnIndex
                            ? 'text-slate-900 dark:text-slate-100 font-medium'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {row[cIdx] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Dataset Library Switcher with Search & Metadata */}
      <section className="surface-card rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Loaded Datasets ({datasets.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={datasetSearch}
                onChange={(e) => setDatasetSearch(e.target.value)}
                placeholder="Search datasets..."
                aria-label="Search saved datasets"
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="button"
              onClick={() => onNavigate('comparison')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
            >
              <GitCompare className="w-3.5 h-3.5" />
              Compare Datasets
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredDatasets.map((ds) => {
            const isActive = ds.id === activeDataset.id;
            return (
              <div
                key={ds.id}
                className={`p-4 rounded-xl border transition-colors flex flex-col justify-between gap-3 ${
                  isActive
                    ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/25'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectDataset(ds.id)}
                      className="text-left text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                    >
                      {ds.name}
                    </button>
                    {!ds.isBuiltIn && (
                      <button
                        type="button"
                        onClick={() => setDatasetToDelete(ds)}
                        aria-label={`Remove ${ds.name}`}
                        className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                    {ds.description}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 mt-2">
                    {ds.provenance} · {ds.storageBackend ?? (ds.isBuiltIn ? 'builtin' : 'indexeddb')}
                    {ds.quality.datedRowCount ? ` · ${ds.quality.datedRowCount} dated` : ''}
                  </p>

                  {/* Tags & Notes */}
                  {editingMetaId === ds.id ? (
                    <div className="mt-2.5 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                      <input
                        type="text"
                        value={metaTagsInput}
                        onChange={(e) => setMetaTagsInput(e.target.value)}
                        placeholder="Tags (comma-separated, e.g., tech, q4)"
                        aria-label="Dataset tags"
                        className="w-full px-2 py-1 text-[11px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                      />
                      <textarea
                        rows={2}
                        value={metaNotesInput}
                        onChange={(e) => setMetaNotesInput(e.target.value)}
                        placeholder="Add notes about this dataset..."
                        aria-label="Dataset notes"
                        className="w-full px-2 py-1 text-[11px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingMetaId(null)}
                          className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const tags = Array.from(
                              new Set(
                                metaTagsInput
                                  .split(',')
                                  .map((t) => t.trim())
                                  .filter(Boolean),
                              ),
                            ).slice(0, 12);
                            const notes = metaNotesInput.trim() || undefined;
                            onUpdateDataset({ ...ds, tags, notes });
                            setEditingMetaId(null);
                            onNotify('success', `Updated notes & tags for "${ds.name}"`);
                          }}
                          className="px-2 py-0.5 text-[11px] font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 space-y-1.5">
                      {(ds.tags?.length ?? 0) > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {ds.tags!.map((tag) => (
                            <span
                              key={tag}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/70"
                            >
                              <Tag className="w-2.5 h-2.5" />
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                      {ds.notes && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 italic line-clamp-2">
                          “{ds.notes}”
                        </p>
                      )}
                      {!ds.isBuiltIn && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMetaId(ds.id);
                            setMetaTagsInput((ds.tags ?? []).join(', '));
                            setMetaNotesInput(ds.notes ?? '');
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          <Pencil className="w-2.5 h-2.5" />
                          {ds.notes || (ds.tags?.length ?? 0) > 0 ? 'Edit notes/tags' : 'Add notes/tags'}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {ds.lengths.length.toLocaleString()} rows
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        exportDatasetRecordsCsv(ds);
                        onNotify('success', `Exported ${ds.name} CSV`);
                      }}
                      className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      Export
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectDataset(ds.id)}
                      className={`font-medium cursor-pointer ${
                        isActive
                          ? 'text-indigo-600 dark:text-indigo-400'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {isActive ? 'Active' : 'Activate'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Dataset Cleaning, Slicing & Merging Tools */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Slice & Clean Card */}
        <section className="xl:col-span-7 surface-card rounded-xl p-6">
          <div className="flex items-center gap-2 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <Scissors className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Slice &amp; Clean into New Dataset
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Transform <span className="font-medium">{activeDataset.name}</span> without altering the original.
              </p>
            </div>
          </div>

          {/* Saved Explorer Presets */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <Bookmark className="w-3 h-3" />
              Presets:
            </span>
            {explorerPresets.map((p) => (
              <span
                key={p.id}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-2 pr-1 py-0.5 text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => applyExplorerPreset(p)}
                  className="font-medium text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                >
                  {p.name}
                </button>
                <button
                  type="button"
                  onClick={() => deleteExplorerPreset(p.id)}
                  aria-label={`Delete preset ${p.name}`}
                  className="text-slate-400 hover:text-rose-500 p-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            {savingPreset ? (
              <div className="inline-flex items-center gap-1">
                <input
                  type="text"
                  value={presetNameInput}
                  onChange={(e) => setPresetNameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveExplorerPreset();
                    }
                  }}
                  placeholder="Preset name..."
                  autoFocus
                  className="w-32 px-2 py-0.5 text-[11px] bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 rounded text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleSaveExplorerPreset}
                  className="px-2 py-0.5 text-[11px] font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSavingPreset(false);
                    setPresetNameInput('');
                  }}
                  className="px-1 text-[11px] text-slate-500 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSavingPreset(true)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-dashed border-indigo-300 dark:border-indigo-700 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
              >
                + Save current
              </button>
            )}
          </div>

          <form onSubmit={handleSaveSlicedDataset} className="mt-4 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-400 font-medium">Keyword filter</span>
                <input
                  type="text"
                  value={sliceKeyword}
                  onChange={(e) => setSliceKeyword(e.target.value)}
                  disabled={activeDataset.records.length === 0}
                  placeholder={activeDataset.records.length === 0 ? 'Text dataset only' : 'e.g. tutorial'}
                  aria-label="Slice keyword filter"
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-50"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-400 font-medium">Min chars</span>
                <input
                  type="number"
                  min={0}
                  value={sliceMinLen}
                  onChange={(e) => setSliceMinLen(e.target.value)}
                  placeholder="Any"
                  aria-label="Slice minimum length"
                  className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-400 font-medium">Max chars</span>
                <input
                  type="number"
                  min={0}
                  value={sliceMaxLen}
                  onChange={(e) => setSliceMaxLen(e.target.value)}
                  placeholder="Any"
                  aria-label="Slice maximum length"
                  className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sliceExcludeOutliers}
                  onChange={(e) => setSliceExcludeOutliers(e.target.checked)}
                  className="rounded accent-indigo-600 w-3.5 h-3.5"
                />
                <span>Exclude Tukey 1.5×IQR outliers</span>
              </label>

              <label
                className={`flex items-center gap-2 text-slate-700 dark:text-slate-300 ${
                  activeDataset.records.length === 0 ? 'opacity-50' : 'cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  checked={sliceTrimWhitespace}
                  disabled={activeDataset.records.length === 0}
                  onChange={(e) => setSliceTrimWhitespace(e.target.checked)}
                  className="rounded accent-indigo-600 w-3.5 h-3.5"
                />
                <span>Trim &amp; collapse whitespace</span>
              </label>

              <label
                className={`flex items-center gap-2 text-slate-700 dark:text-slate-300 ${
                  activeDataset.records.length === 0 ? 'opacity-50' : 'cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  checked={sliceStripTags}
                  disabled={activeDataset.records.length === 0}
                  onChange={(e) => setSliceStripTags(e.target.checked)}
                  className="rounded accent-indigo-600 w-3.5 h-3.5"
                />
                <span>Strip trailing channel tag (| / — / -)</span>
              </label>

              <label
                className={`flex items-center gap-2 text-slate-700 dark:text-slate-300 ${
                  activeDataset.records.length === 0 ? 'opacity-50' : 'cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  checked={sliceDeduplicate}
                  disabled={activeDataset.records.length === 0}
                  onChange={(e) => setSliceDeduplicate(e.target.checked)}
                  className="rounded accent-indigo-600 w-3.5 h-3.5"
                />
                <span>Deduplicate exact titles</span>
              </label>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-[11px]">
              <span className="text-slate-900 dark:text-slate-100 font-semibold">
                {slicePreview.beforeCount.toLocaleString()} → {slicePreview.afterCount.toLocaleString()} rows
              </span>
              {slicePreview.strippedTagCount > 0 && (
                <span className="text-indigo-600 dark:text-indigo-400">
                  {slicePreview.strippedTagCount.toLocaleString()} tags stripped
                </span>
              )}
              {slicePreview.removedOutlierCount > 0 && (
                <span className="text-amber-600 dark:text-amber-400">
                  {slicePreview.removedOutlierCount.toLocaleString()} outliers removed
                </span>
              )}
              {slicePreview.removedDuplicateCount > 0 && (
                <span className="text-slate-600 dark:text-slate-400">
                  {slicePreview.removedDuplicateCount.toLocaleString()} duplicates removed
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={sliceName}
                onChange={(e) => setSliceName(e.target.value)}
                placeholder={`${activeDataset.name} (Cleaned)`}
                aria-label="New cleaned dataset name"
                className="flex-1 px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={slicePreview.afterCount === 0}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Save as New Dataset
              </button>
            </div>
          </form>
        </section>

        {/* Merge Multiple Datasets Card */}
        <section className="xl:col-span-5 surface-card rounded-xl p-6">
          <div className="flex items-center gap-2 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Merge or Append Datasets
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Check 2 or more datasets below to combine them into a unified dataset.
              </p>
            </div>
          </div>

          <form onSubmit={handleCommitMerge} className="mt-4 space-y-3 text-xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span className="font-medium">
                  Select Datasets ({selectedMergeSources.length} selected)
                </span>
                {selectedMergeSources.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedMergeIds([])}
                    className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60">
                {datasets.map((ds) => {
                  const checked = selectedMergeIds.includes(ds.id);
                  return (
                    <label
                      key={ds.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 hover:bg-white dark:hover:bg-slate-800/60 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMergeSelection(ds.id)}
                          className="rounded accent-indigo-600 w-3.5 h-3.5 shrink-0"
                        />
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {ds.name}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                        {ds.lengths.length.toLocaleString()}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={mergeDeduplicate}
                onChange={(e) => setMergeDeduplicate(e.target.checked)}
                className="rounded accent-indigo-600 w-3.5 h-3.5"
              />
              <span>Deduplicate exact titles on merge</span>
            </label>

            {mergePreview && (
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-300">
                Combined preview: {mergePreview.entry.lengths.length.toLocaleString()} rows
                {mergePreview.removedDuplicates > 0
                  ? ` (${mergePreview.removedDuplicates.toLocaleString()} duplicates removed)`
                  : ''}
                {mergePreview.isLengthOnly ? ' · numeric-only merge' : ''}
              </div>
            )}

            <input
              type="text"
              value={mergeName}
              onChange={(e) => setMergeName(e.target.value)}
              placeholder={
                selectedMergeSources.length >= 2
                  ? `${selectedMergeSources.map((s) => s.name).slice(0, 2).join(' + ')}${selectedMergeSources.length > 2 ? ` (+${selectedMergeSources.length - 2})` : ''}`
                  : 'Merged Dataset Name'
              }
              aria-label="Merged dataset name"
              className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />

            <button
              type="submit"
              disabled={selectedMergeSources.length < 2}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-1.5 font-medium text-white bg-slate-900 dark:bg-indigo-500 hover:bg-slate-800 dark:hover:bg-indigo-600 rounded-lg disabled:opacity-40 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              Merge {selectedMergeSources.length >= 2 ? `${selectedMergeSources.length} Datasets` : 'Selected Datasets'}
            </button>
          </form>
        </section>
      </div>

      {/* Dataset Metric Snapshots */}
      <MetricSnapshotsCard
        dataset={activeDataset}
        stats={stats}
        onNotify={onNotify}
      />

      {/* Active Dataset Records & Validation Inspector */}
      <section className="surface-card rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Active Dataset Inspector: {activeDataset.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
              Valid: {activeDataset.quality.validCount.toLocaleString()} · Duplicates:{' '}
              {activeDataset.quality.duplicateCount.toLocaleString()} · Invalid:{' '}
              {activeDataset.quality.invalidRows.toLocaleString()}
              {stats ? ` · Mean: ${stats.mean.toFixed(1)} chars` : ''}
            </p>
          </div>
          {!activeDataset.isBuiltIn &&
            Object.keys(activeDataset.availableOutcomeColumns ?? {}).length >= 2 && (
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 shrink-0">
                <span>Outcome metric:</span>
                <select
                  value={
                    activeDataset.quality.outcomeColumn ??
                    Object.keys(activeDataset.availableOutcomeColumns ?? {})[0]
                  }
                  onChange={(e) => {
                    const col = e.target.value;
                    onUpdateDataset(switchDatasetOutcomeColumn(activeDataset, col));
                    onNotify('success', `Switched outcome metric to "${col}"`);
                  }}
                  aria-label="Switch active dataset outcome metric column"
                  className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  {Object.keys(activeDataset.availableOutcomeColumns ?? {}).map((key) => (
                    <option key={key} value={key}>
                      {key}
                    </option>
                  ))}
                </select>
              </label>
            )}
        </div>

        {activeDataset.records.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            This synthetic baseline stores 40,739 numeric character lengths reconstructed from the
            notebook summary (original title strings were not included in the repository). Select the
            Curated Sample or import a CSV to inspect and search individual titles.
          </div>
        ) : (
          <div className="mt-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={globalSearch}
                  onChange={(e) => onGlobalSearchChange(e.target.value)}
                  placeholder="Search titles..."
                  aria-label="Filter active dataset titles"
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono tabular-nums">
                  Showing {Math.min(filteredRecords.length, pageSize).toLocaleString()} of{' '}
                  {filteredRecords.length.toLocaleString()}
                </span>
                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as 'order' | 'length-asc' | 'length-desc')
                  }
                  aria-label="Sort title records"
                  className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <option value="order">Original order</option>
                  <option value="length-desc">Longest first</option>
                  <option value="length-asc">Shortest first</option>
                </select>
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="max-h-96 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0">
                    <tr className="text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3 text-left font-medium w-14">#</th>
                      <th className="py-2.5 px-3 text-left font-medium">Title</th>
                      <th className="py-2.5 px-3 text-right font-medium w-24">Chars</th>
                      <th className="py-2.5 px-3 text-right font-medium w-44">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredRecords.slice(0, pageSize).map((rec) => {
                      const isEditing = editingRowId === rec.id;
                      return (
                        <tr
                          key={rec.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-2 px-3 font-mono tabular-nums text-slate-400">
                            {rec.id + 1}
                          </td>
                          <td className="py-2 px-3 text-slate-800 dark:text-slate-200 max-w-lg">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editingTitleValue}
                                onChange={(e) => setEditingTitleValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveEditRow(rec.id);
                                  if (e.key === 'Escape') {
                                    setEditingRowId(null);
                                    setEditingTitleValue('');
                                  }
                                }}
                                aria-label={`Edit title row ${rec.id + 1}`}
                                autoFocus
                                className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-indigo-400 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                              />
                            ) : (
                              <div className="truncate">{rec.title}</div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium">
                            {isEditing ? getCodePointLength(editingTitleValue.trim()) : rec.length}
                          </td>
                          <td className="py-2 px-3 text-right">
                            {isEditing ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSaveEditRow(rec.id)}
                                  aria-label="Save edited title"
                                  className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingRowId(null);
                                    setEditingTitleValue('');
                                  }}
                                  aria-label="Cancel editing"
                                  className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSendTitleToStudio(rec.title);
                                    onNavigate('title-studio');
                                  }}
                                  className="inline-flex items-center gap-1 font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap"
                                >
                                  <PenTool className="w-3 h-3" />
                                  Analyze
                                </button>
                                {!activeDataset.isBuiltIn && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleStartEditRow(rec.id, rec.title)}
                                      aria-label={`Edit row ${rec.id + 1}`}
                                      className="text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteRow(rec.id)}
                                      aria-label={`Delete row ${rec.id + 1}`}
                                      className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredRecords.length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          className="py-8 text-center text-slate-500 dark:text-slate-400"
                        >
                          No matching titles found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {filteredRecords.length > pageSize && (
              <div className="mt-3 text-center">
                <button
                  type="button"
                  onClick={() => setPageSize((s) => s + 200)}
                  className="px-4 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Show 200 more rows
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={datasetToDelete !== null}
        title="Remove imported dataset?"
        description={`"${datasetToDelete?.name ?? ''}" will be removed from your local workspace. Built-in datasets are unaffected.`}
        confirmLabel="Remove Dataset"
        destructive
        onConfirm={() => {
          if (datasetToDelete) {
            onRemoveDataset(datasetToDelete.id);
            setDatasetToDelete(null);
          }
        }}
        onCancel={() => setDatasetToDelete(null)}
      />
    </div>
  );
};
