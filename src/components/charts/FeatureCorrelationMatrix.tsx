import React, { useState } from 'react';
import { FeatureCorrelationMatrixResult } from '../../lib/cohortAnalysis';

interface FeatureCorrelationMatrixProps {
  result: FeatureCorrelationMatrixResult;
  method: 'pearson' | 'spearman';
  onMethodChange: (next: 'pearson' | 'spearman') => void;
}

function correlationColor(value: number | null, isDiagonal: boolean): string {
  if (isDiagonal) {
    return 'rgba(99, 102, 241, 0.22)';
  }
  if (value === null) {
    return 'rgba(148, 163, 184, 0.12)';
  }
  const abs = Math.min(1, Math.abs(value));
  const alpha = 0.08 + abs * 0.72;
  return value >= 0
    ? `rgba(16, 185, 129, ${alpha.toFixed(3)})`
    : `rgba(244, 63, 94, ${alpha.toFixed(3)})`;
}

export const FeatureCorrelationMatrix: React.FC<FeatureCorrelationMatrixProps> = ({
  result,
  method,
  onMethodChange,
}) => {
  const [hovered, setHovered] = useState<{ i: number; j: number } | null>(null);
  const symbol = method === 'spearman' ? 'ρ' : 'r';

  const hoveredValue =
    hovered !== null ? result.matrix[hovered.i]?.[hovered.j] ?? null : null;

  return (
    <div className="surface-card rounded-xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Feature Correlation Matrix
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Pairwise {method === 'spearman' ? 'Spearman rank (ρ)' : 'Pearson linear (r)'}{' '}
            associations across title length, formatting patterns
            {result.hasOutcome ? `, and log10(${result.outcomeLabel})` : ''} (n ={' '}
            {result.n.toLocaleString()}).
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 text-xs self-start sm:self-auto">
          {(['spearman', 'pearson'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onMethodChange(m)}
              className={`px-2.5 py-1 rounded-md capitalize font-medium cursor-pointer ${
                method === m
                  ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Hover readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs min-h-[24px]">
        {hovered ? (
          <div className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
            <span className="font-sans font-semibold">
              {result.features[hovered.i].label}
            </span>{' '}
            ×{' '}
            <span className="font-sans font-semibold">
              {result.features[hovered.j].label}
            </span>
            :{' '}
            <span className="font-bold text-indigo-600 dark:text-indigo-400">
              {hoveredValue !== null
                ? `${symbol} = ${hoveredValue >= 0 ? '+' : ''}${hoveredValue.toFixed(3)}`
                : 'N/A (constant)'}
            </span>
          </div>
        ) : (
          <span className="text-slate-500 dark:text-slate-400">
            Hover any cell to inspect exact pairwise correlation.
          </span>
        )}

        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>-1.0</span>
          <div className="w-24 h-2.5 rounded-full bg-gradient-to-r from-rose-500 via-slate-200 dark:via-slate-700 to-emerald-500" />
          <span>+1.0</span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[11px] font-mono tabular-nums">
          <thead>
            <tr>
              <th className="p-1.5 text-left font-sans font-medium text-slate-500 dark:text-slate-400 min-w-[110px]">
                Feature
              </th>
              {result.features.map((feat) => (
                <th
                  key={feat.id}
                  className="p-1.5 text-center font-sans font-medium text-slate-600 dark:text-slate-300 min-w-[56px]"
                  title={feat.label}
                >
                  {feat.shortLabel}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.features.map((rowFeat, i) => (
              <tr key={rowFeat.id}>
                <td className="p-1.5 pr-2 font-sans font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                  {rowFeat.label}
                </td>
                {result.features.map((colFeat, j) => {
                  const val = result.matrix[i]?.[j] ?? null;
                  const isDiag = i === j;
                  const isActive = hovered?.i === i && hovered?.j === j;
                  const strong = val !== null && !isDiag && Math.abs(val) >= 0.55;
                  return (
                    <td
                      key={colFeat.id}
                      onMouseEnter={() => setHovered({ i, j })}
                      onMouseLeave={() => setHovered(null)}
                      style={{ backgroundColor: correlationColor(val, isDiag) }}
                      className={`p-1.5 text-center border border-white/70 dark:border-slate-900/80 transition-all cursor-default ${
                        isActive ? 'ring-2 ring-inset ring-indigo-500' : ''
                      } ${
                        strong
                          ? 'text-slate-950 dark:text-white font-bold'
                          : isDiag
                            ? 'text-indigo-700 dark:text-indigo-300 font-semibold'
                            : 'text-slate-800 dark:text-slate-200'
                      }`}
                      title={`${rowFeat.label} vs ${colFeat.label}: ${
                        val !== null ? `${symbol} = ${val.toFixed(3)}` : 'N/A'
                      }`}
                    >
                      {val !== null ? val.toFixed(2) : '—'}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Positive values (emerald) indicate features that tend to appear or rise together; negative
        values (rose) move inversely. Correlations describe observed co-occurrence only.
      </p>
    </div>
  );
};
