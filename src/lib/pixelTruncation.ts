/**
 * Accurate pixel-width estimation for YouTube, YouTube Shorts, and Google Search SERP titles.
 * Uses an offscreen HTML5 Canvas matching actual UI fonts when available in the browser,
 * with a calibrated proportional glyph-width table fallback for non-browser contexts.
 */

let cachedCanvasCtx: CanvasRenderingContext2D | null = null;

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!cachedCanvasCtx) {
    const canvas = document.createElement('canvas');
    cachedCanvasCtx = canvas.getContext('2d');
  }
  return cachedCanvasCtx;
}

const PROPORTIONAL_FALLBACK_WEIGHT: Record<string, number> = {
  i: 0.25,
  l: 0.25,
  I: 0.28,
  j: 0.26,
  t: 0.34,
  f: 0.32,
  r: 0.35,
  '.': 0.28,
  ',': 0.28,
  ':': 0.28,
  ';': 0.28,
  '!': 0.28,
  '|': 0.26,
  "'": 0.22,
  ' ': 0.28,
  '-': 0.34,
  '(': 0.34,
  ')': 0.34,
  '[': 0.32,
  ']': 0.32,
  m: 0.85,
  w: 0.74,
  M: 0.88,
  W: 0.94,
  G: 0.75,
  O: 0.76,
  Q: 0.76,
  D: 0.72,
  H: 0.72,
  N: 0.72,
  U: 0.72,
  '—': 0.95,
  '–': 0.56,
};

function fallbackPixelWidth(text: string, fontSizePx: number, isBold: boolean): number {
  let width = 0;
  for (const ch of Array.from(text)) {
    const known = PROPORTIONAL_FALLBACK_WEIGHT[ch];
    if (known !== undefined) {
      width += known * fontSizePx;
    } else if (/[A-Z]/.test(ch)) {
      width += 0.68 * fontSizePx;
    } else if (/\d/.test(ch)) {
      width += 0.56 * fontSizePx;
    } else if (ch.charCodeAt(0) > 0x2000) {
      width += 1.0 * fontSizePx;
    } else {
      width += 0.53 * fontSizePx;
    }
  }
  return isBold ? width * 1.04 : width;
}

export function measureTitlePixelWidth(
  text: string,
  fontSizePx: number,
  fontWeight: 400 | 500 | 600 | 700 = 500,
  fontFamily = 'Roboto, Arial, Helvetica, sans-serif',
): number {
  if (!text) return 0;
  const ctx = getMeasureContext();
  if (ctx) {
    ctx.font = `${fontWeight} ${fontSizePx}px ${fontFamily}`;
    return Math.round(ctx.measureText(text).width);
  }
  return Math.round(fallbackPixelWidth(text, fontSizePx, fontWeight >= 600));
}

export interface PixelSurfaceSpec {
  id: 'mobile' | 'shorts' | 'sidebar' | 'desktop' | 'search' | 'google';
  label: string;
  fontSizePx: number;
  fontWeight: 400 | 500 | 600 | 700;
  maxPixelWidth: number;
  maxLines: number;
  fontFamily: string;
  softCharGuide: number;
  surfaceNote: string;
}

export const PIXEL_SURFACES: PixelSurfaceSpec[] = [
  {
    id: 'mobile',
    label: 'Mobile Feed',
    fontSizePx: 14,
    fontWeight: 500,
    maxPixelWidth: 460, // ~230px per line × 2 lines
    maxLines: 2,
    fontFamily: 'Roboto, Arial, sans-serif',
    softCharGuide: 50,
    surfaceNote: '2 lines × ~230px',
  },
  {
    id: 'shorts',
    label: 'YouTube Shorts',
    fontSizePx: 14,
    fontWeight: 500,
    maxPixelWidth: 410, // ~205px × 2 lines overlay next to action rail
    maxLines: 2,
    fontFamily: 'Roboto, Arial, sans-serif',
    softCharGuide: 44,
    surfaceNote: '2 lines × ~205px overlay',
  },
  {
    id: 'sidebar',
    label: 'Up Next Sidebar',
    fontSizePx: 13,
    fontWeight: 500,
    maxPixelWidth: 370, // ~185px × 2 lines compact card
    maxLines: 2,
    fontFamily: 'Roboto, Arial, sans-serif',
    softCharGuide: 52,
    surfaceNote: '2 lines × ~185px',
  },
  {
    id: 'desktop',
    label: 'Desktop Home',
    fontSizePx: 14,
    fontWeight: 600,
    maxPixelWidth: 530, // ~265px × 2 lines
    maxLines: 2,
    fontFamily: 'Roboto, Arial, sans-serif',
    softCharGuide: 60,
    surfaceNote: '2 lines × ~265px',
  },
  {
    id: 'search',
    label: 'YouTube Search',
    fontSizePx: 16,
    fontWeight: 400,
    maxPixelWidth: 600, // 1–2 line desktop search title
    maxLines: 1,
    fontFamily: 'Roboto, Arial, sans-serif',
    softCharGuide: 70,
    surfaceNote: '~600px single-line',
  },
  {
    id: 'google',
    label: 'Google Search SERP',
    fontSizePx: 20,
    fontWeight: 400,
    maxPixelWidth: 580, // Classic ~580px blue link cutoff
    maxLines: 1,
    fontFamily: 'Arial, Helvetica, sans-serif',
    softCharGuide: 58,
    surfaceNote: '~580px blue link',
  },
];

export interface TruncationEstimate {
  spec: PixelSurfaceSpec;
  measuredPx: number;
  pctOfLimit: number;
  truncated: boolean;
  overflowPx: number;
  previewText: string;
}

export function truncateByPixelWidth(
  text: string,
  spec: PixelSurfaceSpec,
): TruncationEstimate {
  const clean = text.trim();
  if (!clean) {
    return {
      spec,
      measuredPx: 0,
      pctOfLimit: 0,
      truncated: false,
      overflowPx: 0,
      previewText: '',
    };
  }

  const measuredPx = measureTitlePixelWidth(
    clean,
    spec.fontSizePx,
    spec.fontWeight,
    spec.fontFamily,
  );
  const truncated = measuredPx > spec.maxPixelWidth;
  let previewText = clean;

  if (truncated) {
    const ellipsisWidth = measureTitlePixelWidth(
      '…',
      spec.fontSizePx,
      spec.fontWeight,
      spec.fontFamily,
    );
    const budget = Math.max(0, spec.maxPixelWidth - ellipsisWidth);
    const chars = Array.from(clean);
    let lo = 0;
    let hi = chars.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >>> 1;
      const w = measureTitlePixelWidth(
        chars.slice(0, mid).join(''),
        spec.fontSizePx,
        spec.fontWeight,
        spec.fontFamily,
      );
      if (w <= budget) lo = mid;
      else hi = mid - 1;
    }
    let sliced = chars.slice(0, lo).join('').trimEnd();
    const lastSpace = sliced.lastIndexOf(' ');
    if (lastSpace > sliced.length * 0.72) {
      sliced = sliced.slice(0, lastSpace).trimEnd();
    }
    previewText = `${sliced}…`;
  }

  return {
    spec,
    measuredPx,
    pctOfLimit: Math.round((measuredPx / spec.maxPixelWidth) * 100),
    truncated,
    overflowPx: Math.max(0, measuredPx - spec.maxPixelWidth),
    previewText,
  };
}
