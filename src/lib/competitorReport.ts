import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { DatasetEntry, FullStats } from '../types/analysis';
import { CompetitorBenchmarkResult } from './competitorIntelligence';
import { TwoSampleComparisonResult, formatPValue } from './twoSampleTests';
import { triggerFileDownload } from './exportUtils';
import { escapeHtml } from './htmlReport';

export interface CompetitorAuditInput {
  comparedEntries: Array<{ dataset: DatasetEntry; stats: FullStats }>;
  twoSampleTests: TwoSampleComparisonResult[];
  benchmark: CompetitorBenchmarkResult;
  observations: string[];
}

function buildAuditSlug(entries: Array<{ dataset: DatasetEntry }>): string {
  const raw = entries
    .slice(0, 2)
    .map((e) => e.dataset.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))
    .join('_vs_')
    .replace(/^-+|-+$/g, '')
    .slice(0, 44);
  return raw || 'competitor-audit';
}

export function exportCompetitorAuditHtml(input: CompetitorAuditInput): string {
  const { comparedEntries, twoSampleTests, benchmark, observations } = input;
  const dateStamp = new Date().toISOString().slice(0, 10);
  const primaryName = comparedEntries[0]?.dataset.name ?? 'Primary Channel';

  const statsRows = comparedEntries
    .map(
      ({ dataset, stats }, idx) => `<tr>
        <td>${idx === 0 ? '<strong>Primary</strong> · ' : ''}${escapeHtml(dataset.name)}</td>
        <td class="num">${stats.count.toLocaleString()}</td>
        <td class="num">${stats.mean.toFixed(1)}</td>
        <td class="num">${stats.median.toFixed(1)}</td>
        <td class="num">${stats.q1.toFixed(0)}–${stats.q3.toFixed(0)}</td>
        <td class="num">${stats.std.toFixed(1)}</td>
      </tr>`,
    )
    .join('');

  const hookHeaders = benchmark.channelsWithTitles
    .map((c) => `<th class="num">${escapeHtml(c.name.slice(0, 22))}</th>`)
    .join('');
  const hookRows = benchmark.hookMixRows
    .map(
      (r) => `<tr>
        <td>${escapeHtml(r.label)}</td>
        ${benchmark.channelsWithTitles
          .map((c) => `<td class="num">${(r.sharesByDatasetId[c.id] ?? 0).toFixed(1)}%</td>`)
          .join('')}
        <td class="num">${r.deltaPp >= 0 ? '+' : ''}${r.deltaPp.toFixed(1)} pp</td>
      </tr>`,
    )
    .join('');

  const gapRows = benchmark.topicGapRows
    .slice(0, 20)
    .map(
      (r) => `<tr>
        <td><code>${escapeHtml(r.term)}</code></td>
        <td>${escapeHtml(r.status.replace('-', ' '))}</td>
        ${benchmark.channelsWithTitles
          .map((c) => `<td class="num">${(r.pctByDatasetId[c.id] ?? 0).toFixed(1)}%</td>`)
          .join('')}
        <td class="num">${r.gapPp >= 0 ? '+' : ''}${r.gapPp.toFixed(1)} pp</td>
      </tr>`,
    )
    .join('');

  const cadenceRows = benchmark.cadenceSummaries
    .map(
      (c) => `<tr>
        <td>${escapeHtml(c.datasetName)}</td>
        <td class="num">${c.datedCount}</td>
        <td class="num">${c.uploadsPerWeek !== null ? `${c.uploadsPerWeek}/wk` : '—'}</td>
        <td class="num">${c.medianGapDays !== null ? `${c.medianGapDays}d` : '—'}</td>
        <td>${escapeHtml(c.peakWeekday ?? '—')}${c.peakUtcWindow ? ` (${escapeHtml(c.peakUtcWindow)})` : ''}</td>
        <td class="num">${c.weekdayOverlapWithPrimaryPct !== null ? `${c.weekdayOverlapWithPrimaryPct}%` : 'Baseline'}</td>
      </tr>`,
    )
    .join('');

  const pillarCards = benchmark.pillarSummaries
    .map(
      (ch) => `<div class="card">
        <h3>${escapeHtml(ch.datasetName)}</h3>
        ${
          ch.pillars.length === 0
            ? '<p class="muted">Need at least 6 titles to cluster content pillars.</p>'
            : `<ul>${ch.pillars
                .map(
                  (p) =>
                    `<li><strong>${escapeHtml(p.label)}</strong>: ${p.sharePct.toFixed(1)}% (${p.count} titles, avg ${p.meanLength.toFixed(0)} ch)</li>`,
                )
                .join('')}</ul>`
        }
      </div>`,
    )
    .join('');

  const sigRows = twoSampleTests
    .map(
      (t) => `<li><strong>${escapeHtml(t.targetName)} vs ${escapeHtml(t.referenceName)}</strong>: ${escapeHtml(t.interpretation)} (Welch p=${t.welch ? formatPValue(t.welch.pValue) : '—'}, Mann-Whitney p=${t.mannWhitney ? formatPValue(t.mannWhitney.pValue) : '—'})</li>`,
    )
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Competitor Benchmark Audit — ${escapeHtml(primaryName)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 32px 20px; line-height: 1.5; }
  .wrap { max-width: 1040px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 32px; }
  h1 { margin: 0 0 6px; font-size: 24px; }
  h2 { margin: 28px 0 12px; font-size: 17px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
  h3 { margin: 0 0 8px; font-size: 14px; }
  .muted { color: #64748b; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 8px; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: left; }
  th { background: #f8fafc; color: #475569; font-weight: 600; }
  .num { text-align: right; font-variant-numeric: tabular-nums; font-family: ui-monospace, monospace; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; margin-top: 10px; }
  .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; background: #f8fafc; }
  code { background: #eef2ff; color: #3730a3; padding: 2px 6px; border-radius: 4px; font-size: 12px; }
  @media print { body { background: #fff; padding: 0; } .wrap { border: none; } }
</style>
</head>
<body>
<div class="wrap">
  <h1>Competitor Benchmark Audit</h1>
  <p class="muted">Primary baseline: <strong>${escapeHtml(primaryName)}</strong> · ${comparedEntries.length} datasets compared · Generated ${escapeHtml(dateStamp)}</p>

  <h2>1. Title Length &amp; Distribution Summary</h2>
  <table>
    <thead><tr><th>Channel / Dataset</th><th class="num">Count</th><th class="num">Mean</th><th class="num">Median</th><th class="num">IQR (P25–P75)</th><th class="num">SD</th></tr></thead>
    <tbody>${statsRows}</tbody>
  </table>

  ${sigRows ? `<h2>2. Two-Sample Hypothesis Tests</h2><ul>${sigRows}</ul>` : ''}

  ${
    benchmark.channelsWithTitles.length >= 2
      ? `<h2>3. Hook Archetype Mix Comparison</h2>
         <table><thead><tr><th>Hook Archetype</th>${hookHeaders}<th class="num">Primary Δ</th></tr></thead><tbody>${hookRows}</tbody></table>
         <h2>4. Content Pillars Across Channels</h2>
         <div class="grid">${pillarCards}</div>
         <h2>5. Topic &amp; Keyword Gap Matrix</h2>
         <table><thead><tr><th>Keyword</th><th>Status</th>${hookHeaders}<th class="num">Gap vs Primary</th></tr></thead><tbody>${gapRows}</tbody></table>
         <h2>6. Upload Cadence &amp; Schedule Overlap</h2>
         <table><thead><tr><th>Channel</th><th class="num">Dated Videos</th><th class="num">Uploads/Wk</th><th class="num">Median Gap</th><th>Peak Slot</th><th class="num">Day Overlap</th></tr></thead><tbody>${cadenceRows}</tbody></table>`
      : ''
  }

  ${observations.length > 0 ? `<h2>Key Observations</h2><ul>${observations.map((o) => `<li>${escapeHtml(o)}</li>`).join('')}</ul>` : ''}
</div>
</body>
</html>`;

  const filename = `titleanalysis_competitor_audit_${buildAuditSlug(comparedEntries)}_${dateStamp}.html`;
  triggerFileDownload(html, filename, 'text/html;charset=utf-8;');
  return filename;
}

export function exportCompetitorAuditPdf(input: CompetitorAuditInput): string {
  const { comparedEntries, twoSampleTests, benchmark, observations } = input;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  const primaryName = comparedEntries[0]?.dataset.name ?? 'Primary Channel';

  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text('Competitor Benchmark Audit', 40, 46);

  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Primary: ${primaryName}  ·  ${comparedEntries.length} datasets  ·  Generated ${dateStamp}`,
    40,
    64,
  );

  autoTable(doc, {
    startY: 82,
    head: [['Dataset / Channel', 'Count', 'Mean', 'Median', 'IQR', 'SD']],
    body: comparedEntries.map(({ dataset, stats }, idx) => [
      `${idx === 0 ? '[Primary] ' : ''}${dataset.name}`,
      stats.count.toLocaleString(),
      stats.mean.toFixed(1),
      stats.median.toFixed(1),
      `${stats.q1.toFixed(0)}–${stats.q3.toFixed(0)}`,
      stats.std.toFixed(1),
    ]),
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [79, 70, 229] },
  });

  if (twoSampleTests.length > 0) {
    const prevY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 180;
    autoTable(doc, {
      startY: prevY + 16,
      head: [['Comparison Pair', 'Welch p', "Hedges' g", 'Mann-Whitney p', 'Rank-Biserial r']],
      body: twoSampleTests.map((t) => [
        `${t.targetName} vs ${t.referenceName}`,
        t.welch ? formatPValue(t.welch.pValue) : '—',
        t.welch ? t.welch.hedgesG.toFixed(3) : '—',
        t.mannWhitney ? formatPValue(t.mannWhitney.pValue) : '—',
        t.mannWhitney ? t.mannWhitney.rankBiserialR.toFixed(3) : '—',
      ]),
      styles: { fontSize: 8.5, cellPadding: 5 },
      headStyles: { fillColor: [30, 41, 59] },
    });
  }

  if (benchmark.channelsWithTitles.length >= 2 && benchmark.hookMixRows.length > 0) {
    const prevY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 260;
    autoTable(doc, {
      startY: prevY + 16,
      head: [
        [
          'Hook Archetype',
          ...benchmark.channelsWithTitles.map((c) => c.name.slice(0, 18)),
          'Primary Δ',
        ],
      ],
      body: benchmark.hookMixRows.map((r) => [
        r.label,
        ...benchmark.channelsWithTitles.map((c) => `${(r.sharesByDatasetId[c.id] ?? 0).toFixed(1)}%`),
        `${r.deltaPp >= 0 ? '+' : ''}${r.deltaPp.toFixed(1)} pp`,
      ]),
      styles: { fontSize: 8, cellPadding: 4.5 },
      headStyles: { fillColor: [79, 70, 229] },
    });
  }

  if (benchmark.channelsWithTitles.length >= 2 && benchmark.topicGapRows.length > 0) {
    const prevY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 360;
    autoTable(doc, {
      startY: prevY + 16,
      head: [
        [
          'Topic Keyword',
          'Status',
          ...benchmark.channelsWithTitles.map((c) => c.name.slice(0, 16)),
          'Gap (pp)',
        ],
      ],
      body: benchmark.topicGapRows.slice(0, 16).map((r) => [
        r.term,
        r.status,
        ...benchmark.channelsWithTitles.map((c) => `${(r.pctByDatasetId[c.id] ?? 0).toFixed(1)}%`),
        `${r.gapPp >= 0 ? '+' : ''}${r.gapPp.toFixed(1)}`,
      ]),
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [16, 185, 129] },
    });
  }

  if (benchmark.cadenceSummaries.some((c) => c.datedCount > 0)) {
    const prevY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 480;
    autoTable(doc, {
      startY: prevY + 16,
      head: [['Channel', 'Dated', 'Uploads/Wk', 'Median Gap', 'Peak Slot', 'Overlap']],
      body: benchmark.cadenceSummaries.map((c) => [
        c.datasetName.slice(0, 24),
        String(c.datedCount),
        c.uploadsPerWeek !== null ? String(c.uploadsPerWeek) : '—',
        c.medianGapDays !== null ? `${c.medianGapDays}d` : '—',
        `${c.peakWeekday ?? '—'}${c.peakUtcWindow ? ` ${c.peakUtcWindow}` : ''}`,
        c.weekdayOverlapWithPrimaryPct !== null ? `${c.weekdayOverlapWithPrimaryPct}%` : 'Baseline',
      ]),
      styles: { fontSize: 8, cellPadding: 4.5 },
      headStyles: { fillColor: [51, 65, 85] },
    });
  }

  if (observations.length > 0) {
    let y =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 560) + 22;
    if (y > 760) {
      doc.addPage();
      y = 48;
    }
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('Key Comparison Observations', 40, y);
    y += 14;
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    for (const obs of observations.slice(0, 8)) {
      const wrapped = doc.splitTextToSize(`• ${obs}`, 515) as string[];
      if (y + wrapped.length * 11 > 790) {
        doc.addPage();
        y = 48;
      }
      doc.text(wrapped, 40, y);
      y += wrapped.length * 11 + 4;
    }
  }

  const filename = `titleanalysis_competitor_audit_${buildAuditSlug(comparedEntries)}_${dateStamp}.pdf`;
  doc.save(filename);
  return filename;
}
