import { useMemo, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import {
  DEFAULT_PERCENTILES,
  SAMPLE_YOUTUBE_TITLES,
  TitleRecord,
  buildNotebookBaselineLengths,
  computeDescribeStats,
} from './lib/titleAnalysis';
import { decodeCsvBuffer, parseCsvText } from './lib/csvParser';
import { HistogramChart } from './components/HistogramChart';
import { DescribeTable } from './components/DescribeTable';
import { TitleTesterPanel } from './components/TitleTesterPanel';
import { DatasetMode, DatasetPanel } from './components/DatasetPanel';

const BASELINE_LENGTHS = buildNotebookBaselineLengths();

export function App() {
  const [mode, setMode] = useState<DatasetMode>('baseline');
  const [percentiles, setPercentiles] = useState<number[]>(DEFAULT_PERCENTILES);
  const [binCount, setBinCount] = useState<number>(10);
  const [showKde, setShowKde] = useState<boolean>(false);
  const [showMarkers, setShowMarkers] = useState<boolean>(true);
  const [draftTitle, setDraftTitle] = useState<string>('');

  // Custom bulk-text state
  const [customText, setCustomText] = useState<string>(
    SAMPLE_YOUTUBE_TITLES.slice(0, 8).join('\n'),
  );

  // CSV upload state
  const [csvBuffer, setCsvBuffer] = useState<ArrayBuffer | null>(null);
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [csvEncoding, setCsvEncoding] = useState<'utf-8' | 'iso-8859-1'>(
    'iso-8859-1',
  );
  const [selectedColumnIndex, setSelectedColumnIndex] = useState<number>(0);
  const [csvError, setCsvError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parsedCsv = useMemo(() => {
    if (!csvBuffer) return null;
    try {
      const text = decodeCsvBuffer(csvBuffer, csvEncoding);
      return parseCsvText(text);
    } catch {
      return null;
    }
  }, [csvBuffer, csvEncoding]);

  const handleFileSelected = async (file: File) => {
    try {
      setCsvError(null);
      const buffer = await file.arrayBuffer();
      const text = decodeCsvBuffer(buffer, csvEncoding);
      const parsed = parseCsvText(text);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setCsvError('The selected CSV file appears to be empty.');
        return;
      }
      setCsvBuffer(buffer);
      setCsvFileName(file.name);
      setSelectedColumnIndex(parsed.suggestedTitleColumnIndex);
      setMode('csv');
    } catch {
      setCsvError('Could not read the selected CSV file.');
    }
  };

  const activeRecords: TitleRecord[] = useMemo(() => {
    if (mode === 'sample') {
      return SAMPLE_YOUTUBE_TITLES.map((title, id) => ({
        id,
        title,
        length: title.length,
      }));
    }
    if (mode === 'custom') {
      return customText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .map((title, id) => ({
          id,
          title,
          length: title.length,
        }));
    }
    if (mode === 'csv' && parsedCsv) {
      return parsedCsv.rows
        .map((row) => (row[selectedColumnIndex] ?? '').trim())
        .filter((title) => title.length > 0)
        .map((title, id) => ({
          id,
          title,
          length: title.length,
        }));
    }
    return [];
  }, [mode, customText, parsedCsv, selectedColumnIndex]);

  const activeLengths: number[] = useMemo(() => {
    if (mode === 'baseline') {
      return BASELINE_LENGTHS;
    }
    return activeRecords.map((r) => r.length);
  }, [mode, activeRecords]);

  const stats = useMemo(
    () => computeDescribeStats(activeLengths, percentiles),
    [activeLengths, percentiles],
  );

  const handleExportSummary = () => {
    if (!stats) return;
    const lines = [
      'metric,value',
      `count,${stats.count}`,
      `mean,${stats.mean.toFixed(6)}`,
      `std,${stats.std.toFixed(6)}`,
      `min,${stats.min}`,
      ...stats.percentiles.map((p) => `${p.label},${p.value.toFixed(6)}`),
      `max,${stats.max}`,
    ];
    const blob = new Blob([lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'title_length_describe.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const medianEntry = stats?.percentiles.find(
    (p) => Math.abs(p.percentile - 0.5) < 0.01,
  );
  const medianValue = medianEntry ? medianEntry.value : stats?.mean ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            TitleAnalysis
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#distribution"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Distribution
            </a>
            <a
              href="#statistics"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Summary Stats
            </a>
            <a
              href="#tester"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Title Tester
            </a>
            <a
              href="#dataset"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Dataset
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#191970] hover:bg-[#141458] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload CSV
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 space-y-6">
        {/* Page Header + Dataset Context */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>YouTube Title Length Analysis</span>
              <span aria-hidden="true">·</span>
              <span>
                {mode === 'baseline'
                  ? 'russia.csv baseline'
                  : mode === 'sample'
                    ? 'Sample YouTube titles'
                    : mode === 'custom'
                      ? 'Custom text input'
                      : csvFileName ?? 'Uploaded CSV'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mt-1 text-balance">
              Character Length Distribution & Summary
            </h1>
          </div>

          <button
            type="button"
            onClick={handleExportSummary}
            disabled={!stats}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Stats CSV
          </button>
        </div>

        {csvError && (
          <div className="bg-red-50 border border-red-200 text-red-800 text-sm px-4 py-3 rounded-lg">
            {csvError}
          </div>
        )}

        {/* 4-Column KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500">
              Videos Analyzed
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {stats ? stats.count.toLocaleString() : '0'}
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500">Mean Length</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {stats ? `${stats.mean.toFixed(2)} chars` : '—'}
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500">
              Median (50%)
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {stats ? `${medianValue.toFixed(1)} chars` : '—'}
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500">
              Std. Deviation
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {stats ? `${stats.std.toFixed(2)} chars` : '—'}
            </div>
          </div>
        </div>

        {/* Main Analysis Grid: Histogram (8 cols) + Describe Table (4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8">
            <HistogramChart
              lengths={activeLengths}
              mean={stats?.mean ?? 0}
              median={medianValue}
              binCount={binCount}
              onBinCountChange={setBinCount}
              showKde={showKde}
              onToggleKde={() => setShowKde((v) => !v)}
              showMarkers={showMarkers}
              onToggleMarkers={() => setShowMarkers((v) => !v)}
              probeLength={draftTitle.length > 0 ? draftTitle.length : null}
            />
          </div>

          <div className="lg:col-span-4">
            <DescribeTable
              stats={stats}
              isNotebookBaseline={mode === 'baseline'}
              percentiles={percentiles}
              onPercentilesChange={setPercentiles}
            />
          </div>
        </div>

        {/* Live Title Tester */}
        <TitleTesterPanel
          draftTitle={draftTitle}
          onDraftTitleChange={setDraftTitle}
          lengths={activeLengths}
          stats={stats}
        />

        {/* Dataset Source & Title Inspector */}
        <DatasetPanel
          mode={mode}
          onModeChange={setMode}
          csvHeaders={parsedCsv?.headers ?? []}
          selectedColumnIndex={selectedColumnIndex}
          onColumnChange={setSelectedColumnIndex}
          csvFileName={csvFileName}
          csvEncoding={csvEncoding}
          onEncodingChange={setCsvEncoding}
          onFileSelected={handleFileSelected}
          customText={customText}
          onCustomTextChange={setCustomText}
          records={activeRecords}
          onTestTitle={(title) => setDraftTitle(title)}
          fileInputRef={fileInputRef}
        />
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>TitleAnalysis · YouTube Title Length Explorer</span>
          <span>Client-side CSV &amp; percentile computation</span>
        </div>
      </footer>
    </div>
  );
}

export default App;
