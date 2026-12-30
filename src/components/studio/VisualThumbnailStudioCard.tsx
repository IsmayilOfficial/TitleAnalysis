import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Download,
  Eye,
  Layers,
  Moon,
  Palette,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { ThumbnailDraft } from '../../types/analysis';
import { loadThumbnailDrafts, saveThumbnailDrafts } from '../../lib/storage';

interface VisualThumbnailStudioCardProps {
  currentTitle: string;
  channelName?: string;
  activeThumbId?: string | null;
  onSelectThumbId?: (id: string | null) => void;
  onNotify: (title: string, description?: string) => void;
}

type BackgroundTheme =
  | 'indigo-glow'
  | 'crimson-fire'
  | 'emerald-vault'
  | 'amber-contrast'
  | 'charcoal-minimal';

type FontPreset = 'impact' | 'modern' | 'mono' | 'black';

interface StickerOption {
  id: string;
  label: string;
  bg: string;
  text: string;
}

const STICKERS: StickerOption[] = [
  { id: 'none', label: 'None', bg: '', text: '' },
  { id: 'new', label: 'NEW', bg: '#ef4444', text: '#ffffff' },
  { id: '10x', label: '10X FASTER', bg: '#eab308', text: '#000000' },
  { id: 'vs', label: 'VS', bg: '#6366f1', text: '#ffffff' },
  { id: 'how-to', label: 'STEP-BY-STEP', bg: '#10b981', text: '#ffffff' },
  { id: 'warning', label: 'DO NOT DO THIS', bg: '#dc2626', text: '#ffffff' },
  { id: 'fixed', label: 'FIXED', bg: '#06b6d4', text: '#ffffff' },
];

const COLOR_PRESETS = [
  { name: 'Pure White', hex: '#ffffff' },
  { name: 'Electric Yellow', hex: '#facc15' },
  { name: 'Neon Cyan', hex: '#38bdf8' },
  { name: 'Coral Red', hex: '#f43f5e' },
  { name: 'Lime Green', hex: '#4ade80' },
  { name: 'Vibrant Orange', hex: '#fb923c' },
];

export const VisualThumbnailStudioCard: React.FC<VisualThumbnailStudioCardProps> = ({
  currentTitle,
  channelName = 'Your Channel',
  activeThumbId,
  onSelectThumbId,
  onNotify,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Studio Controls
  const [overlayText, setOverlayText] = useState(() => {
    const words = currentTitle.trim().split(/\s+/).filter(Boolean);
    return words.slice(0, 3).join(' ').toUpperCase() || 'PRO STRATEGY';
  });
  const [theme, setTheme] = useState<BackgroundTheme>('indigo-glow');
  const [font, setFont] = useState<FontPreset>('impact');
  const [textColor, setTextColor] = useState('#ffffff');
  const [textSize, setTextSize] = useState(64);
  const [boxBackdrop, setBoxBackdrop] = useState(true);
  const [selectedSticker, setSelectedSticker] = useState('none');
  const [durationPill, setDurationPill] = useState('14:28');
  const [showSafeZones, setShowSafeZones] = useState(false);

  // Browse Feed Simulator Controls
  const [feedSimulatorTheme, setFeedSimulatorTheme] = useState<'dark' | 'light'>('dark');
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');

  useEffect(() => {
    if (activeThumbId) {
      const drafts = loadThumbnailDrafts();
      const match = drafts.find((d) => d.id === activeThumbId);
      if (match) {
        setOverlayText(match.overlayText);
        if (match.theme) setTheme(match.theme as BackgroundTheme);
        if (match.font) setFont(match.font as FontPreset);
        if (match.accentColor) setTextColor(match.accentColor);
        if (match.sticker) setSelectedSticker(match.sticker);
      }
    }
  }, [activeThumbId]);

  // Update overlay text when current title changes if text is default-like
  useEffect(() => {
    if (currentTitle.trim()) {
      const words = currentTitle.trim().split(/\s+/).filter(Boolean);
      const hookWords = words.slice(0, 3).join(' ').toUpperCase();
      if (hookWords) setOverlayText(hookWords);
    }
  }, [currentTitle]);

  // Render canvas whenever controls change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1280;
    const H = 720;
    canvas.width = W;
    canvas.height = H;

    // 1. Draw Background
    let grad: CanvasGradient;
    if (theme === 'indigo-glow') {
      grad = ctx.createRadialGradient(W * 0.7, H * 0.4, 50, W * 0.5, H * 0.5, W * 0.75);
      grad.addColorStop(0, '#4338ca');
      grad.addColorStop(0.5, '#1e1b4b');
      grad.addColorStop(1, '#0b0f19');
    } else if (theme === 'crimson-fire') {
      grad = ctx.createRadialGradient(W * 0.7, H * 0.4, 40, W * 0.5, H * 0.5, W * 0.75);
      grad.addColorStop(0, '#be123c');
      grad.addColorStop(0.5, '#4c0519');
      grad.addColorStop(1, '#0f0508');
    } else if (theme === 'emerald-vault') {
      grad = ctx.createRadialGradient(W * 0.7, H * 0.4, 40, W * 0.5, H * 0.5, W * 0.75);
      grad.addColorStop(0, '#059669');
      grad.addColorStop(0.5, '#064e3b');
      grad.addColorStop(1, '#021e17');
    } else if (theme === 'amber-contrast') {
      grad = ctx.createRadialGradient(W * 0.7, H * 0.4, 40, W * 0.5, H * 0.5, W * 0.75);
      grad.addColorStop(0, '#d97706');
      grad.addColorStop(0.5, '#78350f');
      grad.addColorStop(1, '#1c0c04');
    } else {
      grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, '#27272a');
      grad.addColorStop(0.5, '#18181b');
      grad.addColorStop(1, '#09090b');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // 2. Geometric Accent Highlights
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    for (let x = -W; x < W * 2; x += 140) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + H, H);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Focal Subject Graphic / Silhouette card on the right half
    ctx.save();
    const focalX = W * 0.72;
    const focalY = H * 0.52;
    const focalR = 190;
    const glow = ctx.createRadialGradient(focalX, focalY, 30, focalX, focalY, focalR * 1.5);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(focalX, focalY, focalR * 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Rounded focal container
    ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(focalX - 170, focalY - 180, 340, 360, 28);
    ctx.fill();
    ctx.stroke();

    // Code / Analytics Silhouette inside focal box
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fillRect(focalX - 130, focalY - 140, 260, 24);
    ctx.fillStyle = 'rgba(99, 102, 241, 0.6)';
    ctx.fillRect(focalX - 130, focalY - 96, 180, 18);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(focalX - 130, focalY - 60, 220, 16);
    ctx.fillRect(focalX - 130, focalY - 30, 200, 16);

    // Big Icon / Sparkle
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 88px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚡', focalX, focalY + 80);
    ctx.restore();

    // 4. Sticker Badge (if selected)
    const sticker = STICKERS.find((s) => s.id === selectedSticker);
    let startY = 160;
    if (sticker && sticker.id !== 'none') {
      ctx.save();
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const badgeText = sticker.label;
      const textWidth = ctx.measureText(badgeText).width;
      const badgeW = textWidth + 36;
      const badgeH = 46;

      ctx.fillStyle = sticker.bg;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.roundRect(70, 90, badgeW, badgeH, 10);
      ctx.fill();

      ctx.fillStyle = sticker.text;
      ctx.shadowBlur = 0;
      ctx.fillText(badgeText, 88, 90 + badgeH / 2);
      ctx.restore();
      startY = 200;
    }

    // 5. High-Impact Overlay Text
    const lines = overlayText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length > 0) {
      ctx.save();
      let fontFace = 'Impact, sans-serif';
      if (font === 'modern') fontFace = '"Plus Jakarta Sans", sans-serif';
      if (font === 'mono') fontFace = '"JetBrains Mono", monospace';
      if (font === 'black') fontFace = '"Arial Black", sans-serif';

      ctx.font = `900 ${textSize * 1.5}px ${fontFace}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';

      const lineHeight = textSize * 1.7;
      lines.forEach((line, i) => {
        const lineY = startY + i * lineHeight;
        const lineMetrics = ctx.measureText(line);
        const lineW = lineMetrics.width;

        // Box Highlighter Backdrop
        if (boxBackdrop) {
          ctx.save();
          ctx.fillStyle = 'rgba(0, 0, 0, 0.88)';
          ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
          ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.roundRect(66, lineY - 8, lineW + 36, lineHeight - 8, 12);
          ctx.fill();
          ctx.restore();
        } else {
          // Thick dark stroke for readability
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 14;
          ctx.lineJoin = 'miter';
          ctx.strokeText(line, 80, lineY);
        }

        // Fill text
        ctx.fillStyle = textColor;
        ctx.fillText(line, 80, lineY);
      });
      ctx.restore();
    }

    // 6. YouTube Time Pill Overlay (Bottom Right)
    if (durationPill.trim()) {
      ctx.save();
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const pillW = Math.max(90, ctx.measureText(durationPill).width + 24);
      const pillH = 36;
      const pillX = W - pillW - 20;
      const pillY = H - pillH - 20;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.84)';
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 6);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.fillText(durationPill, pillX + pillW / 2, pillY + pillH / 2);
      ctx.restore();
    }

    // 7. Safe Zones Overlay (if enabled)
    if (showSafeZones) {
      ctx.save();
      // Timestamp danger zone
      ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.fillRect(W - 140, H - 70, 130, 60);
      ctx.strokeRect(W - 140, H - 70, 130, 60);

      // Watch Later top-right danger zone
      ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
      ctx.fillRect(W - 90, 10, 80, 120);
      ctx.strokeRect(W - 90, 10, 80, 120);

      // Mobile edge crop guide (10% padding)
      ctx.strokeStyle = '#eab308';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 3;
      ctx.strokeRect(W * 0.05, H * 0.05, W * 0.9, H * 0.9);

      // Label
      ctx.font = 'bold 20px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('CRITICAL SAFE ZONE (KEEP TEXT INSIDE YELLOW BORDER)', 70, 40);
      ctx.fillStyle = '#ef4444';
      ctx.fillText('TIMESTAMP ZONE (DO NOT PLACE TEXT HERE)', W - 520, H - 28);
      ctx.restore();
    }

    // Generate preview data URL for browse simulator
    setPreviewDataUrl(canvas.toDataURL('image/jpeg', 0.88));
  }, [
    overlayText,
    theme,
    font,
    textColor,
    textSize,
    boxBackdrop,
    selectedSticker,
    durationPill,
    showSafeZones,
  ]);

  const handleSaveToDrafts = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const now = new Date().toISOString();
    const newDraft: ThumbnailDraft = {
      id: `thumb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: overlayText.slice(0, 24) || 'Custom Mockup',
      overlayText: overlayText.trim(),
      dataUrl,
      theme,
      font,
      accentColor: textColor,
      sticker: selectedSticker,
      createdAt: now,
    };

    const existing = loadThumbnailDrafts();
    const next = [newDraft, ...existing.filter((d) => d.id !== newDraft.id)].slice(0, 12);
    saveThumbnailDrafts(next);
    onSelectThumbId?.(newDraft.id);
    onNotify('Saved to Thumbnail Drafts', `Set "${newDraft.name}" as active Studio thumbnail.`);
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.download = `youtube_thumbnail_${overlayText.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 28) || 'mockup'}_1280x720.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
    onNotify('Downloaded 1280x720 HD Thumbnail PNG');
  };

  return (
    <section className="surface-card rounded-xl p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-start gap-2.5">
          <Palette className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-1 shrink-0" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Visual Thumbnail Studio &amp; Safe-Zone Inspector
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Design high-contrast, clickable 16:9 thumbnail mockups, test YouTube duration pills &amp; UI safe zones, and simulate light/dark browse feeds.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSaveToDrafts}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            Use in Title Studio
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download PNG
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Canvas Preview + Safe-Zone Toggles */}
        <div className="lg:col-span-7 space-y-3">
          <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-black aspect-video shadow-lg">
            <canvas
              ref={canvasRef}
              className="w-full h-full object-cover block"
              aria-label="Interactive visual thumbnail mockup canvas"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSafeZones((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border cursor-pointer font-medium ${
                  showSafeZones
                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                {showSafeZones ? 'Hide Safe-Zone Overlay' : 'Inspect Safe Zones'}
              </button>

              <button
                type="button"
                onClick={() => setBoxBackdrop((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border cursor-pointer font-medium ${
                  boxBackdrop
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                {boxBackdrop ? 'High-Contrast Box: ON' : 'Outline Stroke: ON'}
              </button>
            </div>

            <div className="flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <Clock className="w-3 h-3" />
              <span>Time Pill:</span>
              <input
                type="text"
                value={durationPill}
                onChange={(e) => setDurationPill(e.target.value)}
                placeholder="14:28"
                className="w-16 px-1.5 py-0.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-center text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Right Column: Customization Controls */}
        <div className="lg:col-span-5 space-y-4 text-xs">
          {/* Overlay Text */}
          <div className="space-y-1.5">
            <label className="font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between">
              <span>Thumbnail Text (1–4 Words)</span>
              <span className="font-mono text-[11px] text-slate-400 font-normal">
                {overlayText.length} chars
              </span>
            </label>
            <input
              type="text"
              value={overlayText}
              onChange={(e) => setOverlayText(e.target.value)}
              placeholder="PRO STRATEGY"
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-bold text-slate-900 dark:text-slate-100 tracking-wide"
            />
          </div>

          {/* Color & Size */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="font-semibold text-slate-800 dark:text-slate-200">Text Color</span>
              <div className="flex flex-wrap gap-1.5">
                {COLOR_PRESETS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setTextColor(c.hex)}
                    title={c.name}
                    aria-label={c.name}
                    className={`w-6 h-6 rounded-full border cursor-pointer ${
                      textColor === c.hex
                        ? 'ring-2 ring-indigo-500 scale-110'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between font-semibold text-slate-800 dark:text-slate-200">
                <span>Text Size</span>
                <span className="font-mono text-slate-500">{textSize}px</span>
              </div>
              <input
                type="range"
                min={36}
                max={84}
                value={textSize}
                onChange={(e) => setTextSize(Number(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>
          </div>

          {/* Background Themes */}
          <div className="space-y-1.5">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Visual Background Theme
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {(
                [
                  { id: 'indigo-glow', label: 'Indigo' },
                  { id: 'crimson-fire', label: 'Crimson' },
                  { id: 'emerald-vault', label: 'Emerald' },
                  { id: 'amber-contrast', label: 'Amber' },
                  { id: 'charcoal-minimal', label: 'Charcoal' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  className={`py-1.5 px-2 rounded-lg border text-center font-medium transition-colors cursor-pointer text-[11px] ${
                    theme === t.id
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Typography Presets */}
          <div className="space-y-1.5">
            <span className="font-semibold text-slate-800 dark:text-slate-200">Typography Font</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'impact', label: 'Heavy Impact' },
                  { id: 'modern', label: 'Clean Sans' },
                  { id: 'mono', label: 'Tech Mono' },
                  { id: 'black', label: 'Bold Black' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFont(f.id)}
                  className={`py-1 px-2 rounded-lg border text-center font-medium transition-colors cursor-pointer text-[11px] ${
                    font === f.id
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* High-Impact Badge Stickers */}
          <div className="space-y-1.5">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Badge / Callout Sticker
            </span>
            <div className="flex flex-wrap gap-1.5">
              {STICKERS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedSticker(s.id)}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                    selectedSticker === s.id
                      ? 'border-indigo-600 ring-2 ring-indigo-500/40'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                  style={{
                    backgroundColor: s.id === 'none' ? undefined : s.bg,
                    color: s.id === 'none' ? undefined : s.text,
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* YouTube Browse Feed Simulator (Light vs Dark) */}
      <div className="pt-5 border-t border-slate-100 dark:border-slate-800/80 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                YouTube Browse Feed Simulator
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Inspect how your video and thumbnail stand out against realistic competitor feed items in Light and Dark mode.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 shrink-0">
            <button
              type="button"
              onClick={() => setFeedSimulatorTheme('dark')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                feedSimulatorTheme === 'dark'
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Moon className="w-3 h-3" />
              <span>Dark Feed</span>
            </button>
            <button
              type="button"
              onClick={() => setFeedSimulatorTheme('light')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                feedSimulatorTheme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Sun className="w-3 h-3" />
              <span>Light Feed</span>
            </button>
          </div>
        </div>

        {/* 3-Card YouTube Feed Simulator Strip */}
        <div
          className={`rounded-xl border p-4 sm:p-5 transition-colors ${
            feedSimulatorTheme === 'dark'
              ? 'bg-[#0f0f0f] border-zinc-800 text-white'
              : 'bg-[#f9f9f9] border-slate-200 text-slate-900'
          }`}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Competitor Card 1 */}
            <div className="space-y-2.5">
              <div className="relative aspect-video rounded-xl overflow-hidden bg-gradient-to-br from-slate-700 to-slate-900 border border-white/10">
                <div className="absolute inset-0 flex items-center justify-center p-3 text-center">
                  <span className="text-xs font-bold text-slate-300">
                    5 Python Mistakes Senior Devs Still Make
                  </span>
                </div>
                <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white">
                  18:40
                </div>
              </div>
              <div className="flex gap-2.5">
                <div className="w-8 h-8 rounded-full bg-slate-600 shrink-0 text-[10px] flex items-center justify-center font-bold text-white">
                  TC
                </div>
                <div className="min-w-0 space-y-0.5 text-xs">
                  <p className="font-semibold line-clamp-2 leading-snug">
                    5 Python Mistakes Senior Devs Still Make (And How to Fix Them)
                  </p>
                  <p className="text-[11px] text-zinc-400">TechCraft</p>
                  <p className="text-[11px] text-zinc-400">240K views · 2 weeks ago</p>
                </div>
              </div>
            </div>

            {/* YOUR VIDEO (Center Highlight) */}
            <div className="space-y-2.5 ring-2 ring-indigo-500/80 rounded-xl p-2 bg-indigo-500/5">
              <div className="relative aspect-video rounded-lg overflow-hidden bg-black border border-white/10">
                {previewDataUrl ? (
                  <img
                    src={previewDataUrl}
                    alt="Your thumbnail mockup"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                    Generating...
                  </div>
                )}
                {durationPill && (
                  <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/85 text-[10px] font-mono text-white">
                    {durationPill}
                  </div>
                )}
                <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-indigo-600 text-[10px] font-bold text-white uppercase tracking-wider">
                  Your Draft
                </div>
              </div>
              <div className="flex gap-2.5">
                <div className="w-8 h-8 rounded-full bg-indigo-600 shrink-0 text-[10px] flex items-center justify-center font-bold text-white">
                  YOU
                </div>
                <div className="min-w-0 space-y-0.5 text-xs">
                  <p className="font-semibold line-clamp-2 leading-snug">
                    {currentTitle.trim() || 'Your Next Viral YouTube Title Draft'}
                  </p>
                  <p className="text-[11px] text-zinc-400">{channelName} ✓</p>
                  <p className="text-[11px] text-indigo-400 font-mono">
                    Target Slot: Just Published · 0 views
                  </p>
                </div>
              </div>
            </div>

            {/* Competitor Card 3 */}
            <div className="space-y-2.5">
              <div className="relative aspect-video rounded-xl overflow-hidden bg-gradient-to-br from-amber-900/60 to-slate-900 border border-white/10">
                <div className="absolute inset-0 flex items-center justify-center p-3 text-center">
                  <span className="text-xs font-bold text-amber-200">
                    I Tested 10 Web Frameworks for 30 Days
                  </span>
                </div>
                <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white">
                  26:15
                </div>
              </div>
              <div className="flex gap-2.5">
                <div className="w-8 h-8 rounded-full bg-amber-700 shrink-0 text-[10px] flex items-center justify-center font-bold text-white">
                  CD
                </div>
                <div className="min-w-0 space-y-0.5 text-xs">
                  <p className="font-semibold line-clamp-2 leading-snug">
                    I Tested 10 Web Frameworks for 30 Days (Surprising Winner)
                  </p>
                  <p className="text-[11px] text-zinc-400">CodeDigest</p>
                  <p className="text-[11px] text-zinc-400">512K views · 5 days ago</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
