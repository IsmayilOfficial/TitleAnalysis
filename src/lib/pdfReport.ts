import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AbExperimentEntry,
  DatasetEntry,
  FullStats,
  HistogramBin,
  KeywordIntelligenceResult,
  ReadabilityAnalysis,
  SingleTitleAnalysis,
  TitleScoreBreakdown,
  TrendAnalysisResult,
} from '../types/analysis';
import { computeGaussianKde } from './titleAnalysis';
import {
  OutcomeCorrelationResult,
  formatOutcomeCompact,
} from './outcomeCorrelation';
import { compareTwoSamples, formatPValue } from './twoSampleTests';
import {
  BootstrapCiResult,
  MultipleRegressionResult,
  NormalityTestResult,
  OmnibusComparisonResult,
  PostHocResult,
} from './advancedStats';
import { PublishingHeatmapResult } from './trendAnalysis';
import {
  FeatureCorrelationMatrixResult,
  OutcomeParetoResult,
  TopVsBottomComparison,
} from './cohortAnalysis';
import { ContentPillarsResult, HookArchetypesResult } from './contentIntelligence';
import { SnapshotProjectionResult } from './snapshotProjection';

export interface PdfSectionOptions {
  metadata: boolean;
  summaryStats: boolean;
  histogramChart: boolean;
  normalityAndQq: boolean;
  percentiles: boolean;
  bins: boolean;
  trendChart: boolean;
  heatmapChart: boolean;
  outcomeCorrelation: boolean;
  outcomeScatterChart: boolean;
  patternOutcomeImpact: boolean;
  bootstrapAndRegression: boolean;
  residualPlotChart: boolean;
  keywords: boolean;
  variations: boolean;
  comparisonMatrix: boolean;
  multiBoxPlotChart: boolean;
  hypothesisTests: boolean;
  omnibusTests: boolean;
  postHocTests: boolean;
  paretoChart: boolean;
  correlationMatrixChart: boolean;
  cohortComparisonChart: boolean;
  datasetNotesAndTags: boolean;
  abExperimentLog: boolean;
  contentPillars: boolean;
  hookArchetypes: boolean;
  snapshotProjectionChart: boolean;
}

export const DEFAULT_PDF_SECTIONS: PdfSectionOptions = {
  metadata: true,
  summaryStats: true,
  histogramChart: true,
  normalityAndQq: true,
  percentiles: true,
  bins: true,
  trendChart: true,
  heatmapChart: true,
  outcomeCorrelation: true,
  outcomeScatterChart: true,
  patternOutcomeImpact: true,
  bootstrapAndRegression: true,
  residualPlotChart: true,
  keywords: true,
  variations: true,
  comparisonMatrix: true,
  multiBoxPlotChart: true,
  hypothesisTests: true,
  omnibusTests: true,
  postHocTests: true,
  paretoChart: true,
  correlationMatrixChart: true,
  cohortComparisonChart: true,
  datasetNotesAndTags: true,
  abExperimentLog: true,
  contentPillars: true,
  hookArchetypes: true,
  snapshotProjectionChart: true,
};

export interface PdfReportInput {
  dataset: DatasetEntry;
  stats: FullStats;
  bins: HistogramBin[];
  keywordIntel: KeywordIntelligenceResult | null;
  outcomeCorrelation?: OutcomeCorrelationResult | null;
  trendAnalysis?: TrendAnalysisResult | null;
  heatmap?: PublishingHeatmapResult | null;
  normality?: NormalityTestResult | null;
  bootstrapCis?: BootstrapCiResult | null;
  regression?: MultipleRegressionResult | null;
  omnibus?: OmnibusComparisonResult | null;
  postHoc?: PostHocResult | null;
  pareto?: OutcomeParetoResult | null;
  correlationMatrix?: FeatureCorrelationMatrixResult | null;
  cohortComparison?: TopVsBottomComparison | null;
  abExperiments?: AbExperimentEntry[];
  contentPillars?: ContentPillarsResult | null;
  hookArchetypes?: HookArchetypesResult | null;
  snapshotProjection?: SnapshotProjectionResult | null;
  scoredVariations: Array<{
    analysis: SingleTitleAnalysis;
    readability: ReadabilityAnalysis;
    score: TitleScoreBreakdown;
  }>;
  comparisonEntries: Array<{ dataset: DatasetEntry; stats: FullStats }>;
  sections?: Partial<PdfSectionOptions>;
}

function sanitizePdfText(input: string): string {
  return input
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u00D7/g, 'x')
    .replace(/\u2022|\u00B7/g, '|')
    // Keep ASCII + Latin-1 range supported by built-in PDF Helvetica font
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

function formatProvenance(provenance: DatasetEntry['provenance']): string {
  switch (provenance) {
    case 'synthetic-baseline':
      return 'Synthetic Notebook Baseline (Calibrated)';
    case 'curated-sample':
      return 'Curated Sample Dataset';
    case 'imported-csv':
      return 'User-Imported CSV Dataset';
    case 'manual-text':
      return 'Manual Batch Text Dataset';
  }
}

function formatDateDisplay(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleString();
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'dataset'
  );
}

function getLastTableY(doc: jsPDF, fallbackY: number): number {
  const withTable = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return withTable.lastAutoTable?.finalY ?? fallbackY;
}

function ensureRoom(doc: jsPDF, y: number, neededHeight: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (y + neededHeight > pageHeight - 20) {
    doc.addPage();
    return 18;
  }
  return y;
}

function drawSectionHeading(doc: jsPDF, title: string, y: number): number {
  const nextY = ensureRoom(doc, y, 22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(30, 41, 59);
  doc.text(sanitizePdfText(title), 14, nextY);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(14, nextY + 2, 196, nextY + 2);
  return nextY + 6;
}

/**
 * Renders a print-ready high-DPI PNG of the Histogram + Gaussian KDE curve
 * with mean and median markers so PDF exports stay crisp regardless of UI theme.
 */
function renderHistogramKdePngDataUrl(
  lengths: number[],
  bins: HistogramBin[],
  stats: FullStats,
): string | null {
  if (typeof document === 'undefined' || lengths.length === 0 || bins.length === 0) {
    return null;
  }

  const width = 1200;
  const height = 470;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // White print canvas background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Outer frame border
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  const margin = { top: 54, right: 34, bottom: 64, left: 86 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const domainMin = bins[0].x0;
  const domainMax = bins[bins.length - 1].x1;
  const span = Math.max(1, domainMax - domainMin);

  const kde = computeGaussianKde(lengths, domainMin, domainMax, 120);
  let maxDensity = 0.0001;
  for (const b of bins) {
    if (b.density > maxDensity) maxDensity = b.density;
  }
  for (const pt of kde) {
    if (pt.density > maxDensity) maxDensity = pt.density;
  }
  maxDensity *= 1.15;

  const xScale = (val: number) => margin.left + ((val - domainMin) / span) * plotW;
  const yScale = (density: number) =>
    margin.top + plotH - (density / maxDensity) * plotH;

  // Horizontal grid lines & Y-axis ticks
  ctx.font = '500 18px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const ySteps = 4;
  for (let i = 0; i <= ySteps; i++) {
    const frac = i / ySteps;
    const dVal = maxDensity * frac;
    const py = yScale(dVal);

    ctx.beginPath();
    ctx.strokeStyle = i === 0 ? '#94a3b8' : '#e2e8f0';
    ctx.lineWidth = i === 0 ? 1.5 : 1;
    if (i > 0) ctx.setLineDash([5, 5]);
    else ctx.setLineDash([]);
    ctx.moveTo(margin.left, py);
    ctx.lineTo(width - margin.right, py);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#64748b';
    ctx.fillText(dVal.toFixed(3), margin.left - 12, py);
  }

  // Histogram density bars
  for (const b of bins) {
    const x0 = xScale(b.x0);
    const x1 = xScale(b.x1);
    const barW = Math.max(1, x1 - x0 - 2);
    const barTop = yScale(b.density);
    const barH = Math.max(0, margin.top + plotH - barTop);

    const grad = ctx.createLinearGradient(0, barTop, 0, margin.top + plotH);
    grad.addColorStop(0, 'rgba(79, 70, 229, 0.72)');
    grad.addColorStop(1, 'rgba(99, 102, 241, 0.25)');
    ctx.fillStyle = grad;
    ctx.fillRect(x0 + 1, barTop, barW, barH);

    ctx.strokeStyle = 'rgba(79, 70, 229, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 + 1, barTop, barW, barH);
  }

  // Gaussian KDE Curve
  if (kde.length > 1) {
    ctx.beginPath();
    kde.forEach((pt, idx) => {
      const px = xScale(pt.x);
      const py = yScale(pt.density);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = '#7c3aed';
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Mean & Median Vertical Markers
  const meanX = xScale(stats.mean);
  const medianX = xScale(stats.median);

  const drawMarker = (x: number, color: string, label: string, labelOffsetY: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.moveTo(x, margin.top);
    ctx.lineTo(x, margin.top + plotH);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = 'bold 16px Helvetica, Arial, sans-serif';
    const textW = ctx.measureText(label).width;
    const boxW = textW + 14;
    const clampedX = Math.max(margin.left + boxW / 2, Math.min(width - margin.right - boxW / 2, x));
    const boxY = margin.top + labelOffsetY;
    ctx.fillStyle = color;
    ctx.fillRect(clampedX - boxW / 2, boxY, boxW, 24);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, clampedX, boxY + 12.5);
    ctx.restore();
  };

  const closeMarkers = Math.abs(meanX - medianX) < 120;
  drawMarker(meanX, '#4f46e5', `Mean ${stats.mean.toFixed(1)}`, 6);
  drawMarker(
    medianX,
    '#059669',
    `Median ${stats.median.toFixed(1)}`,
    closeMarkers ? 34 : 6,
  );

  // X-axis ticks
  ctx.font = '500 18px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#64748b';
  const xTicks = 6;
  for (let i = 0; i <= xTicks; i++) {
    const val = domainMin + (span * i) / xTicks;
    const px = xScale(val);
    ctx.fillText(String(Math.round(val)), px, margin.top + plotH + 10);
  }

  // Axis Labels
  ctx.font = 'bold 18px Helvetica, Arial, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.textAlign = 'center';
  ctx.fillText('Title Length (characters)', margin.left + plotW / 2, height - 26);

  ctx.save();
  ctx.translate(26, margin.top + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillText('Probability Density', 0, 0);
  ctx.restore();

  // Top Header Legend
  ctx.font = '600 17px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1e293b';
  ctx.fillText(`Histogram Density (${bins.length} bins) & Gaussian KDE`, margin.left, 24);

  const legendItems = [
    { label: 'Histogram', color: '#4f46e5', kind: 'box' as const },
    { label: 'KDE Curve', color: '#7c3aed', kind: 'line' as const },
    { label: 'Mean', color: '#4f46e5', kind: 'dash' as const },
    { label: 'Median', color: '#059669', kind: 'dash' as const },
  ];
  let lx = width - margin.right - 445;
  ctx.font = '500 16px Helvetica, Arial, sans-serif';
  for (const item of legendItems) {
    if (item.kind === 'box') {
      ctx.fillStyle = 'rgba(79, 70, 229, 0.55)';
      ctx.fillRect(lx, 17, 16, 14);
    } else {
      ctx.beginPath();
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.kind === 'line' ? 3.5 : 2.5;
      ctx.setLineDash(item.kind === 'dash' ? [5, 4] : []);
      ctx.moveTo(lx, 24);
      ctx.lineTo(lx + 20, 24);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = '#475569';
    ctx.fillText(item.label, lx + 25, 24);
    lx += item.kind === 'box' ? 115 : 110;
  }

  return canvas.toDataURL('image/png');
}

/**
 * Renders a print-ready high-DPI PNG of the Temporal Trend Time-Series chart
 * (period mean length + 3-period moving average).
 */
function renderTrendChartPngDataUrl(
  trend: TrendAnalysisResult,
): string | null {
  if (typeof document === 'undefined' || !trend.hasDates || trend.buckets.length < 2) {
    return null;
  }

  const width = 1200;
  const height = 420;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  const margin = { top: 52, right: 34, bottom: 72, left: 82 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const vals = trend.buckets.flatMap((b) =>
    b.movingAverageMean !== null ? [b.meanLength, b.movingAverageMean] : [b.meanLength],
  );
  const yMinRaw = Math.min(...vals);
  const yMaxRaw = Math.max(...vals);
  const yPad = Math.max(2, (yMaxRaw - yMinRaw) * 0.2);
  const domY0 = Math.max(0, yMinRaw - yPad);
  const domY1 = yMaxRaw + yPad;
  const ySpan = Math.max(1, domY1 - domY0);

  const n = trend.buckets.length;
  const xScale = (idx: number) =>
    margin.left + (n > 1 ? (idx / (n - 1)) * plotW : plotW / 2);
  const yScale = (v: number) => margin.top + plotH - ((v - domY0) / ySpan) * plotH;

  // Gridlines & Y labels
  ctx.font = '500 16px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= 4; i++) {
    const val = domY0 + (ySpan * i) / 4;
    const py = yScale(val);
    ctx.beginPath();
    ctx.strokeStyle = i === 0 ? '#94a3b8' : '#e2e8f0';
    ctx.lineWidth = i === 0 ? 1.5 : 1;
    if (i > 0) ctx.setLineDash([5, 5]);
    else ctx.setLineDash([]);
    ctx.moveTo(margin.left, py);
    ctx.lineTo(width - margin.right, py);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#64748b';
    ctx.fillText(val.toFixed(1), margin.left - 12, py);
  }

  // Mean Length line
  ctx.beginPath();
  trend.buckets.forEach((b, idx) => {
    const px = xScale(idx);
    const py = yScale(b.meanLength);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.strokeStyle = '#4f46e5';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Points
  trend.buckets.forEach((b, idx) => {
    const px = xScale(idx);
    const py = yScale(b.meanLength);
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#4f46e5';
    ctx.fill();
  });

  // Moving Average line
  const hasMa = trend.buckets.some((b) => b.movingAverageMean !== null);
  if (hasMa) {
    ctx.beginPath();
    let started = false;
    trend.buckets.forEach((b, idx) => {
      if (b.movingAverageMean === null) return;
      const px = xScale(idx);
      const py = yScale(b.movingAverageMean);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    });
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([7, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // X labels (up to 7 evenly spaced)
  ctx.font = '500 14px Helvetica, Arial, sans-serif';
  ctx.fillStyle = '#64748b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const step = Math.max(1, Math.ceil(n / 7));
  for (let i = 0; i < n; i += step) {
    ctx.fillText(sanitizePdfText(trend.buckets[i].label), xScale(i), margin.top + plotH + 12);
  }
  if ((n - 1) % step !== 0) {
    ctx.fillText(sanitizePdfText(trend.buckets[n - 1].label), xScale(n - 1), margin.top + plotH + 12);
  }

  // Header & Legend
  ctx.font = '600 17px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1e293b';
  ctx.fillText(
    `Temporal Mean Title Length (${trend.granularity === 'day' ? 'Daily' : 'Monthly'}, ${trend.buckets.length} periods)`,
    margin.left,
    24,
  );

  let lx = width - margin.right - 290;
  ctx.font = '500 15px Helvetica, Arial, sans-serif';
  ctx.beginPath();
  ctx.strokeStyle = '#4f46e5';
  ctx.lineWidth = 3;
  ctx.moveTo(lx, 24);
  ctx.lineTo(lx + 24, 24);
  ctx.stroke();
  ctx.fillStyle = '#475569';
  ctx.fillText('Period Mean', lx + 30, 24);

  if (hasMa) {
    lx += 140;
    ctx.beginPath();
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([6, 4]);
    ctx.moveTo(lx, 24);
    ctx.lineTo(lx + 24, 24);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#475569';
    ctx.fillText('3-Period MA', lx + 30, 24);
  }

  return canvas.toDataURL('image/png');
}

/**
 * Renders a print-ready high-DPI PNG of the Title Length vs. Outcome scatter plot
 * with OLS trendline (automatically using log10 scale for skewed outcomes).
 */
function renderOutcomeScatterPngDataUrl(
  result: OutcomeCorrelationResult,
): { dataUrl: string; usedLogScale: boolean } | null {
  if (typeof document === 'undefined' || !result.hasOutcomes || result.points.length < 3) {
    return null;
  }

  const width = 1200;
  const height = 470;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  const positiveValues = result.points.map((p) => p.outcome).filter((v) => v > 0);
  const minPos = positiveValues.length > 0 ? Math.min(...positiveValues) : 1;
  const maxVal = Math.max(...result.points.map((p) => p.outcome), 1);
  const usedLogScale = maxVal / Math.max(1, minPos) >= 20 && result.logRegression !== null;

  const reg = usedLogScale ? result.logRegression : result.linearRegression;

  const margin = { top: 54, right: 34, bottom: 64, left: 102 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const p of result.points) {
    if (p.length < xMin) xMin = p.length;
    if (p.length > xMax) xMax = p.length;
    const yVal = usedLogScale ? p.logOutcome : p.outcome;
    if (yVal < yMin) yMin = yVal;
    if (yVal > yMax) yMax = yVal;
  }
  const xPad = Math.max(2, (xMax - xMin) * 0.05);
  const yPad = Math.max(0.1, (yMax - yMin) * 0.08);
  const domX0 = Math.max(0, xMin - xPad);
  const domX1 = xMax + xPad;
  const domY0 = Math.max(0, yMin - yPad);
  const domY1 = yMax + yPad;

  const xSpan = Math.max(1, domX1 - domX0);
  const ySpan = Math.max(1e-6, domY1 - domY0);

  const xScale = (x: number) => margin.left + ((x - domX0) / xSpan) * plotW;
  const yScale = (y: number) => margin.top + plotH - ((y - domY0) / ySpan) * plotH;

  // Grid & Y-axis ticks
  ctx.font = '500 17px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const ySteps = 4;
  for (let i = 0; i <= ySteps; i++) {
    const frac = i / ySteps;
    const yVal = domY0 + ySpan * frac;
    const py = yScale(yVal);
    ctx.beginPath();
    ctx.strokeStyle = i === 0 ? '#94a3b8' : '#e2e8f0';
    ctx.lineWidth = i === 0 ? 1.5 : 1;
    if (i > 0) ctx.setLineDash([5, 5]);
    else ctx.setLineDash([]);
    ctx.moveTo(margin.left, py);
    ctx.lineTo(width - margin.right, py);
    ctx.stroke();
    ctx.setLineDash([]);

    const labelVal = usedLogScale ? Math.max(0, Math.pow(10, yVal) - 1) : yVal;
    ctx.fillStyle = '#64748b';
    ctx.fillText(formatOutcomeCompact(labelVal), margin.left - 12, py);
  }

  // Sample down display points if massive while keeping regression exact over all N
  const maxPlotPoints = 1400;
  const stride = Math.max(1, Math.ceil(result.points.length / maxPlotPoints));
  ctx.fillStyle = 'rgba(16, 185, 129, 0.52)';
  ctx.strokeStyle = 'rgba(5, 150, 105, 0.8)';
  ctx.lineWidth = 1;
  for (let i = 0; i < result.points.length; i += stride) {
    const pt = result.points[i];
    const px = xScale(pt.length);
    const py = yScale(usedLogScale ? pt.logOutcome : pt.outcome);
    ctx.beginPath();
    ctx.arc(px, py, result.points.length > 400 ? 4 : 6, 0, Math.PI * 2);
    ctx.fill();
    if (result.points.length <= 250) ctx.stroke();
  }

  // OLS Trendline
  if (reg) {
    const tx0 = xScale(reg.xMin);
    const ty0 = yScale(reg.intercept + reg.slope * reg.xMin);
    const tx1 = xScale(reg.xMax);
    const ty1 = yScale(reg.intercept + reg.slope * reg.xMax);
    ctx.save();
    ctx.beginPath();
    ctx.strokeStyle = '#4f46e5';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([8, 5]);
    ctx.moveTo(tx0, Math.max(margin.top, Math.min(margin.top + plotH, ty0)));
    ctx.lineTo(tx1, Math.max(margin.top, Math.min(margin.top + plotH, ty1)));
    ctx.stroke();
    ctx.restore();
  }

  // X-axis ticks
  ctx.font = '500 17px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#64748b';
  const xTicks = 6;
  for (let i = 0; i <= xTicks; i++) {
    const val = domX0 + (xSpan * i) / xTicks;
    ctx.fillText(String(Math.round(val)), xScale(val), margin.top + plotH + 10);
  }

  // Axis Labels
  ctx.font = 'bold 18px Helvetica, Arial, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.textAlign = 'center';
  ctx.fillText('Title Length (characters)', margin.left + plotW / 2, height - 26);

  ctx.save();
  ctx.translate(28, margin.top + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillText(
    sanitizePdfText(
      usedLogScale ? `${result.outcomeLabel} (log10 scale)` : result.outcomeLabel,
    ),
    0,
    0,
  );
  ctx.restore();

  // Header & Legend
  ctx.font = '600 17px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1e293b';
  const r2Text = reg ? ` · R² = ${reg.rSquared.toFixed(3)}` : '';
  ctx.fillText(
    sanitizePdfText(
      `Title Length vs. ${result.outcomeLabel} (${usedLogScale ? 'Log10' : 'Linear'} scale, n=${result.validCount.toLocaleString()})${r2Text}`,
    ),
    margin.left,
    24,
  );

  let lx = width - margin.right - 270;
  ctx.font = '500 16px Helvetica, Arial, sans-serif';
  ctx.fillStyle = 'rgba(16, 185, 129, 0.72)';
  ctx.beginPath();
  ctx.arc(lx, 24, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.fillText('Observed', lx + 12, 24);
  lx += 115;
  ctx.beginPath();
  ctx.strokeStyle = '#4f46e5';
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 4]);
  ctx.moveTo(lx, 24);
  ctx.lineTo(lx + 24, 24);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#475569';
  ctx.fillText('OLS Trend', lx + 30, 24);

  return { dataUrl: canvas.toDataURL('image/png'), usedLogScale };
}

/**
 * Renders a print-ready high-DPI PNG of the Normal Q-Q Plot comparing
 * observed title lengths against theoretical Gaussian quantiles.
 */
function renderQqPlotPngDataUrl(normality: NormalityTestResult): string | null {
  if (typeof document === 'undefined' || normality.qqPoints.length < 3) {
    return null;
  }

  const width = 1200;
  const height = 440;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  const margin = { top: 52, right: 34, bottom: 64, left: 90 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const pt of normality.qqPoints) {
    if (pt.theoreticalZ < xMin) xMin = pt.theoreticalZ;
    if (pt.theoreticalZ > xMax) xMax = pt.theoreticalZ;
    if (pt.observed < yMin) yMin = pt.observed;
    if (pt.observed > yMax) yMax = pt.observed;
    if (pt.expectedNormal < yMin) yMin = pt.expectedNormal;
    if (pt.expectedNormal > yMax) yMax = pt.expectedNormal;
  }

  const xPad = Math.max(0.2, (xMax - xMin) * 0.05);
  const yPad = Math.max(2, (yMax - yMin) * 0.06);
  const domX0 = xMin - xPad;
  const domX1 = xMax + xPad;
  const domY0 = yMin - yPad;
  const domY1 = yMax + yPad;
  const xSpan = Math.max(0.1, domX1 - domX0);
  const ySpan = Math.max(1, domY1 - domY0);

  const xScale = (x: number) => margin.left + ((x - domX0) / xSpan) * plotW;
  const yScale = (y: number) => margin.top + plotH - ((y - domY0) / ySpan) * plotH;

  // Gridlines & Y ticks
  ctx.font = '500 16px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= 4; i++) {
    const val = domY0 + (ySpan * i) / 4;
    const py = yScale(val);
    ctx.beginPath();
    ctx.strokeStyle = i === 0 ? '#94a3b8' : '#e2e8f0';
    ctx.lineWidth = i === 0 ? 1.5 : 1;
    if (i > 0) ctx.setLineDash([5, 5]);
    else ctx.setLineDash([]);
    ctx.moveTo(margin.left, py);
    ctx.lineTo(width - margin.right, py);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#64748b';
    ctx.fillText(String(Math.round(val)), margin.left - 12, py);
  }

  // Theoretical normal reference line
  const lineStart = normality.qqPoints[0];
  const lineEnd = normality.qqPoints[normality.qqPoints.length - 1];
  ctx.beginPath();
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 2.8;
  ctx.setLineDash([7, 5]);
  ctx.moveTo(xScale(lineStart.theoreticalZ), yScale(lineStart.expectedNormal));
  ctx.lineTo(xScale(lineEnd.theoreticalZ), yScale(lineEnd.expectedNormal));
  ctx.stroke();
  ctx.setLineDash([]);

  // Observed quantile scatter points
  ctx.fillStyle = 'rgba(79, 70, 229, 0.72)';
  ctx.strokeStyle = 'rgba(55, 48, 163, 0.9)';
  ctx.lineWidth = 1;
  for (const pt of normality.qqPoints) {
    ctx.beginPath();
    ctx.arc(xScale(pt.theoreticalZ), yScale(pt.observed), 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // X ticks
  ctx.font = '500 16px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#64748b';
  for (let i = 0; i <= 4; i++) {
    const zVal = domX0 + (xSpan * i) / 4;
    ctx.fillText(zVal.toFixed(1), xScale(zVal), margin.top + plotH + 10);
  }

  // Axis labels
  ctx.font = 'bold 17px Helvetica, Arial, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.textAlign = 'center';
  ctx.fillText('Theoretical Normal Quantiles (z)', margin.left + plotW / 2, height - 24);

  ctx.save();
  ctx.translate(26, margin.top + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillText('Observed Length (chars)', 0, 0);
  ctx.restore();

  // Header & legend
  ctx.font = '600 17px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1e293b';
  ctx.fillText(
    `Normal Q-Q Plot (n=${normality.n.toLocaleString()}, ${normality.isNormal05 ? 'Consistent w/ Normal' : 'Non-Normal p < 0.05'})`,
    margin.left,
    24,
  );

  let lx = width - margin.right - 290;
  ctx.font = '500 15px Helvetica, Arial, sans-serif';
  ctx.fillStyle = 'rgba(79, 70, 229, 0.8)';
  ctx.beginPath();
  ctx.arc(lx, 24, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.fillText('Observed', lx + 11, 24);
  lx += 105;
  ctx.beginPath();
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 2.8;
  ctx.setLineDash([6, 4]);
  ctx.moveTo(lx, 24);
  ctx.lineTo(lx + 22, 24);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#475569';
  ctx.fillText('Normal Reference', lx + 28, 24);

  return canvas.toDataURL('image/png');
}

function renderHeatmapPngDataUrl(heatmap: PublishingHeatmapResult): string | null {
  if (typeof document === 'undefined' || !heatmap.hasDates) return null;
  const width = 1240;
  const height = 400;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    heatmap.hasTimeOfDay
      ? 'Publishing Cadence Heatmap (Day of Week x UTC Hour)'
      : 'Publishing Cadence by Day of Week (Date-Only Timestamps)',
    32,
    38,
  );

  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  if (heatmap.hasTimeOfDay) {
    const padL = 82;
    const padT = 66;
    const gridW = width - padL - 36;
    const gridH = height - padT - 48;
    const cellW = gridW / 24;
    const cellH = gridH / 7;
    const maxC = Math.max(1, heatmap.maxCount);

    for (let d = 0; d < 7; d++) {
      ctx.fillStyle = '#475569';
      ctx.font = '14px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(dayNames[d], padL - 12, padT + d * cellH + cellH / 2);

      for (let h = 0; h < 24; h++) {
        const count = heatmap.matrix7x24[d]?.[h]?.count ?? 0;
        const ratio = count / maxC;
        ctx.fillStyle =
          count === 0
            ? '#f1f5f9'
            : `rgba(79, 70, 229, ${(0.18 + ratio * 0.82).toFixed(3)})`;
        ctx.fillRect(padL + h * cellW + 2, padT + d * cellH + 2, cellW - 4, cellH - 4);
      }
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let h = 0; h < 24; h += 3) {
      ctx.fillText(`${String(h).padStart(2, '0')}h`, padL + h * cellW + cellW / 2, padT + gridH + 10);
    }
  } else {
    const padL = 82;
    const padT = 74;
    const chartW = width - padL - 60;
    const chartH = height - padT - 54;
    const barGap = 24;
    const barW = (chartW - barGap * 6) / 7;
    const maxDay = Math.max(1, heatmap.maxDayCount);

    heatmap.dayTotals7.forEach((d, idx) => {
      const h = (d.count / maxDay) * chartH;
      const x = padL + idx * (barW + barGap);
      const y = padT + chartH - h;
      ctx.fillStyle = '#4f46e5';
      ctx.fillRect(x, y, barW, h);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(d.count), x + barW / 2, y - 10);

      ctx.fillStyle = '#475569';
      ctx.font = '14px system-ui, -apple-system, sans-serif';
      ctx.fillText(d.label, x + barW / 2, padT + chartH + 20);
    });
  }

  return canvas.toDataURL('image/png');
}

function renderResidualPlotPngDataUrl(
  regression: MultipleRegressionResult,
): string | null {
  if (typeof document === 'undefined' || regression.residuals.length < 3) return null;
  const width = 1240;
  const height = 430;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Regression Residuals vs. Fitted (log10(${regression.outcomeLabel} + 1))`,
    32,
    36,
  );

  const padL = 88;
  const padR = 40;
  const padT = 62;
  const padB = 56;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xs = regression.residuals.map((p) => p.fitted);
  const ys = regression.residuals.map((p) => p.residual);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const spanX = Math.max(0.01, maxX - minX);
  const maxAbsY = Math.max(0.1, ...ys.map((y) => Math.abs(y)), regression.residualStdErr * 2.1);

  const toX = (x: number) => padL + ((x - minX) / spanX) * plotW;
  const toY = (y: number) => padT + plotH / 2 - (y / maxAbsY) * (plotH / 2);

  // +/- 2 sigma bands
  const twoSigma = regression.residualStdErr * 2;
  if (twoSigma > 0 && twoSigma <= maxAbsY) {
    ctx.strokeStyle = '#cbd5e1';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1.5;
    [twoSigma, -twoSigma].forEach((val) => {
      ctx.beginPath();
      ctx.moveTo(padL, toY(val));
      ctx.lineTo(width - padR, toY(val));
      ctx.stroke();
    });
    ctx.setLineDash([]);
  }

  // Zero line
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padL, toY(0));
  ctx.lineTo(width - padR, toY(0));
  ctx.stroke();

  // Axes
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(padL, padT, plotW, plotH);

  // Points
  ctx.fillStyle = 'rgba(79, 70, 229, 0.55)';
  const pts = regression.residuals.slice(0, 400);
  for (const pt of pts) {
    ctx.beginPath();
    ctx.arc(toX(pt.fitted), toY(pt.residual), 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Labels
  ctx.fillStyle = '#475569';
  ctx.font = '13px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`+${maxAbsY.toFixed(2)}`, padL - 10, padT + 10);
  ctx.fillText('0.00', padL - 10, toY(0) + 4);
  ctx.fillText(`-${maxAbsY.toFixed(2)}`, padL - 10, padT + plotH);

  ctx.textAlign = 'center';
  ctx.font = '14px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Fitted log10(${regression.outcomeLabel} + 1)`, padL + plotW / 2, height - 16);

  return canvas.toDataURL('image/png');
}

function renderMultiBoxPlotPngDataUrl(
  entries: Array<{ dataset: DatasetEntry; stats: FullStats }>,
): string | null {
  if (typeof document === 'undefined' || entries.length < 2) return null;
  const width = 1240;
  const height = Math.max(300, 120 + entries.length * 76);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('Multi-Dataset Title Length Box Plot Comparison', 32, 38);

  const padL = 240;
  const padR = 46;
  const padT = 70;
  const padB = 46;
  const plotW = width - padL - padR;

  const globalMin = Math.min(...entries.map((e) => e.stats.min));
  const globalMax = Math.max(...entries.map((e) => e.stats.max));
  const span = Math.max(1, globalMax - globalMin);
  const toX = (v: number) => padL + ((v - globalMin) / span) * plotW;

  const palette = ['#4f46e5', '#10b981', '#8b5cf6', '#f59e0b'];

  entries.forEach((entry, idx) => {
    const cy = padT + idx * 76 + 32;
    const st = entry.stats;
    const color = palette[idx % palette.length];

    // Label
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const shortName =
      entry.dataset.name.length > 26
        ? `${entry.dataset.name.slice(0, 24)}...`
        : entry.dataset.name;
    ctx.fillText(shortName, padL - 16, cy - 8);
    ctx.fillStyle = '#64748b';
    ctx.font = '12px monospace';
    ctx.fillText(`n=${st.count} med=${st.median.toFixed(0)}`, padL - 16, cy + 12);

    // Whisker line (Tukey fences clamped to min/max)
    const wLow = Math.max(st.min, st.outliers.lowerFence);
    const wHigh = Math.min(st.max, st.outliers.upperFence);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(toX(wLow), cy);
    ctx.lineTo(toX(wHigh), cy);
    ctx.moveTo(toX(wLow), cy - 12);
    ctx.lineTo(toX(wLow), cy + 12);
    ctx.moveTo(toX(wHigh), cy - 12);
    ctx.lineTo(toX(wHigh), cy + 12);
    ctx.stroke();

    // Box (Q1 to Q3)
    const bx = toX(st.q1);
    const bw = Math.max(4, toX(st.q3) - toX(st.q1));
    ctx.fillStyle = `${color}30`;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.fillRect(bx, cy - 18, bw, 36);
    ctx.strokeRect(bx, cy - 18, bw, 36);

    // Median line
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(toX(st.median), cy - 18);
    ctx.lineTo(toX(st.median), cy + 18);
    ctx.stroke();
  });

  // Axis ticks
  ctx.fillStyle = '#64748b';
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let i = 0; i <= 5; i++) {
    const val = globalMin + (span * i) / 5;
    const tx = toX(val);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tx, padT);
    ctx.lineTo(tx, height - padB);
    ctx.stroke();
    ctx.fillText(`${Math.round(val)} ch`, tx, height - padB + 8);
  }

  return canvas.toDataURL('image/png');
}

function renderParetoPngDataUrl(pareto: OutcomeParetoResult): string | null {
  if (typeof document === 'undefined' || pareto.points.length < 2) return null;
  const width = 1200;
  const height = 420;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    sanitizePdfText(
      `Outcome Concentration (Pareto) — Gini ${pareto.gini.toFixed(3)} · Top 20% = ${pareto.top20SharePct.toFixed(1)}%`,
    ),
    32,
    36,
  );

  const padL = 82;
  const padR = 40;
  const padT = 62;
  const padB = 56;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const toX = (pct: number) => padL + (pct / 100) * plotW;
  const toY = (pct: number) => padT + plotH - (pct / 100) * plotH;

  // Grid & axes
  for (let p = 0; p <= 100; p += 25) {
    ctx.strokeStyle = p === 0 ? '#94a3b8' : '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, toY(p));
    ctx.lineTo(width - padR, toY(p));
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '13px monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${p}%`, padL - 10, toY(p));

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`${p}%`, toX(p), padT + plotH + 10);
  }

  // Equality diagonal
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(toX(0), toY(0));
  ctx.lineTo(toX(100), toY(100));
  ctx.stroke();
  ctx.setLineDash([]);

  // Pareto curve fill + stroke
  ctx.beginPath();
  ctx.moveTo(toX(0), toY(0));
  for (const pt of pareto.points) {
    ctx.lineTo(toX(pt.pctTitles), toY(pt.pctOutcome));
  }
  ctx.lineTo(toX(100), toY(0));
  ctx.closePath();
  ctx.fillStyle = 'rgba(79, 70, 229, 0.14)';
  ctx.fill();

  ctx.beginPath();
  pareto.points.forEach((pt, idx) => {
    if (idx === 0) ctx.moveTo(toX(pt.pctTitles), toY(pt.pctOutcome));
    else ctx.lineTo(toX(pt.pctTitles), toY(pt.pctOutcome));
  });
  ctx.strokeStyle = '#4f46e5';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Top 20% guide
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(toX(20), toY(0));
  ctx.lineTo(toX(20), toY(pareto.top20SharePct));
  ctx.lineTo(toX(0), toY(pareto.top20SharePct));
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#334155';
  ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Cumulative Share of Titles (Ranked Highest to Lowest)', padL + plotW / 2, height - 18);

  return canvas.toDataURL('image/png');
}

function renderCorrelationMatrixPngDataUrl(
  matrixResult: FeatureCorrelationMatrixResult,
): string | null {
  if (typeof document === 'undefined' || matrixResult.features.length < 2) return null;
  const k = matrixResult.features.length;
  const width = 1100;
  const height = 560;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Feature Correlation Matrix (${matrixResult.method === 'spearman' ? 'Spearman rho' : 'Pearson r'}, n=${matrixResult.n.toLocaleString()})`,
    32,
    36,
  );

  const padL = 175;
  const padT = 86;
  const gridW = width - padL - 60;
  const gridH = height - padT - 34;
  const cellW = gridW / k;
  const cellH = gridH / k;

  ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
  for (let i = 0; i < k; i++) {
    ctx.fillStyle = '#334155';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(sanitizePdfText(matrixResult.features[i].shortLabel), padL + i * cellW + cellW / 2, padT - 10);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(sanitizePdfText(matrixResult.features[i].label), padL - 12, padT + i * cellH + cellH / 2);

    for (let j = 0; j < k; j++) {
      const val = matrixResult.matrix[i]?.[j];
      const x = padL + j * cellW + 2;
      const y = padT + i * cellH + 2;
      if (val === null || val === undefined || Number.isNaN(val)) {
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(x, y, cellW - 4, cellH - 4);
        ctx.fillStyle = '#94a3b8';
      } else {
        const mag = Math.min(1, Math.abs(val));
        ctx.fillStyle =
          val >= 0
            ? `rgba(79, 70, 229, ${(0.08 + mag * 0.78).toFixed(2)})`
            : `rgba(225, 29, 72, ${(0.08 + mag * 0.78).toFixed(2)})`;
        ctx.fillRect(x, y, cellW - 4, cellH - 4);
        ctx.fillStyle = mag > 0.55 ? '#ffffff' : '#1e293b';
      }
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        val === null || val === undefined ? '—' : val.toFixed(2),
        x + (cellW - 4) / 2,
        y + (cellH - 4) / 2,
      );
    }
  }

  return canvas.toDataURL('image/png');
}

function renderCohortDeltasPngDataUrl(
  cohort: TopVsBottomComparison,
): string | null {
  if (typeof document === 'undefined' || cohort.patternDeltas.length === 0) return null;
  const width = 1200;
  const height = 400;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    sanitizePdfText(
      `Top 25% vs Bottom 25% ${cohort.outcomeLabel} — Pattern Prevalence Shift (pp)`,
    ),
    32,
    36,
  );

  const items = cohort.patternDeltas;
  const padL = 190;
  const padR = 70;
  const padT = 66;
  const padB = 34;
  const plotW = width - padL - padR;
  const rowH = (height - padT - padB) / items.length;
  const maxAbs = Math.max(10, ...items.map((i) => Math.abs(i.deltaPp)));
  const zeroX = padL + plotW / 2;

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(zeroX, padT - 4);
  ctx.lineTo(zeroX, height - padB);
  ctx.stroke();

  items.forEach((item, idx) => {
    const cy = padT + idx * rowH + rowH / 2;
    const barH = Math.max(14, rowH * 0.56);
    const barW = (Math.abs(item.deltaPp) / maxAbs) * (plotW / 2 - 20);
    const bx = item.deltaPp >= 0 ? zeroX : zeroX - barW;

    ctx.fillStyle = '#334155';
    ctx.font = '14px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(sanitizePdfText(item.label), padL - 14, cy);

    ctx.fillStyle = item.deltaPp >= 0 ? '#10b981' : '#f43f5e';
    ctx.fillRect(bx, cy - barH / 2, Math.max(2, barW), barH);

    ctx.fillStyle = item.deltaPp >= 0 ? '#047857' : '#be123c';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = item.deltaPp >= 0 ? 'left' : 'right';
    ctx.fillText(
      `${item.deltaPp >= 0 ? '+' : ''}${item.deltaPp.toFixed(1)} pp`,
      item.deltaPp >= 0 ? bx + barW + 8 : bx - 8,
      cy,
    );
  });

  return canvas.toDataURL('image/png');
}

function renderSnapshotProjectionPngDataUrl(
  proj: SnapshotProjectionResult,
): string | null {
  if (typeof document === 'undefined' || !proj.hasEnoughForProjection || !proj.lengthSeries) {
    return null;
  }
  const series = proj.lengthSeries;
  const width = 1200;
  const height = 410;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    sanitizePdfText(
      `30-Day Snapshot Trend Projection (${series.metricLabel} · ${series.pointCount} snapshots)`,
    ),
    32,
    36,
  );

  const padL = 78;
  const padR = 46;
  const padT = 66;
  const padB = 56;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxDay = Math.max(
    1,
    series.projection[series.projection.length - 1]?.dayFromStart ?? 30,
  );
  const minY = series.minY;
  const spanY = Math.max(1, series.maxY - minY);
  const toX = (d: number) => padL + (d / maxDay) * plotW;
  const toY = (v: number) => padT + plotH - ((v - minY) / spanY) * plotH;

  // Grid lines
  for (let i = 0; i <= 4; i++) {
    const val = minY + (spanY * i) / 4;
    const py = toY(val);
    ctx.strokeStyle = i === 0 ? '#94a3b8' : '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, py);
    ctx.lineTo(width - padR, py);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '13px monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${val.toFixed(1)} ch`, padL - 10, py);
  }

  // Projection zone tint
  const splitX = toX(series.historical[series.historical.length - 1]?.dayFromStart ?? 0);
  ctx.fillStyle = 'rgba(79, 70, 229, 0.05)';
  ctx.fillRect(splitX, padT, width - padR - splitX, plotH);

  // 95% CI ribbon if available
  const ciPts = series.projection.filter((p) => p.ciLow !== null && p.ciHigh !== null);
  if (ciPts.length >= 2) {
    ctx.beginPath();
    ciPts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(toX(p.dayFromStart), toY(p.ciHigh as number));
      else ctx.lineTo(toX(p.dayFromStart), toY(p.ciHigh as number));
    });
    for (let i = ciPts.length - 1; i >= 0; i--) {
      ctx.lineTo(toX(ciPts[i].dayFromStart), toY(ciPts[i].ciLow as number));
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(139, 92, 246, 0.16)';
    ctx.fill();
  }

  // Historical polyline
  ctx.beginPath();
  series.historical.forEach((pt, idx) => {
    if (idx === 0) ctx.moveTo(toX(pt.dayFromStart), toY(pt.value));
    else ctx.lineTo(toX(pt.dayFromStart), toY(pt.value));
  });
  ctx.strokeStyle = '#4f46e5';
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Projected dashed line
  if (series.projection.length >= 2) {
    ctx.beginPath();
    ctx.setLineDash([7, 5]);
    series.projection.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(toX(pt.dayFromStart), toY(pt.predicted));
      else ctx.lineTo(toX(pt.dayFromStart), toY(pt.predicted));
    });
    ctx.strokeStyle = '#8b5cf6';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Historical dots
  series.historical.forEach((pt) => {
    ctx.beginPath();
    ctx.arc(toX(pt.dayFromStart), toY(pt.value), 5, 0, Math.PI * 2);
    ctx.fillStyle = '#4f46e5';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });

  // Labels
  ctx.fillStyle = '#64748b';
  ctx.font = '13px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(series.historical[0]?.dateLabel ?? 'Start', toX(0), padT + plotH + 10);
  ctx.fillText(
    series.historical[series.historical.length - 1]?.dateLabel ?? 'Latest',
    splitX,
    padT + plotH + 10,
  );
  ctx.fillText(
    `+30d (${series.projectedDay30Value.toFixed(1)} ch)`,
    width - padR - 44,
    padT + plotH + 10,
  );

  return canvas.toDataURL('image/png');
}

export function buildStatisticalPdfDocument(input: PdfReportInput): jsPDF {
  const {
    dataset,
    stats,
    bins,
    keywordIntel,
    outcomeCorrelation,
    scoredVariations,
    comparisonEntries,
  } = input;

  const sections: PdfSectionOptions = {
    ...DEFAULT_PDF_SECTIONS,
    ...(input.sections ?? {}),
  };

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const generatedAt = new Date().toLocaleString();

  // Top Header Banner
  doc.setFillColor(79, 70, 229); // Indigo-600
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(224, 231, 255);
  doc.text('TITLEANALYSIS STUDIO  |  STATISTICAL & INTELLIGENCE REPORT', 14, 11);

  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text(sanitizePdfText(dataset.name), 14, 20, { maxWidth: 182 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(224, 231, 255);
  doc.text(
    sanitizePdfText(
      `Provenance: ${formatProvenance(dataset.provenance)}  |  Generated: ${generatedAt}`,
    ),
    14,
    28,
  );

  // KPI Highlight Strip
  let y = 41;
  const kpis = [
    { label: 'TOTAL TITLES (N)', value: stats.count.toLocaleString() },
    { label: 'MEAN / MEDIAN', value: `${stats.mean.toFixed(1)} / ${stats.median.toFixed(1)}` },
    { label: 'STD DEV / IQR', value: `${stats.std.toFixed(1)} / ${stats.iqr.toFixed(1)}` },
    { label: 'MIN / MAX RANGE', value: `${stats.min} - ${stats.max} ch` },
  ];
  const cardW = (pageWidth - 28 - 9) / 4;
  kpis.forEach((kpi, idx) => {
    const x = 14 + idx * (cardW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, cardW, 16, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 3, y + 5.5);

    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(sanitizePdfText(kpi.value), x + 3, y + 12.2);
  });

  y += 23;

  let sectionNum = 1;

  // 1. Active Dataset Metadata & Data Quality Table
  if (sections.metadata) {
    y = drawSectionHeading(
      doc,
      `${sectionNum}. Active Dataset Metadata & Provenance`,
      y,
    );
    sectionNum++;
    const q = dataset.quality;
    const metadataRows: Array<[string, string, string, string]> = [
      [
        'Dataset Name',
        sanitizePdfText(dataset.name),
        'Dataset ID',
        sanitizePdfText(dataset.id),
      ],
      [
        'Provenance',
        sanitizePdfText(formatProvenance(dataset.provenance)),
        'Storage Backend',
        sanitizePdfText(dataset.storageBackend ?? (dataset.isBuiltIn ? 'builtin' : 'localstorage')),
      ],
      [
        'Created At',
        sanitizePdfText(formatDateDisplay(dataset.createdAt)),
        'Last Updated',
        sanitizePdfText(formatDateDisplay(dataset.updatedAt)),
      ],
      [
        'Valid Observations',
        `${q.validCount.toLocaleString()} (of ${q.totalRowsDetected.toLocaleString()} detected)`,
        'Unique Titles',
        `${q.uniqueTitleCount.toLocaleString()} (${q.duplicateCount.toLocaleString()} duplicates)`,
      ],
      [
        'Title Column',
        sanitizePdfText(q.titleColumn ?? 'title'),
        'CSV Delimiter / Encoding',
        `${sanitizePdfText(q.delimiter ?? ',')} / ${sanitizePdfText(q.encoding ?? 'utf-8')}`,
      ],
      [
        'Date Column',
        q.dateColumn
          ? sanitizePdfText(`${q.dateColumn} (${(q.datedRowCount ?? 0).toLocaleString()} dated)`)
          : 'Not mapped',
        'Outcome Column',
        q.outcomeColumn
          ? sanitizePdfText(`${q.outcomeColumn} (${(q.outcomeRowCount ?? 0).toLocaleString()} values)`)
          : 'Not mapped',
      ],
      [
        'Empty / Invalid Rows',
        `${q.emptyRows.toLocaleString()} empty / ${q.invalidRows.toLocaleString()} invalid`,
        'Row Cap Truncation',
        q.truncated ? `Truncated at ${q.maxRowLimit.toLocaleString()} rows` : 'Complete (not truncated)',
      ],
    ];

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [['Metadata Field', 'Value', 'Quality Metric', 'Value']],
      body: metadataRows,
      theme: 'grid',
      styles: {
        fontSize: 8,
        cellPadding: 2.3,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [51, 65, 85],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 34 },
        1: { cellWidth: 57 },
        2: { fontStyle: 'bold', cellWidth: 36 },
        3: { cellWidth: 55 },
      },
    });

    y = getLastTableY(doc, y + 40) + 4;
    if (dataset.description) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      const wrapped = doc.splitTextToSize(
        sanitizePdfText(`Description: ${dataset.description}`),
        182,
      );
      y = ensureRoom(doc, y, wrapped.length * 4 + 4);
      doc.text(wrapped, 14, y);
      y += wrapped.length * 4 + 5;
    } else {
      y += 4;
    }
  }

  // Descriptive Statistics & Outlier Summary Table
  if (sections.summaryStats) {
    y = drawSectionHeading(
      doc,
      `${sectionNum}. Descriptive Statistics & Tukey Outlier Fences`,
      y,
    );
    sectionNum++;
    const modeDisplay =
      stats.modes.length > 0
        ? `${stats.modes.slice(0, 6).join(', ')}${stats.modes.length > 6 ? '...' : ''} (freq: ${stats.modeFrequency.toLocaleString()})`
        : 'None (all values unique)';

    const summaryRows: Array<[string, string, string]> = [
      ['Observation Count (N)', stats.count.toLocaleString(), 'Total non-empty titles analyzed'],
      ['Mean Length', `${stats.mean.toFixed(4)} chars`, 'Arithmetic average code-point length'],
      ['Median Length (P50)', `${stats.median.toFixed(2)} chars`, 'Middle value (50th percentile)'],
      ['Mode(s)', sanitizePdfText(modeDisplay), 'Most frequent integer title length(s)'],
      ['Sample Standard Deviation', `${stats.std.toFixed(4)} chars`, 'Dispersion with Bessel correction (ddof = 1)'],
      ['Sample Variance', stats.variance.toFixed(4), 'Squared sample standard deviation'],
      ['Minimum / Maximum', `${stats.min} / ${stats.max} chars`, `Full span range: ${stats.range} chars`],
      ['First Quartile (Q1 / P25)', `${stats.q1.toFixed(2)} chars`, '25% of titles are at or below this length'],
      ['Third Quartile (Q3 / P75)', `${stats.q3.toFixed(2)} chars`, '75% of titles are at or below this length'],
      ['Interquartile Range (IQR)', `${stats.iqr.toFixed(2)} chars`, 'Middle 50% spread (Q3 - Q1)'],
      [
        'Sample Skewness (G1)',
        stats.skewness !== null ? stats.skewness.toFixed(4) : 'N/A (N < 3 or zero variance)',
        'Adjusted Fisher-Pearson asymmetry measure',
      ],
      [
        'Tukey Outlier Fences (1.5xIQR)',
        `[${stats.outliers.lowerFence.toFixed(2)}, ${stats.outliers.upperFence.toFixed(2)}]`,
        `${stats.outliers.totalOutlierCount.toLocaleString()} outliers (${stats.outliers.outlierPercentage.toFixed(2)}%: ${stats.outliers.lowerOutlierCount} low, ${stats.outliers.upperOutlierCount} high)`,
      ],
    ];

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [['Statistic', 'Computed Value', 'Statistical Interpretation']],
      body: summaryRows,
      theme: 'striped',
      styles: {
        fontSize: 8,
        cellPadding: 2.3,
        textColor: [30, 41, 59],
      },
      headStyles: {
        fillColor: [79, 70, 229],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 50 },
        1: { cellWidth: 46 },
        2: { cellWidth: 86 },
      },
    });

    y = getLastTableY(doc, y + 60) + 8;
  }

  // Embedded Histogram & Gaussian KDE Distribution Chart
  if (sections.histogramChart) {
    const chartDataUrl = renderHistogramKdePngDataUrl(dataset.lengths, bins, stats);
    if (chartDataUrl) {
      y = ensureRoom(doc, y, 86);
      y = drawSectionHeading(doc, `${sectionNum}. Title Length Distribution & KDE Chart`, y);
      sectionNum++;
      doc.addImage(chartDataUrl, 'PNG', 14, y, 182, 71.3);
      y += 78;
    }
  }

  // Normal Q-Q Plot PNG & Normality Diagnostics Table
  if (sections.normalityAndQq && input.normality) {
    const nm = input.normality;
    const qqDataUrl = renderQqPlotPngDataUrl(nm);
    y = ensureRoom(doc, y, qqDataUrl ? 105 : 44);
    y = drawSectionHeading(
      doc,
      `${sectionNum}. Normality Diagnostics & Q-Q Plot`,
      y,
    );
    sectionNum++;

    if (qqDataUrl) {
      doc.addImage(qqDataUrl, 'PNG', 14, y, 182, 66.7);
      y += 72;
    }

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [['Diagnostic Test', 'Statistic', 'p-value', 'Interpretation']],
      body: [
        [
          'Jarque-Bera',
          nm.jarqueBeraStat.toFixed(3),
          formatPValue(nm.jarqueBeraP),
          nm.jarqueBeraP < 0.05 ? 'Departs from normality (p < 0.05)' : 'Consistent with normality',
        ],
        [
          'Anderson-Darling',
          nm.andersonDarlingStat.toFixed(4),
          formatPValue(nm.andersonDarlingP),
          nm.andersonDarlingP < 0.05 ? 'Tail/shape departure (p < 0.05)' : 'Consistent with normality',
        ],
        [
          'Skewness / Excess Kurtosis',
          `${nm.skewness >= 0 ? '+' : ''}${nm.skewness.toFixed(3)} / ${nm.excessKurtosis >= 0 ? '+' : ''}${nm.excessKurtosis.toFixed(3)}`,
          '-',
          'Normal benchmark is 0.0 / 0.0',
        ],
      ],
      theme: 'striped',
      styles: { fontSize: 7.7, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [51, 65, 85],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
    });

    y = getLastTableY(doc, y + 25) + 4;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.4);
    doc.setTextColor(71, 85, 105);
    const wrappedVerdict = doc.splitTextToSize(sanitizePdfText(nm.verdict), 182);
    y = ensureRoom(doc, y, wrappedVerdict.length * 3.6 + 4);
    doc.text(wrappedVerdict, 14, y);
    y += wrappedVerdict.length * 3.6 + 6;
  }

  // Percentile Breakdown Table
  if (sections.percentiles) {
    y = drawSectionHeading(doc, `${sectionNum}. Percentile Distribution Table`, y);
    sectionNum++;
    const percentileRows = stats.percentiles.map((p) => [
      p.label,
      `${(p.percentile * 100).toFixed(0)}%`,
      `${p.value.toFixed(2)} chars`,
      `${(p.percentile * 100).toFixed(0)}% of titles in the dataset are ${p.value.toFixed(1)} characters or shorter`,
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [['Label', 'Quantile', 'Character Length', 'Meaning']],
      body: percentileRows,
      theme: 'striped',
      styles: {
        fontSize: 8,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
      },
      headStyles: {
        fillColor: [51, 65, 85],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 22 },
        1: { cellWidth: 22 },
        2: { cellWidth: 34 },
        3: { cellWidth: 104 },
      },
    });

    y = getLastTableY(doc, y + 40) + 8;
  }

  // Histogram Distribution Bins Table
  if (sections.bins && bins.length > 0) {
    y = drawSectionHeading(
      doc,
      `${sectionNum}. Histogram Length Distribution (${bins.length} Bins)`,
      y,
    );
    sectionNum++;
    const binRows = bins.map((b) => [
      `Bin ${b.index + 1}`,
      `${b.x0.toFixed(1)} - ${b.x1.toFixed(1)} chars`,
      b.count.toLocaleString(),
      `${b.percentage.toFixed(2)}%`,
      b.density.toFixed(5),
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [['Bin', 'Character Range', 'Title Count', 'Share (%)', 'Density']],
      body: binRows,
      theme: 'striped',
      styles: {
        fontSize: 7.8,
        cellPadding: 2,
        textColor: [30, 41, 59],
      },
      headStyles: {
        fillColor: [51, 65, 85],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
    });

    y = getLastTableY(doc, y + 40) + 8;
  }

  // Temporal Trend Chart PNG (when dates exist)
  if (sections.trendChart && input.trendAnalysis?.hasDates) {
    const trendPng = renderTrendChartPngDataUrl(input.trendAnalysis);
    if (trendPng) {
      y = ensureRoom(doc, y, 78);
      y = drawSectionHeading(
        doc,
        `${sectionNum}. Temporal Title-Length Trend (${input.trendAnalysis.datedCount.toLocaleString()} Dated Titles)`,
        y,
      );
      sectionNum++;
      doc.addImage(trendPng, 'PNG', 14, y, 182, 63.7);
      y += 70;
    }
  }

  // Publishing Cadence Heatmap PNG
  if (sections.heatmapChart && input.heatmap?.hasDates) {
    const heatmapPng = renderHeatmapPngDataUrl(input.heatmap);
    if (heatmapPng) {
      y = ensureRoom(doc, y, 72);
      y = drawSectionHeading(
        doc,
        `${sectionNum}. Publishing Cadence Heatmap (${input.heatmap.totalDated.toLocaleString()} Dated Titles)`,
        y,
      );
      sectionNum++;
      doc.addImage(heatmapPng, 'PNG', 14, y, 182, 58.7);
      y += 65;
    }
  }

  // Outcome Scatter Plot PNG (when outcome data exists)
  if (sections.outcomeScatterChart && outcomeCorrelation?.hasOutcomes) {
    const scatter = renderOutcomeScatterPngDataUrl(outcomeCorrelation);
    if (scatter) {
      y = ensureRoom(doc, y, 86);
      y = drawSectionHeading(
        doc,
        `${sectionNum}. Title Length vs. ${outcomeCorrelation.outcomeLabel} Scatter Plot`,
        y,
      );
      sectionNum++;
      doc.addImage(scatter.dataUrl, 'PNG', 14, y, 182, 71.3);
      y += 78;
    }
  }

  // Outcome Correlation Summary Table & Length Buckets
  if (sections.outcomeCorrelation && outcomeCorrelation?.hasOutcomes) {
    y = drawSectionHeading(
      doc,
      `${sectionNum}. Outcome Correlation Summary (${outcomeCorrelation.outcomeLabel}, n=${outcomeCorrelation.validCount.toLocaleString()})`,
      y,
    );
    sectionNum++;

    const corrRows: Array<[string, string, string, string, string, string]> = [];
    if (outcomeCorrelation.pearson) {
      const p = outcomeCorrelation.pearson;
      corrRows.push([
        'Pearson r (Linear)',
        `${p.coefficient >= 0 ? '+' : ''}${p.coefficient.toFixed(4)}`,
        p.tStatistic.toFixed(3),
        String(p.df),
        formatPValue(p.pValue),
        `${p.strength}${outcomeCorrelation.linearRegression ? ` (R2=${outcomeCorrelation.linearRegression.rSquared.toFixed(3)})` : ''}`,
      ]);
    }
    if (outcomeCorrelation.pearsonLog) {
      const p = outcomeCorrelation.pearsonLog;
      corrRows.push([
        'Pearson r (Log10)',
        `${p.coefficient >= 0 ? '+' : ''}${p.coefficient.toFixed(4)}`,
        p.tStatistic.toFixed(3),
        String(p.df),
        formatPValue(p.pValue),
        `${p.strength}${outcomeCorrelation.logRegression ? ` (R2=${outcomeCorrelation.logRegression.rSquared.toFixed(3)})` : ''}`,
      ]);
    }
    if (outcomeCorrelation.spearman) {
      const s = outcomeCorrelation.spearman;
      corrRows.push([
        'Spearman rho (Rank)',
        `${s.coefficient >= 0 ? '+' : ''}${s.coefficient.toFixed(4)}`,
        s.tStatistic.toFixed(3),
        String(s.df),
        formatPValue(s.pValue),
        s.strength,
      ]);
    }

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [['Correlation Metric', 'Coeff.', 't-Stat', 'df', 'p-value', 'Strength / Fit']],
      body: corrRows,
      theme: 'striped',
      styles: { fontSize: 7.8, cellPadding: 2.2, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [5, 150, 105],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
    });

    y = getLastTableY(doc, y + 30) + 5;

    if (outcomeCorrelation.buckets.length > 0) {
      const bucketRows = outcomeCorrelation.buckets.map((b) => [
        sanitizePdfText(b.label),
        b.count.toLocaleString(),
        formatOutcomeCompact(b.meanOutcome),
        formatOutcomeCompact(b.medianOutcome),
        `${formatOutcomeCompact(b.q1Outcome)} - ${formatOutcomeCompact(b.q3Outcome)}`,
      ]);

      autoTable(doc, {
        startY: y,
        margin: { left: 14, right: 14 },
        head: [['Length Band', 'Titles (n)', `Mean ${outcomeCorrelation.outcomeLabel}`, `Median ${outcomeCorrelation.outcomeLabel}`, 'IQR (Q1 - Q3)']],
        body: bucketRows,
        theme: 'striped',
        styles: { fontSize: 7.8, cellPadding: 2, textColor: [30, 41, 59] },
        headStyles: {
          fillColor: [51, 65, 85],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
      });

      y = getLastTableY(doc, y + 25) + 4;
    }

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    const wrappedInterp = doc.splitTextToSize(
      sanitizePdfText(outcomeCorrelation.interpretation),
      182,
    );
    y = ensureRoom(doc, y, wrappedInterp.length * 3.8 + 4);
    doc.text(wrappedInterp, 14, y);
    y += wrappedInterp.length * 3.8 + 6;
  }

  // Structural Pattern Outcome Impact Table (With vs. Without)
  if (
    sections.patternOutcomeImpact &&
    outcomeCorrelation?.hasOutcomes &&
    keywordIntel &&
    keywordIntel.patterns.some((p) => p.withOutcomeCount > 0)
  ) {
    y = drawSectionHeading(
      doc,
      `${sectionNum}. Structural Pattern Outcome Impact (${outcomeCorrelation.outcomeLabel})`,
      y,
    );
    sectionNum++;

    const impactRows = keywordIntel.patterns.map((p) => [
      sanitizePdfText(p.label),
      p.withOutcomeCount.toLocaleString(),
      p.withMedianOutcome !== null ? formatOutcomeCompact(p.withMedianOutcome) : '-',
      p.withoutMedianOutcome !== null ? formatOutcomeCompact(p.withoutMedianOutcome) : '-',
      p.medianDiffPct !== null
        ? `${p.medianDiffPct >= 0 ? '+' : ''}${p.medianDiffPct.toFixed(1)}%`
        : '-',
      p.withMeanOutcome !== null ? formatOutcomeCompact(p.withMeanOutcome) : '-',
      p.withoutMeanOutcome !== null ? formatOutcomeCompact(p.withoutMeanOutcome) : '-',
      p.outcomePValue !== null
        ? formatPValue(p.outcomePValue)
        : p.withOutcomeCount < 3
          ? 'n < 3'
          : '-',
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [
        [
          'Pattern',
          'With (n)',
          'With Med',
          'W/o Med',
          'Med Diff',
          'With Mean',
          'W/o Mean',
          'MWU p',
        ],
      ],
      body: impactRows,
      theme: 'striped',
      styles: { fontSize: 7.4, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [5, 150, 105],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
    });

    y = getLastTableY(doc, y + 32) + 8;
  }

  // Bootstrap 95% Confidence Intervals & Multiple OLS Regression
  if (sections.bootstrapAndRegression && (input.bootstrapCis || input.regression)) {
    y = drawSectionHeading(
      doc,
      `${sectionNum}. Bootstrap 95% CIs & Multiple OLS Regression`,
      y,
    );
    sectionNum++;

    if (input.bootstrapCis) {
      const bs = input.bootstrapCis;
      autoTable(doc, {
        startY: y,
        margin: { left: 14, right: 14 },
        head: [['Bootstrap Metric', 'Point Estimate', '95% CI Low', '95% CI High', 'Bootstrap SE', 'Resamples']],
        body: [
          [
            'Mean Title Length',
            `${bs.mean.estimate.toFixed(2)} chars`,
            bs.mean.ci95Low.toFixed(2),
            bs.mean.ci95High.toFixed(2),
            bs.mean.seBootstrap.toFixed(3),
            bs.iterations.toLocaleString(),
          ],
          [
            'Median Title Length',
            `${bs.median.estimate.toFixed(2)} chars`,
            bs.median.ci95Low.toFixed(2),
            bs.median.ci95High.toFixed(2),
            bs.median.seBootstrap.toFixed(3),
            bs.iterations.toLocaleString(),
          ],
        ],
        theme: 'striped',
        styles: { fontSize: 7.7, cellPadding: 2, textColor: [30, 41, 59] },
        headStyles: {
          fillColor: [79, 70, 229],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
      });
      y = getLastTableY(doc, y + 20) + 5;
    }

    if (input.regression) {
      const reg = input.regression;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(30, 41, 59);
      y = ensureRoom(doc, y, 26);
      doc.text(
        sanitizePdfText(
          `Multiple Regression predicting log10(${reg.outcomeLabel} + 1) | n=${reg.n.toLocaleString()} | R2=${reg.rSquared.toFixed(3)} | Adj R2=${reg.adjustedRSquared.toFixed(3)} | F=${reg.fStatistic.toFixed(2)} (p=${formatPValue(reg.fPValue)})`,
        ),
        14,
        y,
      );
      y += 3.5;

      autoTable(doc, {
        startY: y,
        margin: { left: 14, right: 14 },
        head: [['Predictor', 'Coef (log10)', 'Est. % Diff', 'Std. Err', 't-Stat', 'p-value']],
        body: reg.coefficients.map((c) => [
          sanitizePdfText(c.label),
          `${c.estimate >= 0 ? '+' : ''}${c.estimate.toFixed(4)}`,
          c.pctImpact !== null ? `${c.pctImpact >= 0 ? '+' : ''}${c.pctImpact.toFixed(1)}%` : '-',
          c.stdError.toFixed(4),
          c.tStatistic.toFixed(2),
          formatPValue(c.pValue),
        ]),
        theme: 'striped',
        styles: { fontSize: 7.5, cellPadding: 1.9, textColor: [30, 41, 59] },
        headStyles: {
          fillColor: [51, 65, 85],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
      });
      y = getLastTableY(doc, y + 28) + 4;
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.4);
      doc.setTextColor(71, 85, 105);
      const wrappedReg = doc.splitTextToSize(sanitizePdfText(reg.interpretation), 182);
      y = ensureRoom(doc, y, wrappedReg.length * 3.6 + 4);
      doc.text(wrappedReg, 14, y);
      y += wrappedReg.length * 3.6 + 6;
    }
  }

  // Regression Residuals Plot PNG
  if (sections.residualPlotChart && input.regression && input.regression.residuals.length >= 3) {
    const resPng = renderResidualPlotPngDataUrl(input.regression);
    if (resPng) {
      y = ensureRoom(doc, y, 78);
      y = drawSectionHeading(
        doc,
        `${sectionNum}. Multiple Regression Residual Diagnostics Plot`,
        y,
      );
      sectionNum++;
      doc.addImage(resPng, 'PNG', 14, y, 182, 63.1);
      y += 70;
    }
  }

  // Keyword Intelligence & Structural Patterns (if real text records exist)
  if (sections.keywords && keywordIntel && keywordIntel.unigrams.length > 0) {
    y = drawSectionHeading(
      doc,
      `${sectionNum}. Keyword & Structural Pattern Summary`,
      y,
    );
    sectionNum++;

    const hasKwOutcomes = keywordIntel.unigrams.some((u) => u.outcomeCount > 0);
    const topKwRows = keywordIntel.unigrams.slice(0, 12).map((u) => {
      const base = [
        sanitizePdfText(u.term),
        u.count.toLocaleString(),
        u.documentCount.toLocaleString(),
        `${u.documentPct.toFixed(1)}%`,
        `${u.avgTitleLength.toFixed(1)} ch`,
      ];
      if (hasKwOutcomes) {
        base.push(u.avgOutcome !== null ? formatOutcomeCompact(u.avgOutcome) : '-');
        base.push(u.medianOutcome !== null ? formatOutcomeCompact(u.medianOutcome) : '-');
      }
      return base;
    });

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [
        hasKwOutcomes
          ? ['Keyword', 'Hits', 'Titles', 'Share', 'Mean Len', 'Avg Out.', 'Med Out.']
          : ['Keyword', 'Occurrences', 'Titles With Term', 'Title Share', 'Mean Length'],
      ],
      body: topKwRows,
      theme: 'striped',
      styles: { fontSize: 7.8, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [79, 70, 229],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
    });

    y = getLastTableY(doc, y + 35) + 6;

    if (keywordIntel.patterns.length > 0) {
      const patternRows = keywordIntel.patterns.map((p) => [
        sanitizePdfText(p.label),
        p.count.toLocaleString(),
        `${p.pct.toFixed(1)}%`,
        p.count > 0 ? `${p.meanLength.toFixed(1)} chars` : '-',
        sanitizePdfText(p.description),
      ]);

      autoTable(doc, {
        startY: y,
        margin: { left: 14, right: 14 },
        head: [['Title Pattern', 'Matches', 'Share', 'Mean Length', 'Definition']],
        body: patternRows,
        theme: 'striped',
        styles: { fontSize: 7.6, cellPadding: 2, textColor: [30, 41, 59] },
        headStyles: {
          fillColor: [51, 65, 85],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
      });

      y = getLastTableY(doc, y + 30) + 8;
    }
  }

  // Scored Title Variations (if any exist)
  if (sections.variations && scoredVariations.length > 0) {
    y = drawSectionHeading(
      doc,
      `${sectionNum}. Title Studio Scored Variations (${scoredVariations.length})`,
      y,
    );
    sectionNum++;

    const varRows = scoredVariations.map(({ analysis, readability, score }) => [
      sanitizePdfText(analysis.title),
      String(analysis.charCount),
      String(analysis.wordCount),
      `${readability.score}/100`,
      `${score.overallScore}/100`,
      analysis.percentileRank !== null ? `${analysis.percentileRank.toFixed(1)}%` : '-',
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [['Title Variation', 'Chars', 'Words', 'Readability', 'Score', 'Percentile']],
      body: varRows,
      theme: 'striped',
      styles: { fontSize: 7.8, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [79, 70, 229],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 94 },
      },
    });

    y = getLastTableY(doc, y + 30) + 8;
  }

  // Multi-Dataset Comparison Summary (when 2+ datasets exist)
  if (sections.comparisonMatrix && comparisonEntries.length >= 2) {
    y = drawSectionHeading(
      doc,
      `${sectionNum}. Saved Datasets Comparison Matrix`,
      y,
    );
    sectionNum++;

    const compRows = comparisonEntries.map(({ dataset: ds, stats: st }) => [
      sanitizePdfText(ds.name),
      sanitizePdfText(ds.provenance),
      st.count.toLocaleString(),
      st.mean.toFixed(2),
      st.median.toFixed(1),
      st.std.toFixed(2),
      st.iqr.toFixed(1),
      `${st.min} - ${st.max}`,
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [['Dataset', 'Provenance', 'N', 'Mean', 'Median', 'Std Dev', 'IQR', 'Min - Max']],
      body: compRows,
      theme: 'striped',
      styles: { fontSize: 7.6, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [51, 65, 85],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
    });

    y = getLastTableY(doc, y + 30) + 8;
  }

  // Multi-Dataset Side-by-Side Box Plot PNG
  if (sections.multiBoxPlotChart && comparisonEntries.length >= 2) {
    const boxPng = renderMultiBoxPlotPngDataUrl(comparisonEntries);
    if (boxPng) {
      const boxHeightMm = Math.max(44, (182 * Math.max(300, 120 + comparisonEntries.length * 76)) / 1240);
      y = ensureRoom(doc, y, boxHeightMm + 16);
      y = drawSectionHeading(
        doc,
        `${sectionNum}. Multi-Dataset Box Plot Comparison`,
        y,
      );
      sectionNum++;
      doc.addImage(boxPng, 'PNG', 14, y, 182, boxHeightMm);
      y += boxHeightMm + 7;
    }
  }

  // Two-Sample Hypothesis Testing & Effect Sizes (Welch's t-test & Mann-Whitney U)
  if (sections.hypothesisTests && comparisonEntries.length >= 2) {
    const others = comparisonEntries.filter((e) => e.dataset.id !== dataset.id);
    const pairs =
      others.length > 0
        ? others.map((o) => ({ ref: dataset, target: o.dataset }))
        : [{ ref: comparisonEntries[0].dataset, target: comparisonEntries[1].dataset }];

    const testRows = pairs
      .map(({ ref, target }) => {
        const res = compareTwoSamples(ref.name, ref.lengths, target.name, target.lengths);
        if (!res.welch || !res.mannWhitney) return null;
        return [
          sanitizePdfText(`${target.name} vs ${ref.name}`),
          `${res.welch.tStatistic.toFixed(2)} (df=${res.welch.df.toFixed(1)})`,
          formatPValue(res.welch.pValue),
          `[${res.welch.ci95Low.toFixed(1)}, ${res.welch.ci95High.toFixed(1)}]`,
          `${res.mannWhitney.uStatistic.toLocaleString()} (z=${res.mannWhitney.zScore.toFixed(2)}, p=${formatPValue(res.mannWhitney.pValue)})`,
          `${res.welch.cohensD.toFixed(2)} / ${res.welch.hedgesG.toFixed(2)}`,
          `${res.mannWhitney.rankBiserialR >= 0 ? '+' : ''}${res.mannWhitney.rankBiserialR.toFixed(2)}`,
          res.welch.magnitude,
        ];
      })
      .filter((r): r is string[] => r !== null);

    if (testRows.length > 0) {
      y = drawSectionHeading(
        doc,
        `${sectionNum}. Hypothesis Testing & Effect Sizes (Welch t & Mann-Whitney U)`,
        y,
      );
      sectionNum++;

      autoTable(doc, {
        startY: y,
        margin: { left: 14, right: 14 },
        head: [
          [
            'Comparison Pair',
            'Welch t (df)',
            'Welch p',
            '95% CI Diff',
            'Mann-Whitney U',
            'd / g',
            'Rank r',
            'Effect',
          ],
        ],
        body: testRows,
        theme: 'striped',
        styles: { fontSize: 6.9, cellPadding: 1.9, textColor: [30, 41, 59] },
        headStyles: {
          fillColor: [79, 70, 229],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 38 },
        },
      });

      y = getLastTableY(doc, y + 25) + 4;
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.4);
      doc.setTextColor(71, 85, 105);
      const note = doc.splitTextToSize(
        'Note: With large sample sizes, tiny differences can produce p < 0.05 even when practical effect size (Cohen d / Hedges g / rank-biserial r) is negligible.',
        182,
      );
      y = ensureRoom(doc, y, note.length * 3.6 + 4);
      doc.text(note, 14, y);
      y += note.length * 3.6 + 6;
    }
  }

  // Multi-Group Omnibus Tests (3+ Datasets): One-Way ANOVA & Kruskal-Wallis H
  if (sections.omnibusTests && input.omnibus) {
    const om = input.omnibus;
    const rows: Array<[string, string, string, string, string]> = [];
    if (om.anova) {
      rows.push([
        'One-Way ANOVA (Parametric)',
        `F = ${om.anova.fStatistic.toFixed(3)}`,
        `df = (${om.anova.dfBetween}, ${om.anova.dfWithin})`,
        formatPValue(om.anova.pValue),
        `eta2 = ${om.anova.etaSquared.toFixed(3)}, omega2 = ${om.anova.omegaSquared.toFixed(3)}`,
      ]);
    }
    if (om.kruskalWallis) {
      rows.push([
        `Kruskal-Wallis H${om.kruskalWallis.tieCorrected ? ' (tie-corrected)' : ''}`,
        `H = ${om.kruskalWallis.hStatistic.toFixed(3)}`,
        `df = ${om.kruskalWallis.df}`,
        formatPValue(om.kruskalWallis.pValue),
        `epsilon2 = ${om.kruskalWallis.epsilonSquared.toFixed(3)}`,
      ]);
    }
    if (rows.length > 0) {
      y = drawSectionHeading(
        doc,
        `${sectionNum}. Multi-Group Omnibus Tests (ANOVA & Kruskal-Wallis H)`,
        y,
      );
      sectionNum++;
      autoTable(doc, {
        startY: y,
        margin: { left: 14, right: 14 },
        head: [['Omnibus Test', 'Statistic', 'Degrees of Freedom', 'p-value', 'Effect Size']],
        body: rows,
        theme: 'striped',
        styles: { fontSize: 7.6, cellPadding: 2.1, textColor: [30, 41, 59] },
        headStyles: {
          fillColor: [5, 150, 105],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
      });
      y = getLastTableY(doc, y + 20) + 4;
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.4);
      doc.setTextColor(71, 85, 105);
      const wrappedOm = doc.splitTextToSize(sanitizePdfText(om.interpretation), 182);
      y = ensureRoom(doc, y, wrappedOm.length * 3.6 + 4);
      doc.text(wrappedOm, 14, y);
      y += wrappedOm.length * 3.6 + 6;
    }
  }

  // Post-Hoc Pairwise Tests (Games-Howell & Holm-Bonferroni)
  if (sections.postHocTests && input.postHoc && input.postHoc.pairs.length > 0) {
    const ph = input.postHoc;
    y = drawSectionHeading(
      doc,
      `${sectionNum}. Post-Hoc Pairwise Tests (Games-Howell & Holm-Bonferroni)`,
      y,
    );
    sectionNum++;

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [
        [
          'Pair (B vs A)',
          'Diff Mean',
          'GH q',
          'GH 95% CI',
          'GH p',
          'Welch p',
          'Holm p',
          'Sig.',
        ],
      ],
      body: ph.pairs.map((p) => [
        sanitizePdfText(`${p.groupB} vs ${p.groupA}`),
        `${p.meanDiff >= 0 ? '+' : ''}${p.meanDiff.toFixed(2)}`,
        p.qStatistic.toFixed(2),
        `[${p.gamesHowellCiLow.toFixed(1)}, ${p.gamesHowellCiHigh.toFixed(1)}]`,
        formatPValue(p.gamesHowellP),
        formatPValue(p.welchRawP),
        formatPValue(p.holmAdjustedP),
        p.gamesHowellSig05 && p.holmSig05
          ? 'Both'
          : p.gamesHowellSig05
            ? 'GH'
            : p.holmSig05
              ? 'Holm'
              : 'No',
      ]),
      theme: 'striped',
      styles: { fontSize: 6.9, cellPadding: 1.9, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [79, 70, 229],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 44 },
      },
    });
    y = getLastTableY(doc, y + 25) + 4;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.3);
    doc.setTextColor(71, 85, 105);
    const wrappedPh = doc.splitTextToSize(sanitizePdfText(ph.interpretation), 182);
    y = ensureRoom(doc, y, wrappedPh.length * 3.6 + 4);
    doc.text(wrappedPh, 14, y);
    y += wrappedPh.length * 3.6 + 6;
  }

  // Round 9: Pareto Concentration Chart PNG
  if (sections.paretoChart && input.pareto) {
    const paretoPng = renderParetoPngDataUrl(input.pareto);
    if (paretoPng) {
      y = ensureRoom(doc, y, 78);
      y = drawSectionHeading(doc, `${sectionNum}. Outcome Concentration (Pareto & Gini)`, y);
      sectionNum++;
      doc.addImage(paretoPng, 'PNG', 14, y, 182, 63.7);
      y += 69;
    }
  }

  // Round 9: Feature Correlation Matrix PNG
  if (sections.correlationMatrixChart && input.correlationMatrix) {
    const matrixPng = renderCorrelationMatrixPngDataUrl(input.correlationMatrix);
    if (matrixPng) {
      y = ensureRoom(doc, y, 108);
      y = drawSectionHeading(doc, `${sectionNum}. Feature Correlation Matrix`, y);
      sectionNum++;
      doc.addImage(matrixPng, 'PNG', 14, y, 182, 92.6);
      y += 98;
    }
  }

  // Round 9: Top 25% vs Bottom 25% Cohort Comparison PNG
  if (sections.cohortComparisonChart && input.cohortComparison) {
    const cohortPng = renderCohortDeltasPngDataUrl(input.cohortComparison);
    if (cohortPng) {
      y = ensureRoom(doc, y, 76);
      y = drawSectionHeading(doc, `${sectionNum}. Top 25% vs Bottom 25% Cohort Pattern Shift`, y);
      sectionNum++;
      doc.addImage(cohortPng, 'PNG', 14, y, 182, 60.7);
      y += 66;
    }
  }

  // Round 9: Dataset Notes & Tags
  if (
    sections.datasetNotesAndTags &&
    ((dataset.notes && dataset.notes.trim().length > 0) || (dataset.tags && dataset.tags.length > 0))
  ) {
    y = drawSectionHeading(doc, `${sectionNum}. Dataset Notes & Tags`, y);
    sectionNum++;
    if (dataset.tags && dataset.tags.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(79, 70, 229);
      doc.text(sanitizePdfText(`Tags: ${dataset.tags.join('  |  ')}`), 14, y + 1);
      y += 6;
    }
    if (dataset.notes && dataset.notes.trim().length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      const wrappedNotes = doc.splitTextToSize(sanitizePdfText(dataset.notes.trim()), 182);
      y = ensureRoom(doc, y, wrappedNotes.length * 4 + 4);
      doc.text(wrappedNotes, 14, y);
      y += wrappedNotes.length * 4 + 5;
    }
  }

  // Round 9: Live A/B Experiment Log Table
  if (sections.abExperimentLog && input.abExperiments && input.abExperiments.length > 0) {
    y = drawSectionHeading(doc, `${sectionNum}. Live A/B Title Experiment Log`, y);
    sectionNum++;
    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [['Experiment', 'Variant A', 'Variant B', 'Status', 'Winner', 'CTR A / B']],
      body: input.abExperiments.slice(0, 25).map((exp) => [
        sanitizePdfText(`${exp.label} (${exp.startDate})`),
        sanitizePdfText(exp.variantA),
        sanitizePdfText(exp.variantB),
        exp.status,
        exp.winner ?? '-',
        `${exp.ctrA !== undefined ? `${exp.ctrA.toFixed(1)}%` : '-'} / ${exp.ctrB !== undefined ? `${exp.ctrB.toFixed(1)}%` : '-'}`,
      ]),
      theme: 'striped',
      styles: { fontSize: 6.9, cellPadding: 1.9, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [79, 70, 229],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 32 },
        1: { cellWidth: 48 },
        2: { cellWidth: 48 },
        3: { cellWidth: 18 },
        4: { cellWidth: 14 },
        5: { cellWidth: 22 },
      },
    });
    y = getLastTableY(doc, y + 25) + 6;
  }

  // Round 10: Auto-Clustered Content Pillars Table
  if (sections.contentPillars && input.contentPillars && input.contentPillars.pillars.length > 0) {
    const cp = input.contentPillars;
    y = drawSectionHeading(
      doc,
      `${sectionNum}. Content Pillars (${cp.clusteredCount}/${cp.totalTitles} Clustered)`,
      y,
    );
    sectionNum++;
    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [
        cp.hasOutcomes
          ? ['Pillar Cluster', 'Titles', 'Share', 'Mean Len', `Median ${cp.outcomeLabel}`, 'Top Terms']
          : ['Pillar Cluster', 'Titles', 'Share', 'Mean Len', 'Top Terms'],
      ],
      body: cp.pillars.slice(0, 12).map((p) => {
        const base = [
          sanitizePdfText(p.label),
          p.count.toLocaleString(),
          `${p.sharePct.toFixed(1)}%`,
          `${p.meanLength.toFixed(1)} ch`,
        ];
        if (cp.hasOutcomes) {
          base.push(p.medianOutcome !== null ? formatOutcomeCompact(p.medianOutcome) : '-');
        }
        base.push(sanitizePdfText(p.topKeywords.slice(0, 4).join(', ')));
        return base;
      }),
      theme: 'striped',
      styles: { fontSize: 7.4, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [79, 70, 229],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
    });
    y = getLastTableY(doc, y + 25) + 6;
  }

  // Round 10: Hook Archetype Performance Breakdown
  if (sections.hookArchetypes && input.hookArchetypes && input.hookArchetypes.archetypes.length > 0) {
    const ha = input.hookArchetypes;
    y = drawSectionHeading(doc, `${sectionNum}. Hook Archetype Breakdown`, y);
    sectionNum++;
    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [
        ha.hasOutcomes
          ? ['Hook Archetype', 'Matches', 'Share', 'Mean Len', `Median ${ha.outcomeLabel}`, 'Lift vs Rest']
          : ['Hook Archetype', 'Matches', 'Share', 'Mean Len', 'Sample Title'],
      ],
      body: ha.archetypes.map((a) => {
        const base = [
          sanitizePdfText(a.label),
          a.count.toLocaleString(),
          `${a.sharePct.toFixed(1)}%`,
          a.count > 0 ? `${a.meanLength.toFixed(1)} ch` : '-',
        ];
        if (ha.hasOutcomes) {
          base.push(a.medianOutcome !== null ? formatOutcomeCompact(a.medianOutcome) : '-');
          base.push(
            a.liftVsRestPct !== null
              ? `${a.liftVsRestPct >= 0 ? '+' : ''}${a.liftVsRestPct.toFixed(1)}%`
              : '-',
          );
        } else {
          base.push(sanitizePdfText(a.sampleTitle ?? '-'));
        }
        return base;
      }),
      theme: 'striped',
      styles: { fontSize: 7.4, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [5, 150, 105],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
    });
    y = getLastTableY(doc, y + 25) + 6;
  }

  // Round 10: 30-Day Historical Snapshot Trend Projection PNG
  if (sections.snapshotProjectionChart && input.snapshotProjection?.hasEnoughForProjection) {
    const projPng = renderSnapshotProjectionPngDataUrl(input.snapshotProjection);
    if (projPng) {
      y = ensureRoom(doc, y, 82);
      y = drawSectionHeading(doc, `${sectionNum}. 30-Day Snapshot Trend Projection`, y);
      sectionNum++;
      doc.addImage(projPng, 'PNG', 14, y, 182, 62.2);
      y += 66;
    } else {
      y = drawSectionHeading(doc, `${sectionNum}. 30-Day Snapshot Trend Projection`, y);
      sectionNum++;
    }
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    const wrappedProj = doc.splitTextToSize(
      sanitizePdfText(input.snapshotProjection.summaryText),
      182,
    );
    y = ensureRoom(doc, y, wrappedProj.length * 3.8 + 4);
    doc.text(wrappedProj, 14, y);
    y += wrappedProj.length * 3.8 + 6;
  }

  // Methodology & Caveat Box
  y = ensureRoom(doc, y, 26);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, y, pageWidth - 28, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text('Methodology & Analytical Caveat', 17, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  const noteLines = doc.splitTextToSize(
    'Lengths are counted in Unicode code points (Python len(title)). Variance and standard deviation apply Bessel correction (ddof = 1). Percentiles use linear interpolation matching pandas.Series.describe(). Note: Title character length summarizes structural patterns in the observed dataset and does not predict or guarantee clicks, CTR, views, or ranking.',
    pageWidth - 34,
  );
  doc.text(noteLines, 17, y + 10.5);

  // Add consistent page footers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      sanitizePdfText(`TitleAnalysis Studio  |  ${dataset.name}`),
      14,
      pageHeight - 8,
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - 14, pageHeight - 8, {
      align: 'right',
    });
  }

  return doc;
}

export function exportStatisticalPdfReport(input: PdfReportInput): string {
  const doc = buildStatisticalPdfDocument(input);
  const filename = `titleanalysis_report_${slugify(input.dataset.name)}.pdf`;
  doc.save(filename);
  return filename;
}
