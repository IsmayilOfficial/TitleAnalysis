import React, { useMemo, useState } from 'react';
import { Search, Upload } from 'lucide-react';
import { TitleRecord } from '../lib/titleAnalysis';

export type DatasetMode = 'baseline' | 'sample' | 'custom' | 'csv';

interface DatasetPanelProps {
  mode: DatasetMode;
  onModeChange: (mode: DatasetMode) => void;
  csvHeaders: string[];
  selectedColumnIndex: number;
  onColumnChange: (colIndex: number) => void;
  csvFileName: string | null;
  csvEncoding: 'utf-8' | 'iso-8859-1';
  onEncodingChange: (encoding: 'utf-8' | 'iso-8859-1') => void;
  onFileSelected: (file: File) => void;
  customText: string;
  onCustomTextChange: (text: string) => void;
  records: TitleRecord[];
  onTestTitle: (title: string) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
}

export const DatasetPanel: React.FC<DatasetPanelProps> = ({
  mode,
  onModeChange,
  csvHeaders,
  selectedColumnIndex,
  onColumnChange,
  csvFileName,
  csvEncoding,
  onEncodingChange,
  onFileSelected,
  customText,
  onCustomTextChange,
  records,
  onTestTitle,
  fileInputRef,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'order' | 'length-asc' | 'length-desc'>(
    'order',
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? records.filter((r) => r.title.toLowerCase().includes(q))
      : records;

    if (sortBy === 'length-asc') {
      return [...list].sort((a, b) => a.length - b.length);
    }
    if (sortBy === 'length-desc') {
      return [...list].sort((a, b) => b.length - a.length);
    }
    return list;
  }, [records, searchQuery, sortBy]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  return (
    <section
      id="dataset"
      className="bg-white border border-slate-200 rounded-lg p-6"
    >
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Dataset Source & Title Inspector
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Switch between the 40,739-video notebook baseline, sample titles, bulk
            text input, or your own CSV file.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => onModeChange('baseline')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'baseline'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Baseline (40,739)
          </button>
          <button
            type="button"
            onClick={() => onModeChange('sample')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'sample'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sample Titles (20)
          </button>
          <button
            type="button"
            onClick={() => onModeChange('custom')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'custom'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Paste Titles
          </button>
          <button
            type="button"
            onClick={() =>
              csvFileName ? onModeChange('csv') : fileInputRef.current?.click()
            }
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'csv'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {csvFileName ? `CSV: ${csvFileName}` : 'Upload CSV'}
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Upload CSV dataset"
      />

      {/* Mode-specific controls */}
      {mode === 'baseline' && (
        <div className="mt-5 text-sm text-slate-600 space-y-2">
          <p>
            Active dataset:{' '}
            <span className="font-mono text-slate-900">russia.csv</span>{' '}
            distribution reconstructed from{' '}
            <span className="font-mono text-slate-900">
              Title Analysis.ipynb
            </span>{' '}
            (40,739 video records; percentile anchors 3, 49, 66, 85, 102, 124,
            161, 197 characters).
          </p>
          <p className="text-xs text-slate-500">
            Because the original raw CSV file was not committed to the GitHub
            repository, you can upload your own{' '}
            <code className="font-mono">russia.csv</code> (or any YouTube CSV
            with a <code className="font-mono">title</code> column) using{' '}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-[#191970] underline underline-offset-2 font-medium cursor-pointer"
            >
              Upload CSV
            </button>{' '}
            to analyze actual video title strings row by row.
          </p>
        </div>
      )}

      {mode === 'custom' && (
        <div className="mt-5">
          <label
            htmlFor="bulk-titles-textarea"
            className="block text-xs font-medium text-slate-700 mb-2"
          >
            Enter or paste video titles (one per line)
          </label>
          <textarea
            id="bulk-titles-textarea"
            rows={6}
            value={customText}
            onChange={(e) => onCustomTextChange(e.target.value)}
            placeholder="Paste YouTube video titles here, one title per line..."
            className="w-full px-3.5 py-2.5 text-sm font-sans bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#191970]/25 focus:border-[#191970]"
          />
        </div>
      )}

      {mode === 'csv' && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <span>Encoding:</span>
              <select
                value={csvEncoding}
                onChange={(e) =>
                  onEncodingChange(e.target.value as 'utf-8' | 'iso-8859-1')
                }
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 font-mono"
              >
                <option value="iso-8859-1">latin1 (ISO-8859-1)</option>
                <option value="utf-8">UTF-8</option>
              </select>
            </label>

            {csvHeaders.length > 0 && (
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <span>Title Column:</span>
                <select
                  value={selectedColumnIndex}
                  onChange={(e) => onColumnChange(Number(e.target.value))}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 font-mono"
                >
                  {csvHeaders.map((header, idx) => (
                    <option key={`${header}-${idx}`} value={idx}>
                      {header}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Replace CSV
          </button>
        </div>
      )}

      {/* Searchable Table for datasets with individual title strings */}
      {records.length > 0 && (
        <div className="mt-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter titles..."
                aria-label="Filter titles"
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#191970]/25 focus:border-[#191970]"
              />
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="font-mono tabular-nums">
                Showing {Math.min(filteredRecords.length, 200).toLocaleString()} of{' '}
                {filteredRecords.length.toLocaleString()}
              </span>
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(
                    e.target.value as 'order' | 'length-asc' | 'length-desc',
                  )
                }
                aria-label="Sort titles"
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700"
              >
                <option value="order">Original order</option>
                <option value="length-desc">Longest first</option>
                <option value="length-asc">Shortest first</option>
              </select>
            </div>
          </div>

          <div className="border border-slate-200 rounded-md overflow-hidden">
            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                  <tr className="text-xs text-slate-500">
                    <th className="py-2 px-3 text-left font-medium w-14">#</th>
                    <th className="py-2 px-3 text-left font-medium">Title</th>
                    <th className="py-2 px-3 text-right font-medium w-28">
                      Length
                    </th>
                    <th className="py-2 px-3 text-right font-medium w-24">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.slice(0, 200).map((rec) => (
                    <tr
                      key={rec.id}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-2 px-3 font-mono tabular-nums text-xs text-slate-400">
                        {rec.id + 1}
                      </td>
                      <td className="py-2 px-3 text-slate-800 truncate max-w-md">
                        {rec.title}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-xs text-slate-900">
                        {rec.length}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => onTestTitle(rec.title)}
                          className="text-xs font-medium text-[#191970] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Plot
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredRecords.length === 0 && (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-8 text-center text-xs text-slate-500"
                      >
                        No titles match &ldquo;{searchQuery}&rdquo;.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
