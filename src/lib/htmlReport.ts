import {
  AbExperimentEntry,
  DatasetEntry,
  FullStats,
  HistogramBin,
  KeywordIntelligenceResult,
  ReadabilityAnalysis,
  SingleTitleAnalysis,
  TitleScoreBreakdown,
} from '../types/analysis';
import { ContentPillarsResult, HookArchetypesResult } from './contentIntelligence';
import { OutcomeCorrelationResult, formatOutcomeCompact } from './outcomeCorrelation';
import { SnapshotProjectionResult } from './snapshotProjection';
import { triggerFileDownload } from './exportUtils';

export interface HtmlReportInput {
  dataset: DatasetEntry;
  stats: FullStats;
  bins: HistogramBin[];
  keywordIntel: KeywordIntelligenceResult | null;
  outcomeCorrelation?: OutcomeCorrelationResult | null;
  contentPillars?: ContentPillarsResult | null;
  hookArchetypes?: HookArchetypesResult | null;
  snapshotProjection?: SnapshotProjectionResult | null;
  abExperiments?: AbExperimentEntry[];
  scoredVariations: Array<{
    analysis: SingleTitleAnalysis;
    readability: ReadabilityAnalysis;
    score: TitleScoreBreakdown;
  }>;
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

function buildHistogramSvg(bins: HistogramBin[]): string {
  if (bins.length === 0) return '';
  const width = 760;
  const height = 220;
  const padL = 42;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxC = Math.max(1, ...bins.map((b) => b.count));
  const bw = plotW / bins.length;

  const bars = bins
    .map((b, i) => {
      const h = (b.count / maxC) * plotH;
      const x = padL + i * bw + 2;
      const y = padT + plotH - h;
      const w = Math.max(2, bw - 4);
      const label = `${Math.round(b.x0)}-${Math.round(b.x1)}`;
      return `<g>
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="#4f46e5" fill-opacity="0.82">
          <title>${escapeHtml(`${label} chars: ${b.count} titles (${b.percentage.toFixed(1)}%)`)}</title>
        </rect>
        ${i % Math.max(1, Math.ceil(bins.length / 8)) === 0 ? `<text x="${(x + w / 2).toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="10" fill="#64748b">${escapeHtml(label)}</text>` : ''}
      </g>`;
    })
    .join('');

  return `<svg viewBox="0 0 ${width} ${height}" class="chart-svg" role="img" aria-label="Title length distribution histogram">
    <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="#94a3b8" stroke-width="1" />
    ${bars}
  </svg>`;
}

function buildProjectionSvg(proj: SnapshotProjectionResult): string {
  if (!proj.hasEnoughForProjection || !proj.lengthSeries) return '';
  const s = proj.lengthSeries;
  const width = 760;
  const height = 220;
  const padL = 52;
  const padR = 26;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxDay = Math.max(1, s.projection[s.projection.length - 1]?.dayFromStart ?? 30);
  const minY = s.minY;
  const spanY = Math.max(1, s.maxY - minY);
  const toX = (d: number) => padL + (d / maxDay) * plotW;
  const toY = (v: number) => padT + plotH - ((v - minY) / spanY) * plotH;

  const histPoints = s.historical
    .map((p) => `${toX(p.dayFromStart).toFixed(1)},${toY(p.value).toFixed(1)}`)
    .join(' ');
  const projPoints = s.projection
    .map((p) => `${toX(p.dayFromStart).toFixed(1)},${toY(p.predicted).toFixed(1)}`)
    .join(' ');
  const dots = s.historical
    .map(
      (p) =>
        `<circle cx="${toX(p.dayFromStart).toFixed(1)}" cy="${toY(p.value).toFixed(1)}" r="4" fill="#4f46e5"><title>${escapeHtml(`${p.dateLabel}: ${p.value.toFixed(1)} ch`)}</title></circle>`,
    )
    .join('');

  return `<svg viewBox="0 0 ${width} ${height}" class="chart-svg" role="img" aria-label="30-day snapshot projection">
    <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="#94a3b8" stroke-width="1" />
    <polyline fill="none" stroke="#4f46e5" stroke-width="2.5" points="${histPoints}" />
    <polyline fill="none" stroke="#8b5cf6" stroke-width="2.2" stroke-dasharray="6 4" points="${projPoints}" />
    ${dots}
    <text x="${padL}" y="${height - 12}" font-size="10" fill="#64748b">${escapeHtml(s.historical[0]?.dateLabel ?? '')}</text>
    <text x="${width - padR}" y="${height - 12}" text-anchor="end" font-size="10" fill="#64748b">+30d (${s.projectedDay30Value.toFixed(1)} ch)</text>
  </svg>`;
}

export function buildInteractiveHtmlReport(input: HtmlReportInput): string {
  const {
    dataset,
    stats,
    bins,
    keywordIntel,
    outcomeCorrelation,
    contentPillars,
    hookArchetypes,
    snapshotProjection,
    abExperiments = [],
    scoredVariations,
  } = input;

  const title = `TitleAnalysis Studio Report — ${dataset.name}`;
  const generatedAt = new Date().toLocaleString();

  const percentileRows = stats.percentiles
    .map(
      (p) =>
        `<tr><td>${escapeHtml(p.label)}</td><td class="num">${(p.percentile * 100).toFixed(0)}%</td><td class="num">${p.value.toFixed(2)} ch</td></tr>`,
    )
    .join('');

  const keywordRows = (keywordIntel?.unigrams ?? [])
    .slice(0, 20)
    .map(
      (u) =>
        `<tr data-search="${escapeHtml(u.term.toLowerCase())}">
          <td><code>${escapeHtml(u.term)}</code></td>
          <td class="num">${u.count.toLocaleString()}</td>
          <td class="num">${u.documentPct.toFixed(1)}%</td>
          <td class="num">${u.avgTitleLength.toFixed(1)} ch</td>
          <td class="num">${u.medianOutcome !== null ? escapeHtml(formatOutcomeCompact(u.medianOutcome)) : '—'}</td>
        </tr>`,
    )
    .join('');

  const pillarRows = (contentPillars?.pillars ?? [])
    .slice(0, 12)
    .map(
      (p) =>
        `<tr data-search="${escapeHtml(`${p.label} ${p.topKeywords.join(' ')}`.toLowerCase())}">
          <td><strong>${escapeHtml(p.label)}</strong></td>
          <td class="num">${p.count}</td>
          <td class="num">${p.sharePct.toFixed(1)}%</td>
          <td class="num">${p.meanLength.toFixed(1)} ch</td>
          <td class="num">${p.medianOutcome !== null ? escapeHtml(formatOutcomeCompact(p.medianOutcome)) : '—'}</td>
          <td>${escapeHtml(p.topKeywords.slice(0, 4).join(', '))}</td>
        </tr>`,
    )
    .join('');

  const hookRows = (hookArchetypes?.archetypes ?? [])
    .map(
      (a) =>
        `<tr data-search="${escapeHtml(a.label.toLowerCase())}">
          <td><strong>${escapeHtml(a.label)}</strong></td>
          <td class="num">${a.count}</td>
          <td class="num">${a.sharePct.toFixed(1)}%</td>
          <td class="num">${a.count > 0 ? `${a.meanLength.toFixed(1)} ch` : '—'}</td>
          <td class="num">${a.medianOutcome !== null ? escapeHtml(formatOutcomeCompact(a.medianOutcome)) : '—'}</td>
          <td class="num">${a.liftVsRestPct !== null ? `${a.liftVsRestPct >= 0 ? '+' : ''}${a.liftVsRestPct.toFixed(1)}%` : '—'}</td>
        </tr>`,
    )
    .join('');

  const variationRows = scoredVariations
    .map(
      (v) =>
        `<tr data-search="${escapeHtml(v.analysis.title.toLowerCase())}">
          <td>${escapeHtml(v.analysis.title)}</td>
          <td class="num">${v.analysis.charCount}</td>
          <td class="num">${v.readability.score}/100</td>
          <td class="num"><strong>${v.score.overallScore}/100</strong></td>
          <td class="num">${v.analysis.percentileRank !== null ? `${v.analysis.percentileRank.toFixed(1)}%` : '—'}</td>
        </tr>`,
    )
    .join('');

  const abRows = abExperiments
    .map(
      (exp) =>
        `<tr data-search="${escapeHtml(`${exp.label} ${exp.variantA} ${exp.variantB}`.toLowerCase())}">
          <td><strong>${escapeHtml(exp.label)}</strong><div class="muted">${escapeHtml(exp.startDate)}</div></td>
          <td>${escapeHtml(exp.variantA)}</td>
          <td>${escapeHtml(exp.variantB)}</td>
          <td>${escapeHtml(exp.status)}</td>
          <td>${escapeHtml(exp.winner ?? '—')}</td>
        </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
<style>
  :root {
    --bg: #f7f8fb; --card: #ffffff; --border: #e2e8f0;
    --text: #0f172a; --muted: #64748b; --accent: #4f46e5;
  }
  body.dark {
    --bg: #060913; --card: #0d1324; --border: #1e293b;
    --text: #f1f5f9; --muted: #94a3b8; --accent: #818cf8;
  }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; }
  .wrap { max-width: 1120px; margin: 0 auto; padding: 24px 16px 48px; }
  .header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px; border-bottom: 1px solid var(--border); padding-bottom: 16px; margin-bottom: 20px; }
  .eyebrow { font-size: 12px; font-weight: 600; color: var(--accent); margin: 0; }
  h1 { font-size: 24px; margin: 4px 0; }
  h2 { font-size: 16px; margin: 0 0 12px; }
  .muted { font-size: 12px; color: var(--muted); }
  .toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 20px; }
  .btn { padding: 7px 12px; border-radius: 8px; border: 1px solid var(--border); background: var(--card); color: var(--text); font-size: 12px; font-weight: 500; cursor: pointer; }
  .btn.active { background: var(--accent); color: #fff; border-color: var(--accent); }
  .search { padding: 7px 12px; border-radius: 8px; border: 1px solid var(--border); background: var(--card); color: var(--text); font-size: 12px; min-width: 220px; margin-left: auto; }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 20px; }
  .card { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 18px; margin-bottom: 18px; }
  .kpi-val { font-size: 22px; font-weight: 700; font-family: ui-monospace, monospace; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { padding: 8px 10px; text-align: left; border-bottom: 1px solid var(--border); }
  th { color: var(--muted); font-weight: 600; }
  .num { text-align: right; font-family: ui-monospace, monospace; font-variant-numeric: tabular-nums; }
  .chart-svg { width: 100%; height: auto; display: block; }
  .hidden { display: none !important; }
  @media print { .no-print { display: none !important; } body { background: #fff; color: #000; } }
</style>
</head>
<body>
<div class="wrap">
  <header class="header">
    <div>
      <p class="eyebrow">TitleAnalysis Studio · Interactive Intelligence Report</p>
      <h1>${escapeHtml(dataset.name)}</h1>
      <div class="muted">Provenance: ${escapeHtml(dataset.provenance)} · N = ${stats.count.toLocaleString()} · Generated ${escapeHtml(generatedAt)}</div>
    </div>
    <div class="no-print" style="display:flex;gap:8px;">
      <button class="btn" onclick="document.body.classList.toggle('dark')">Toggle Theme</button>
      <button class="btn" onclick="window.print()">Print / Save PDF</button>
    </div>
  </header>

  <div class="toolbar no-print">
    <button class="btn active" data-tab="all">All Sections</button>
    <button class="btn" data-tab="stats">Distribution &amp; Stats</button>
    <button class="btn" data-tab="strategy">Keywords &amp; Pillars</button>
    <button class="btn" data-tab="hooks">Hooks &amp; Variations</button>
    ${snapshotProjection?.hasEnoughForProjection ? '<button class="btn" data-tab="projection">30d Projection</button>' : ''}
    <input type="search" id="tableSearch" class="search" placeholder="Filter keywords, pillars, variations..." />
  </div>

  <section class="kpis">
    <div class="card" style="margin:0"><div class="muted">Total Titles</div><div class="kpi-val">${stats.count.toLocaleString()}</div></div>
    <div class="card" style="margin:0"><div class="muted">Mean / Median</div><div class="kpi-val">${stats.mean.toFixed(1)} / ${stats.median.toFixed(1)}</div></div>
    <div class="card" style="margin:0"><div class="muted">IQR (Q1–Q3)</div><div class="kpi-val">${stats.q1.toFixed(0)}–${stats.q3.toFixed(0)} ch</div></div>
    <div class="card" style="margin:0"><div class="muted">Tukey Outliers</div><div class="kpi-val">${stats.outliers.totalOutlierCount.toLocaleString()}</div></div>
  </section>

  ${(dataset.notes?.trim() || (dataset.tags && dataset.tags.length > 0)) ? `
  <section class="card" data-section="stats">
    <h2>Dataset Notes &amp; Tags</h2>
    ${dataset.tags && dataset.tags.length > 0 ? `<div class="muted" style="margin-bottom:6px">Tags: ${escapeHtml(dataset.tags.join(' · '))}</div>` : ''}
    ${dataset.notes?.trim() ? `<p style="margin:0;font-size:13px">${escapeHtml(dataset.notes.trim())}</p>` : ''}
  </section>` : ''}

  <section class="card" data-section="stats">
    <h2>Title Length Distribution (${bins.length} Bins)</h2>
    ${buildHistogramSvg(bins)}
  </section>

  <section class="card" data-section="stats">
    <h2>Percentile Breakdown</h2>
    <table>
      <thead><tr><th>Percentile</th><th class="num">Quantile</th><th class="num">Length</th></tr></thead>
      <tbody>${percentileRows}</tbody>
    </table>
    ${outcomeCorrelation?.hasOutcomes ? `<p class="muted" style="margin-top:10px">${escapeHtml(outcomeCorrelation.interpretation)}</p>` : ''}
  </section>

  ${snapshotProjection?.hasEnoughForProjection ? `
  <section class="card" data-section="projection">
    <h2>30-Day Snapshot Trend Projection</h2>
    <p class="muted">${escapeHtml(snapshotProjection.summaryText)}</p>
    ${buildProjectionSvg(snapshotProjection)}
  </section>` : ''}

  ${contentPillars && contentPillars.pillars.length > 0 ? `
  <section class="card" data-section="strategy">
    <h2>Content Pillars (${contentPillars.clusteredCount}/${contentPillars.totalTitles} Clustered)</h2>
    <table>
      <thead><tr><th>Pillar</th><th class="num">Titles</th><th class="num">Share</th><th class="num">Mean Len</th><th class="num">Med Outcome</th><th>Top Terms</th></tr></thead>
      <tbody>${pillarRows}</tbody>
    </table>
  </section>` : ''}

  ${keywordIntelCheck(keywordIntel) ? `
  <section class="card" data-section="strategy">
    <h2>Top Recurring Keywords</h2>
    <table>
      <thead><tr><th>Keyword</th><th class="num">Hits</th><th class="num">Share</th><th class="num">Mean Len</th><th class="num">Med Outcome</th></tr></thead>
      <tbody>${keywordRows}</tbody>
    </table>
  </section>` : ''}

  ${hookArchetypes && hookArchetypes.archetypes.length > 0 ? `
  <section class="card" data-section="hooks">
    <h2>Hook Archetype Breakdown</h2>
    <table>
      <thead><tr><th>Archetype</th><th class="num">Matches</th><th class="num">Share</th><th class="num">Mean Len</th><th class="num">Med Outcome</th><th class="num">Lift vs Rest</th></tr></thead>
      <tbody>${hookRows}</tbody>
    </table>
  </section>` : ''}

  ${scoredVariations.length > 0 ? `
  <section class="card" data-section="hooks">
    <h2>Title Studio Scored Variations</h2>
    <table>
      <thead><tr><th>Title Variation</th><th class="num">Chars</th><th class="num">Readability</th><th class="num">Score</th><th class="num">Percentile</th></tr></thead>
      <tbody>${variationRows}</tbody>
    </table>
  </section>` : ''}

  ${abExperiments.length > 0 ? `
  <section class="card" data-section="hooks">
    <h2>Live A/B Experiment Log</h2>
    <table>
      <thead><tr><th>Experiment</th><th>Variant A</th><th>Variant B</th><th>Status</th><th>Winner</th></tr></thead>
      <tbody>${abRows}</tbody>
    </table>
  </section>` : ''}

  <footer class="muted" style="text-align:center;margin-top:24px">
    TitleAnalysis Studio · All correlations and projections are observational summaries, not guaranteed CTR forecasts.
  </footer>
</div>
<script>
  (function() {
    var tabs = document.querySelectorAll('[data-tab]');
    var sections = document.querySelectorAll('[data-section]');
    tabs.forEach(function(btn) {
      btn.addEventListener('click', function() {
        tabs.forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active');
        var target = btn.getAttribute('data-tab');
        sections.forEach(function(sec) {
          if (target === 'all' || sec.getAttribute('data-section') === target) {
            sec.classList.remove('hidden');
          } else {
            sec.classList.add('hidden');
          }
        });
      });
    });
    var search = document.getElementById('tableSearch');
    if (search) {
      search.addEventListener('input', function() {
        var q = search.value.trim().toLowerCase();
        document.querySelectorAll('tr[data-search]').forEach(function(row) {
          var hay = row.getAttribute('data-search') || '';
          if (!q || hay.indexOf(q) !== -1) row.classList.remove('hidden');
          else row.classList.add('hidden');
        });
      });
    }
  })();
</script>
</body>
</html>`;
}

function keywordIntelCheck(k: KeywordIntelligenceResult | null): boolean {
  return Boolean(k && k.unigrams.length > 0);
}

export function exportInteractiveHtmlReport(input: HtmlReportInput): string {
  const html = buildInteractiveHtmlReport(input);
  const filename = `titleanalysis_interactive_report_${slugify(input.dataset.name)}.html`;
  triggerFileDownload(html, filename, 'text/html;charset=utf-8;');
  return filename;
}
