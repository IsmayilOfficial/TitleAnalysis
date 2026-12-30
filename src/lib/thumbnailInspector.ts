export interface ThumbnailInspectionResult {
  meanLuminance: number; // 0-255
  contrastScore: number; // 0-100
  clutterScore: number; // 0-100 (higher = busier image)
  bottomRightLuminance: number; // 0-255
  bestOverlayColor: 'White (#FFFFFF)' | 'Yellow (#FACC15)' | 'Dark Slate (#0F172A)';
  estimatedContrastRatio: number; // WCAG 1.0 - 21.0
  wcagLargeTextPass: boolean; // >= 3.0
  mobileLegibilityScore: number; // 0-100
  verdictLabel: 'Crisp Mobile Contrast' | 'Moderate Contrast' | 'Low Contrast / Busy';
  recommendations: string[];
}

function srgbChannelToLinear(c255: number): number {
  const s = c255 / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function relativeLuminance(r: number, g: number, b: number): number {
  return (
    0.2126 * srgbChannelToLinear(r) +
    0.7152 * srgbChannelToLinear(g) +
    0.0722 * srgbChannelToLinear(b)
  );
}

function contrastRatio(lum1: number, lum2: number): number {
  const hi = Math.max(lum1, lum2);
  const lo = Math.min(lum1, lum2);
  return (hi + 0.05) / (lo + 0.05);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode thumbnail image.'));
    img.src = src;
  });
}

/**
 * Compresses an uploaded image file to a compact 640x360 16:9 JPEG data URL
 * so up to 12 drafts persist smoothly in localStorage.
 */
export async function compressThumbnailFile(file: File): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Failed to read image file.'));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  try {
    const img = await loadImageElement(rawUrl);
    const targetW = 640;
    const targetH = 360;
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawUrl;

    // Cover-crop cleanly to 16:9
    const srcRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
    const dstRatio = targetW / targetH;
    let drawW = targetW;
    let drawH = targetH;
    let offsetX = 0;
    let offsetY = 0;
    if (srcRatio > dstRatio) {
      drawH = targetH;
      drawW = targetH * srcRatio;
      offsetX = (targetW - drawW) / 2;
    } else {
      drawW = targetW;
      drawH = targetW / Math.max(0.01, srcRatio);
      offsetY = (targetH - drawH) / 2;
    }
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
    return canvas.toDataURL('image/jpeg', 0.84);
  } catch {
    return rawUrl;
  }
}

/**
 * Analyzes thumbnail luminance, contrast range, edge clutter, bottom-right timestamp corner,
 * and WCAG large-text contrast ratio via an offscreen 160x90 canvas.
 */
export async function inspectThumbnailImage(
  imageSrc: string,
  overlayText = '',
): Promise<ThumbnailInspectionResult> {
  const img = await loadImageElement(imageSrc);
  const w = 160;
  const h = 90;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  ctx.drawImage(img, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;

  const lums = new Float32Array(w * h);
  let lumSum = 0;
  let relLumSum = 0;
  let brLumSum = 0;
  let brCount = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const r = pixels[idx];
      const g = pixels[idx + 1];
      const b = pixels[idx + 2];
      const lum255 = 0.299 * r + 0.587 * g + 0.114 * b;
      lums[y * w + x] = lum255;
      lumSum += lum255;
      relLumSum += relativeLuminance(r, g, b);

      // Bottom-right YouTube timestamp safe zone (~22% width, ~20% height)
      if (x >= w * 0.78 && y >= h * 0.8) {
        brLumSum += lum255;
        brCount++;
      }
    }
  }

  const total = w * h;
  const meanLuminance = lumSum / total;
  const meanRelLum = relLumSum / total;
  const bottomRightLuminance = brCount > 0 ? brLumSum / brCount : meanLuminance;

  let sqDiffSum = 0;
  let edgeSum = 0;
  let edgeSamples = 0;
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const cur = lums[y * w + x];
      sqDiffSum += (cur - meanLuminance) * (cur - meanLuminance);
      const dx = Math.abs(cur - lums[y * w + x + 1]);
      const dy = Math.abs(cur - lums[(y + 1) * w + x]);
      if (dx + dy > 32) edgeSum++;
      edgeSamples++;
    }
  }

  const stdLum = Math.sqrt(sqDiffSum / total);
  const contrastScore = Math.max(0, Math.min(100, Math.round((stdLum / 72) * 100)));
  const clutterRatio = edgeSamples > 0 ? edgeSum / edgeSamples : 0;
  const clutterScore = Math.max(0, Math.min(100, Math.round(clutterRatio * 185)));

  // Evaluate candidate overlay text colors against mean background luminance
  const whiteRatio = contrastRatio(1.0, meanRelLum);
  const yellowRatio = contrastRatio(relativeLuminance(250, 204, 21), meanRelLum);
  const darkRatio = contrastRatio(relativeLuminance(15, 23, 42), meanRelLum);

  let bestOverlayColor: ThumbnailInspectionResult['bestOverlayColor'] = 'White (#FFFFFF)';
  let bestRatio = whiteRatio;
  if (darkRatio > bestRatio) {
    bestRatio = darkRatio;
    bestOverlayColor = 'Dark Slate (#0F172A)';
  } else if (yellowRatio >= bestRatio * 0.96 && meanLuminance < 110) {
    bestRatio = yellowRatio;
    bestOverlayColor = 'Yellow (#FACC15)';
  }

  const estimatedContrastRatio = Number(bestRatio.toFixed(2));
  const wcagLargeTextPass = estimatedContrastRatio >= 3.0;

  const clutterPenalty = Math.max(0, clutterScore - 42) * 0.65;
  const overlayWords = overlayText.trim() ? overlayText.trim().split(/\s+/).length : 0;
  const wordPenalty = overlayWords > 4 ? (overlayWords - 4) * 7 : 0;
  const contrastComponent = Math.min(50, contrastScore * 0.55);
  const wcagBonus = Math.min(35, estimatedContrastRatio * 5.2);
  const mobileLegibilityScore = Math.max(
    10,
    Math.min(100, Math.round(contrastComponent + wcagBonus + 18 - clutterPenalty - wordPenalty)),
  );

  const verdictLabel: ThumbnailInspectionResult['verdictLabel'] =
    mobileLegibilityScore >= 72 && wcagLargeTextPass
      ? 'Crisp Mobile Contrast'
      : mobileLegibilityScore >= 48
        ? 'Moderate Contrast'
        : 'Low Contrast / Busy';

  const recommendations: string[] = [];
  if (contrastScore < 45) {
    recommendations.push(
      'Tonal range is narrow — boost subject vs. background separation or vignette edges so it pops at 168px.',
    );
  }
  if (clutterScore > 62) {
    recommendations.push(
      'High fine-edge clutter detected — simplify background texture or blur behind focal text.',
    );
  }
  if (overlayText.trim() && !wcagLargeTextPass) {
    recommendations.push(
      `Background luminance makes text hard to read (${estimatedContrastRatio}:1). Add a dark scrim or drop-shadow behind "${overlayText.trim()}".`,
    );
  }
  if (overlayWords > 4) {
    recommendations.push(
      `Overlay text has ${overlayWords} words — trim to 1–4 punchy words so it remains readable on mobile.`,
    );
  }
  if (bottomRightLuminance > 185) {
    recommendations.push(
      'Bottom-right corner is very bright — keep key subject details clear of YouTube’s duration timestamp badge.',
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      `Strong tonal contrast (${contrastScore}/100) and clean small-screen readability. Best text pairing: ${bestOverlayColor}.`,
    );
  }

  return {
    meanLuminance: Math.round(meanLuminance),
    contrastScore,
    clutterScore,
    bottomRightLuminance: Math.round(bottomRightLuminance),
    bestOverlayColor,
    estimatedContrastRatio,
    wcagLargeTextPass,
    mobileLegibilityScore,
    verdictLabel,
    recommendations,
  };
}
