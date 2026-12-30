import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Share2,
  X,
} from 'lucide-react';
import { AbExperimentEntry } from '../../types/analysis';
import { testAbCtrSignificance } from '../../lib/abSignificance';

interface AbExperimentShareModalProps {
  experiment: AbExperimentEntry | null;
  isOpen: boolean;
  onClose: () => void;
  onNotify: (title: string, description?: string) => void;
}

export const AbExperimentShareModal: React.FC<AbExperimentShareModalProps> = ({
  experiment,
  isOpen,
  onClose,
  onNotify,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  const sig = React.useMemo(() => {
    if (!experiment) return null;
    if (
      experiment.viewsA !== undefined &&
      experiment.viewsB !== undefined &&
      experiment.ctrA !== undefined &&
      experiment.ctrB !== undefined
    ) {
      return testAbCtrSignificance(
        experiment.viewsA,
        experiment.ctrA,
        experiment.viewsB,
        experiment.ctrB,
      );
    }
    return null;
  }, [experiment]);

  const winningVariant = experiment?.winner || sig?.leader;
  const isWinningA = winningVariant === 'A';
  const isWinningB = winningVariant === 'B';

  // Render canvas card at 1200x630 (standard OG share resolution)
  useEffect(() => {
    if (!isOpen || !experiment || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Dimensions
    const W = 1200;
    const H = 630;
    canvas.width = W;
    canvas.height = H;

    // Background Gradient (Deep Studio Dark)
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#090d16');
    bgGrad.addColorStop(0.5, '#0e1628');
    bgGrad.addColorStop(1, '#070a12');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Decorative subtle ambient glow
    const radial = ctx.createRadialGradient(250, 150, 20, 250, 150, 500);
    radial.addColorStop(0, 'rgba(99, 102, 241, 0.18)');
    radial.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, W, H);

    // Accent Border
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.25)';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, W - 40, H - 40);

    // Header Pill
    ctx.fillStyle = '#6366f1';
    ctx.beginPath();
    ctx.roundRect(60, 60, 260, 36, 18);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px Inter, system-ui, sans-serif';
    ctx.fillText('YOUTUBE TITLE A/B LAB', 85, 83);

    // Experiment Label & Date
    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px JetBrains Mono, monospace';
    ctx.fillText(`Recorded ${experiment.startDate}${experiment.endDate ? ` → ${experiment.endDate}` : ''}`, 340, 83);

    // Experiment Title
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 32px Inter, system-ui, sans-serif';
    const cleanLabel = experiment.label.length > 55 ? `${experiment.label.slice(0, 52)}...` : experiment.label;
    ctx.fillText(cleanLabel, 60, 145);

    // Result Headline Badge
    if (sig && (isWinningA || isWinningB)) {
      const winnerLetter = isWinningA ? 'Variant A' : 'Variant B';
      const liftStr = sig.relLiftPct !== null ? ` (+${Math.abs(sig.relLiftPct).toFixed(1)}% CTR Lift)` : '';
      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 20px Inter, system-ui, sans-serif';
      ctx.fillText(`🏆 WINNER: ${winnerLetter}${liftStr}`, 60, 190);
    } else {
      ctx.fillStyle = '#818cf8';
      ctx.font = 'bold 20px Inter, system-ui, sans-serif';
      ctx.fillText(`⚡ Status: ${experiment.status.toUpperCase()} (${experiment.checkpoints?.length || 0} check-ins)`, 60, 190);
    }

    // Two Comparison Cards (Variant A and Variant B)
    const cardY = 225;
    const cardW = 520;
    const cardH = 260;

    // Helper to draw variant card
    const drawVariantCard = (
      x: number,
      title: string,
      tag: string,
      isWinner: boolean,
      ctr?: number,
      views?: number,
      watch?: number,
    ) => {
      ctx.save();
      ctx.fillStyle = isWinner ? 'rgba(16, 185, 129, 0.08)' : 'rgba(30, 41, 59, 0.5)';
      ctx.strokeStyle = isWinner ? '#10b981' : 'rgba(71, 85, 105, 0.5)';
      ctx.lineWidth = isWinner ? 3 : 1.5;
      ctx.beginPath();
      ctx.roundRect(x, cardY, cardW, cardH, 16);
      ctx.fill();
      ctx.stroke();

      // Variant Tag
      ctx.fillStyle = isWinner ? '#34d399' : '#94a3b8';
      ctx.font = 'bold 15px JetBrains Mono, monospace';
      ctx.fillText(tag, x + 24, cardY + 36);

      if (isWinner) {
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.roundRect(x + cardW - 130, cardY + 18, 106, 26, 13);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px Inter, sans-serif';
        ctx.fillText('WINNER', x + cardW - 100, cardY + 35);
      }

      // Title Text (wrapped)
      ctx.fillStyle = '#f1f5f9';
      ctx.font = 'bold 20px Inter, system-ui, sans-serif';
      const words = title.split(' ');
      let line = '';
      let lineY = cardY + 75;
      for (const w of words) {
        const testLine = line + w + ' ';
        if (ctx.measureText(testLine).width > cardW - 50) {
          ctx.fillText(line, x + 24, lineY);
          line = w + ' ';
          lineY += 28;
          if (lineY > cardY + 140) break;
        } else {
          line = testLine;
        }
      }
      ctx.fillText(line, x + 24, lineY);

      // Metric Indicators
      const metricY = cardY + 195;
      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px Inter, sans-serif';
      ctx.fillText('CTR', x + 24, metricY);
      ctx.fillText('VIEWS', x + 150, metricY);
      ctx.fillText('WATCH SHARE', x + 280, metricY);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px JetBrains Mono, monospace';
      ctx.fillText(ctr !== undefined ? `${ctr.toFixed(1)}%` : '—', x + 24, metricY + 30);
      ctx.fillText(views !== undefined ? views.toLocaleString() : '—', x + 150, metricY + 30);
      ctx.fillText(watch !== undefined ? `${watch.toFixed(1)}%` : '—', x + 280, metricY + 30);

      ctx.restore();
    };

    drawVariantCard(
      60,
      experiment.variantA,
      `VARIANT A (${experiment.variantA.length} chars)`,
      isWinningA,
      experiment.ctrA,
      experiment.viewsA,
      experiment.watchShareA,
    );

    drawVariantCard(
      620,
      experiment.variantB,
      `VARIANT B (${experiment.variantB.length} chars)`,
      isWinningB,
      experiment.ctrB,
      experiment.viewsB,
      experiment.watchShareB,
    );

    // Footer stats & platform stamp
    ctx.fillStyle = '#64748b';
    ctx.font = '13px JetBrains Mono, monospace';
    const pValueStr = sig ? `p-value: ${sig.pValue < 0.0001 ? '<0.0001' : sig.pValue.toFixed(4)} · ${sig.significant05 ? 'Statistically Significant (p < 0.05)' : 'Inconclusive'}` : 'Tracking active';
    ctx.fillText(pValueStr, 60, 560);
    ctx.fillText('Generated by TitleAnalysis Studio', 880, 560);
  }, [isOpen, experiment, sig, isWinningA, isWinningB]);

  if (!isOpen || !experiment) return null;

  const handleCopyMarkdown = async () => {
    const lines = [
      `### 📊 YouTube Title A/B Experiment: ${experiment.label}`,
      `- **Dates:** ${experiment.startDate} ${experiment.endDate ? `to ${experiment.endDate}` : '(Running)'}`,
      `- **Winner:** ${experiment.winner ? `Variant ${experiment.winner}` : sig?.leader ? `Variant ${sig.leader}` : 'Undecided'}`,
      '',
      `**Variant A:** \`${experiment.variantA}\` (${experiment.variantA.length} chars)`,
      `- CTR: ${experiment.ctrA !== undefined ? `${experiment.ctrA.toFixed(1)}%` : 'N/A'} | Views: ${experiment.viewsA?.toLocaleString() ?? 'N/A'} | Watch Share: ${experiment.watchShareA !== undefined ? `${experiment.watchShareA.toFixed(1)}%` : 'N/A'}`,
      '',
      `**Variant B:** \`${experiment.variantB}\` (${experiment.variantB.length} chars)`,
      `- CTR: ${experiment.ctrB !== undefined ? `${experiment.ctrB.toFixed(1)}%` : 'N/A'} | Views: ${experiment.viewsB?.toLocaleString() ?? 'N/A'} | Watch Share: ${experiment.watchShareB !== undefined ? `${experiment.watchShareB.toFixed(1)}%` : 'N/A'}`,
      '',
      sig ? `- **Statistical Confidence:** p = ${sig.pValue.toFixed(4)} (${sig.significant05 ? 'Significant' : 'Inconclusive'})` : '',
      `*Generated with TitleAnalysis Studio*`,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
      onNotify('Copied A/B summary to clipboard');
    } catch {
      onNotify('Failed to copy to clipboard');
    }
  };

  const handleDownloadPng = () => {
    if (!canvasRef.current) return;
    const url = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `ab-experiment-${experiment.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onNotify('Downloaded A/B Share Card PNG');
  };

  const handleDownloadJson = () => {
    const payload = {
      ...experiment,
      significance: sig,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ab-experiment-${experiment.id}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Exported experiment JSON');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl bg-white dark:bg-[#0d1324] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-violet-50 dark:bg-violet-950/60 flex items-center justify-center">
              <Share2 className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                A/B Experiment Share Card &amp; Export
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Share visual proof of title test results or export structured experiment data.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Canvas Preview */}
        <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-md bg-slate-950 flex items-center justify-center">
          <canvas
            ref={canvasRef}
            className="w-full h-auto aspect-[1200/630] max-h-[380px] object-contain"
          />
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PNG Card</span>
            </button>
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {copiedText ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Copied Markdown!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Markdown</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
