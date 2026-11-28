import type { BoundingBox } from '../types/school';

export interface NormalizedPoint {
  x: number; // 0..1
  y: number; // 0..1
}

export interface ImageProcessingOptions {
  autoBoundary: boolean;
  perspectiveCorners: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint] | null;
  autoDeskew: boolean;
  manualSkewDeg: number; // -15..15
  rotationDeg: number; // 0, 90, 180, 270
  shadowRemoval: boolean;
  contrast: number; // 80..220 (100 = neutral)
  brightness: number; // 70..140 (100 = neutral)
  denoise: boolean;
  sharpen: number; // 0..100
  grayscale: boolean;
  maxDimension?: number;
}

export const DEFAULT_PROCESSING_OPTIONS: ImageProcessingOptions = {
  autoBoundary: true,
  perspectiveCorners: null,
  autoDeskew: true,
  manualSkewDeg: 0,
  rotationDeg: 0,
  shadowRemoval: true,
  contrast: 128,
  brightness: 104,
  denoise: true,
  sharpen: 35,
  grayscale: false,
  maxDimension: 2200,
};

export interface PreprocessResult {
  originalDataUrl: string;
  processedDataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  detectedCorners: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint];
  appliedSkewDeg: number;
  processingNotes: string[];
}

export interface SandboxRosterStudent {
  id: string;
  admissionNumber: string;
  fullName: string;
  nameWithInitials?: string;
  grade: string;
  className: string;
}

export interface SandboxSampleDocument {
  fileName: string;
  mimeType: string;
  dataUrl: string;
  grade: string;
  className: string;
  subject: string;
  examTitle: string;
  term: string;
  academicYear: string;
  maxMarks: number;
  sandboxRoster: SandboxRosterStudent[];
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for preprocessing.'));
    img.src = src;
  });
}

function fullFrameCorners(): [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint] {
  return [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
}

function isFullFrame(
  corners: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint]
): boolean {
  const def = fullFrameCorners();
  return corners.every(
    (p, idx) => Math.abs(p.x - def[idx].x) < 0.015 && Math.abs(p.y - def[idx].y) < 0.015
  );
}

/**
 * Automatic document boundary detection:
 * Finds bright paper sheet region against a darker table/desk border when present.
 */
export function detectDocumentCornersFromCanvas(
  sourceCanvas: HTMLCanvasElement
): [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint] {
  const probeW = Math.min(280, sourceCanvas.width);
  const scale = probeW / sourceCanvas.width;
  const probeH = Math.max(40, Math.round(sourceCanvas.height * scale));

  const probe = document.createElement('canvas');
  probe.width = probeW;
  probe.height = probeH;
  const ctx = probe.getContext('2d');
  if (!ctx) return fullFrameCorners();

  ctx.drawImage(sourceCanvas, 0, 0, probeW, probeH);
  const imgData = ctx.getImageData(0, 0, probeW, probeH);
  const d = imgData.data;

  // Estimate border brightness (outer 4% margin) to tell if paper is framed on dark background
  let borderSum = 0;
  let borderCount = 0;
  const marginX = Math.max(2, Math.floor(probeW * 0.04));
  const marginY = Math.max(2, Math.floor(probeH * 0.04));
  for (let y = 0; y < probeH; y++) {
    for (let x = 0; x < probeW; x++) {
      if (x < marginX || x >= probeW - marginX || y < marginY || y >= probeH - marginY) {
        const idx = (y * probeW + x) * 4;
        const lum = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
        borderSum += lum;
        borderCount++;
      }
    }
  }
  const borderAvg = borderCount > 0 ? borderSum / borderCount : 200;

  // Center brightness
  let centerSum = 0;
  let centerCount = 0;
  for (let y = Math.floor(probeH * 0.25); y < Math.floor(probeH * 0.75); y++) {
    for (let x = Math.floor(probeW * 0.25); x < Math.floor(probeW * 0.75); x++) {
      const idx = (y * probeW + x) * 4;
      const lum = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
      centerSum += lum;
      centerCount++;
    }
  }
  const centerAvg = centerCount > 0 ? centerSum / centerCount : 220;

  // Only crop inward if there is a noticeably darker surrounding surface
  if (centerAvg - borderAvg < 28) {
    return fullFrameCorners();
  }

  const threshold = borderAvg + (centerAvg - borderAvg) * 0.42;

  // Find extreme paper points (TL = min(x+y), TR = max(x-y), BR = max(x+y), BL = min(x-y))
  let tlScore = Infinity;
  let trScore = -Infinity;
  let brScore = -Infinity;
  let blScore = Infinity;

  let tl = { x: 0, y: 0 };
  let tr = { x: probeW - 1, y: 0 };
  let br = { x: probeW - 1, y: probeH - 1 };
  let bl = { x: 0, y: probeH - 1 };
  let paperPixels = 0;

  for (let y = 1; y < probeH - 1; y++) {
    for (let x = 1; x < probeW - 1; x++) {
      const idx = (y * probeW + x) * 4;
      const lum = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
      if (lum >= threshold) {
        paperPixels++;
        const sum = x + y;
        const diff = x - y;
        if (sum < tlScore) {
          tlScore = sum;
          tl = { x, y };
        }
        if (diff > trScore) {
          trScore = diff;
          tr = { x, y };
        }
        if (sum > brScore) {
          brScore = sum;
          br = { x, y };
        }
        if (diff < blScore) {
          blScore = diff;
          bl = { x, y };
        }
      }
    }
  }

  const areaFrac = paperPixels / (probeW * probeH);
  if (areaFrac < 0.2 || areaFrac > 0.96) {
    return fullFrameCorners();
  }

  const clampPt = (p: { x: number; y: number }): NormalizedPoint => ({
    x: Math.max(0, Math.min(1, p.x / (probeW - 1))),
    y: Math.max(0, Math.min(1, p.y / (probeH - 1))),
  });

  const quad: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint] = [
    clampPt(tl),
    clampPt(tr),
    clampPt(br),
    clampPt(bl),
  ];

  // Validate reasonable non-degenerate quad width/height
  const topW = Math.hypot(quad[1].x - quad[0].x, quad[1].y - quad[0].y);
  const botW = Math.hypot(quad[2].x - quad[3].x, quad[2].y - quad[3].y);
  const leftH = Math.hypot(quad[3].x - quad[0].x, quad[3].y - quad[0].y);
  const rightH = Math.hypot(quad[2].x - quad[1].x, quad[2].y - quad[1].y);

  if (topW < 0.35 || botW < 0.35 || leftH < 0.35 || rightH < 0.35) {
    return fullFrameCorners();
  }
  return quad;
}

/**
 * Solves 8x8 linear system for projective homography H mapping (dx, dy) -> (sx, sy)
 */
function solveHomography(
  dstPts: Array<{ x: number; y: number }>,
  srcPts: Array<{ x: number; y: number }>
): number[] | null {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const x = dstPts[i].x;
    const y = dstPts[i].y;
    const u = srcPts[i].x;
    const v = srcPts[i].y;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(A[r][col]) > Math.abs(A[maxRow][col])) maxRow = r;
    }
    if (Math.abs(A[maxRow][col]) < 1e-10) return null;
    [A[col], A[maxRow]] = [A[maxRow], A[col]];
    [b[col], b[maxRow]] = [b[maxRow], b[col]];

    const pivot = A[col][col];
    for (let c = col; c < n; c++) A[col][c] /= pivot;
    b[col] /= pivot;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = A[r][col];
      for (let c = col; c < n; c++) A[r][c] -= factor * A[col][c];
      b[r] -= factor * b[col];
    }
  }

  return [...b, 1];
}

function warpPerspective(
  srcCanvas: HTMLCanvasElement,
  corners: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint]
): HTMLCanvasElement {
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;
  const srcPts = corners.map((p) => ({ x: p.x * (sw - 1), y: p.y * (sh - 1) }));

  const topW = Math.hypot(srcPts[1].x - srcPts[0].x, srcPts[1].y - srcPts[0].y);
  const botW = Math.hypot(srcPts[2].x - srcPts[3].x, srcPts[2].y - srcPts[3].y);
  const leftH = Math.hypot(srcPts[3].x - srcPts[0].x, srcPts[3].y - srcPts[0].y);
  const rightH = Math.hypot(srcPts[2].x - srcPts[1].x, srcPts[2].y - srcPts[1].y);

  const outW = Math.max(64, Math.round(Math.max(topW, botW)));
  const outH = Math.max(64, Math.round(Math.max(leftH, rightH)));

  const dstPts = [
    { x: 0, y: 0 },
    { x: outW - 1, y: 0 },
    { x: outW - 1, y: outH - 1 },
    { x: 0, y: outH - 1 },
  ];

  const H = solveHomography(dstPts, srcPts);
  if (!H) return srcCanvas;

  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) return srcCanvas;
  const srcImg = srcCtx.getImageData(0, 0, sw, sh).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return srcCanvas;
  const outImg = outCtx.createImageData(outW, outH);
  const dst = outImg.data;

  const [h0, h1, h2, h3, h4, h5, h6, h7] = H;

  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const denom = h6 * x + h7 * y + 1;
      const sx = (h0 * x + h1 * y + h2) / denom;
      const sy = (h3 * x + h4 * y + h5) / denom;

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const outIdx = (y * outW + x) * 4;

      if (x0 < 0 || x0 >= sw - 1 || y0 < 0 || y0 >= sh - 1) {
        dst[outIdx] = 255;
        dst[outIdx + 1] = 255;
        dst[outIdx + 2] = 255;
        dst[outIdx + 3] = 255;
        continue;
      }

      const fx = sx - x0;
      const fy = sy - y0;
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;

      dst[outIdx] = srcImg[i00] * w00 + srcImg[i10] * w10 + srcImg[i01] * w01 + srcImg[i11] * w11;
      dst[outIdx + 1] =
        srcImg[i00 + 1] * w00 + srcImg[i10 + 1] * w10 + srcImg[i01 + 1] * w01 + srcImg[i11 + 1] * w11;
      dst[outIdx + 2] =
        srcImg[i00 + 2] * w00 + srcImg[i10 + 2] * w10 + srcImg[i01 + 2] * w01 + srcImg[i11 + 2] * w11;
      dst[outIdx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Estimates document text-line skew angle (-10°..+10°) via horizontal projection variance.
 */
export function estimateSkewAngle(canvas: HTMLCanvasElement): number {
  const probeW = Math.min(340, canvas.width);
  const scale = probeW / canvas.width;
  const probeH = Math.max(40, Math.round(canvas.height * scale));

  const probe = document.createElement('canvas');
  probe.width = probeW;
  probe.height = probeH;
  const ctx = probe.getContext('2d');
  if (!ctx) return 0;

  ctx.drawImage(canvas, 0, 0, probeW, probeH);
  const d = ctx.getImageData(0, 0, probeW, probeH).data;

  // Build dark-ink mask points
  const inkPts: Array<{ x: number; y: number }> = [];
  const cx = probeW / 2;
  const cy = probeH / 2;
  for (let y = 4; y < probeH - 4; y += 2) {
    for (let x = 4; x < probeW - 4; x += 2) {
      const idx = (y * probeW + x) * 4;
      const lum = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
      if (lum < 155) {
        inkPts.push({ x: x - cx, y: y - cy });
      }
    }
  }

  if (inkPts.length < 40) return 0;

  let bestAngle = 0;
  let bestVariance = -1;

  for (let deg = -8; deg <= 8; deg += 0.5) {
    const rad = (deg * Math.PI) / 180;
    const sin = Math.sin(rad);
    const cos = Math.cos(rad);
    const bins = new Float32Array(probeH);

    for (let i = 0; i < inkPts.length; i++) {
      const ry = Math.round(inkPts[i].x * sin + inkPts[i].y * cos + cy);
      if (ry >= 0 && ry < probeH) {
        bins[ry]++;
      }
    }

    let sumSq = 0;
    for (let b = 0; b < probeH; b++) {
      sumSq += bins[b] * bins[b];
    }
    if (sumSq > bestVariance) {
      bestVariance = sumSq;
      bestAngle = deg;
    }
  }

  return Math.abs(bestAngle) < 0.6 ? 0 : bestAngle;
}

function rotateCanvas(srcCanvas: HTMLCanvasElement, angleDeg: number): HTMLCanvasElement {
  if (Math.abs(angleDeg) < 0.05) return srcCanvas;
  const rad = (angleDeg * Math.PI) / 180;
  const sin = Math.abs(Math.sin(rad));
  const cos = Math.abs(Math.cos(rad));
  const w = srcCanvas.width;
  const h = srcCanvas.height;

  // For orthogonal 90/180/270 resize canvas cleanly; for small deskew preserve dimensions to avoid black borders
  const isRightAngle = Math.abs(angleDeg % 90) < 0.01;
  const outW = isRightAngle ? Math.round(w * cos + h * sin) : w;
  const outH = isRightAngle ? Math.round(w * sin + h * cos) : h;

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d');
  if (!ctx) return srcCanvas;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(rad);
  ctx.drawImage(srcCanvas, -w / 2, -h / 2);
  return out;
}

/**
 * Removes uneven phone shadows and normalizes paper background illumination
 * by estimating local background light field on a blurred/dilated low-res grid.
 */
function applyShadowAndToneCorrection(
  canvas: HTMLCanvasElement,
  opts: ImageProcessingOptions
): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;

  // 1) Shadow / paper illumination correction
  let bgField: Uint8ClampedArray | null = null;
  let bgW = 0;
  let bgH = 0;

  if (opts.shadowRemoval) {
    bgW = Math.max(16, Math.round(w / 24));
    bgH = Math.max(16, Math.round(h / 24));
    const small = document.createElement('canvas');
    small.width = bgW;
    small.height = bgH;
    const sCtx = small.getContext('2d');
    if (sCtx) {
      // Smooth local white paper estimate using blurred downsample
      sCtx.filter = 'blur(3px)';
      sCtx.drawImage(canvas, 0, 0, bgW, bgH);
      const rawBg = sCtx.getImageData(0, 0, bgW, bgH).data;
      // Local 3x3 max dilation on the tiny grid so dark ink lines don't pull background estimate down
      bgField = new Uint8ClampedArray(bgW * bgH * 3);
      for (let by = 0; by < bgH; by++) {
        for (let bx = 0; bx < bgW; bx++) {
          let maxR = 80;
          let maxG = 80;
          let maxB = 80;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const nx = Math.max(0, Math.min(bgW - 1, bx + dx));
              const ny = Math.max(0, Math.min(bgH - 1, by + dy));
              const si = (ny * bgW + nx) * 4;
              if (rawBg[si] > maxR) maxR = rawBg[si];
              if (rawBg[si + 1] > maxG) maxG = rawBg[si + 1];
              if (rawBg[si + 2] > maxB) maxB = rawBg[si + 2];
            }
          }
          const bi = (by * bgW + bx) * 3;
          bgField[bi] = maxR;
          bgField[bi + 1] = maxG;
          bgField[bi + 2] = maxB;
        }
      }
    }
  }

  const contrastFactor = opts.contrast / 100;
  const brightnessOffset = (opts.brightness - 100) * 1.4;

  for (let y = 0; y < h; y++) {
    const fy = bgField ? (y / h) * (bgH - 1) : 0;
    const y0 = Math.floor(fy);
    const y1 = Math.min(bgH - 1, y0 + 1);
    const wy = fy - y0;

    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      let r = data[idx];
      let g = data[idx + 1];
      let b = data[idx + 2];

      if (bgField) {
        const fx = (x / w) * (bgW - 1);
        const x0 = Math.floor(fx);
        const x1 = Math.min(bgW - 1, x0 + 1);
        const wx = fx - x0;

        const i00 = (y0 * bgW + x0) * 3;
        const i10 = (y0 * bgW + x1) * 3;
        const i01 = (y1 * bgW + x0) * 3;
        const i11 = (y1 * bgW + x1) * 3;

        const bgR =
          bgField[i00] * (1 - wx) * (1 - wy) +
          bgField[i10] * wx * (1 - wy) +
          bgField[i01] * (1 - wx) * wy +
          bgField[i11] * wx * wy;
        const bgG =
          bgField[i00 + 1] * (1 - wx) * (1 - wy) +
          bgField[i10 + 1] * wx * (1 - wy) +
          bgField[i01 + 1] * (1 - wx) * wy +
          bgField[i11 + 1] * wx * wy;
        const bgB =
          bgField[i00 + 2] * (1 - wx) * (1 - wy) +
          bgField[i10 + 2] * wx * (1 - wy) +
          bgField[i01 + 2] * (1 - wx) * wy +
          bgField[i11 + 2] * wx * wy;

        r = Math.min(255, (r * 246) / Math.max(60, bgR));
        g = Math.min(255, (g * 246) / Math.max(60, bgG));
        b = Math.min(255, (b * 246) / Math.max(60, bgB));
      }

      if (opts.grayscale) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        r = lum;
        g = lum;
        b = lum;
      }

      r = (r - 128) * contrastFactor + 128 + brightnessOffset;
      g = (g - 128) * contrastFactor + 128 + brightnessOffset;
      b = (b - 128) * contrastFactor + 128 + brightnessOffset;

      data[idx] = r < 0 ? 0 : r > 255 ? 255 : r;
      data[idx + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
      data[idx + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
    }
  }

  // 2) Light despeckle / noise reduction (gentle 3x3 smoothing on near-paper pixels)
  if (opts.denoise) {
    const copy = new Uint8ClampedArray(data);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = (y * w + x) * 4;
        const cLum = 0.299 * copy[idx] + 0.587 * copy[idx + 1] + 0.114 * copy[idx + 2];
        // Only smooth high-frequency paper grain, preserve sharp dark ink strokes
        if (cLum > 165) {
          const up = ((y - 1) * w + x) * 4;
          const dn = ((y + 1) * w + x) * 4;
          const lf = (y * w + (x - 1)) * 4;
          const rt = (y * w + (x + 1)) * 4;
          data[idx] = (copy[idx] * 2 + copy[up] + copy[dn] + copy[lf] + copy[rt]) / 6;
          data[idx + 1] =
            (copy[idx + 1] * 2 + copy[up + 1] + copy[dn + 1] + copy[lf + 1] + copy[rt + 1]) / 6;
          data[idx + 2] =
            (copy[idx + 2] * 2 + copy[up + 2] + copy[dn + 2] + copy[lf + 2] + copy[rt + 2]) / 6;
        }
      }
    }
  }

  // 3) Unsharp-mask text sharpening
  if (opts.sharpen > 0) {
    const amount = (opts.sharpen / 100) * 0.85;
    const copy = new Uint8ClampedArray(data);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = (y * w + x) * 4;
        const up = ((y - 1) * w + x) * 4;
        const dn = ((y + 1) * w + x) * 4;
        const lf = (y * w + (x - 1)) * 4;
        const rt = (y * w + (x + 1)) * 4;
        for (let c = 0; c < 3; c++) {
          const avg = (copy[up + c] + copy[dn + c] + copy[lf + c] + copy[rt + c]) * 0.25;
          const sharp = copy[idx + c] + amount * (copy[idx + c] - avg);
          data[idx + c] = sharp < 0 ? 0 : sharp > 255 ? 255 : sharp;
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0);
}

/**
 * Full non-destructive document preprocessing pipeline.
 * Always keeps originalDataUrl untouched and produces a clean high-res processedDataUrl.
 */
export async function preprocessDocumentImage(
  originalDataUrl: string,
  mimeType: string,
  options: ImageProcessingOptions
): Promise<PreprocessResult> {
  if (mimeType === 'application/pdf' || !originalDataUrl) {
    return {
      originalDataUrl,
      processedDataUrl: originalDataUrl,
      mimeType,
      width: 0,
      height: 0,
      detectedCorners: fullFrameCorners(),
      appliedSkewDeg: 0,
      processingNotes: ['PDF passed through directly at full fidelity'],
    };
  }

  const img = await loadImage(originalDataUrl);
  const maxDim = options.maxDimension || 2200;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const baseW = Math.max(1, Math.round(img.width * scale));
  const baseH = Math.max(1, Math.round(img.height * scale));

  let working = document.createElement('canvas');
  working.width = baseW;
  working.height = baseH;
  const wCtx = working.getContext('2d');
  if (!wCtx) {
    return {
      originalDataUrl,
      processedDataUrl: originalDataUrl,
      mimeType,
      width: img.width,
      height: img.height,
      detectedCorners: fullFrameCorners(),
      appliedSkewDeg: 0,
      processingNotes: ['Canvas unavailable; used original image'],
    };
  }
  wCtx.drawImage(img, 0, 0, baseW, baseH);

  const notes: string[] = [];

  // 1. Coarse orthogonal rotation
  if (options.rotationDeg && options.rotationDeg % 360 !== 0) {
    working = rotateCanvas(working, options.rotationDeg);
    notes.push(`Rotated ${options.rotationDeg}°`);
  }

  // 2. Auto boundary detection + 4-corner perspective correction
  const detectedCorners = detectDocumentCornersFromCanvas(working);
  const cornersToUse = options.perspectiveCorners
    ? options.perspectiveCorners
    : options.autoBoundary
    ? detectedCorners
    : fullFrameCorners();

  if (!isFullFrame(cornersToUse)) {
    working = warpPerspective(working, cornersToUse);
    notes.push(options.perspectiveCorners ? 'Applied manual 4-corner perspective crop' : 'Auto-detected document boundary & perspective-corrected');
  }

  // 3. Auto-deskew + manual fine deskew
  let appliedSkewDeg = options.manualSkewDeg || 0;
  if (options.autoDeskew) {
    const autoDeg = estimateSkewAngle(working);
    if (Math.abs(autoDeg) >= 0.6) {
      appliedSkewDeg += autoDeg;
      notes.push(`Auto-deskewed ${autoDeg > 0 ? '+' : ''}${autoDeg.toFixed(1)}°`);
    }
  }
  if (Math.abs(appliedSkewDeg) >= 0.4) {
    working = rotateCanvas(working, appliedSkewDeg);
  }

  // 4. Shadow removal, paper background normalization, denoise, contrast & sharpening
  applyShadowAndToneCorrection(working, options);
  if (options.shadowRemoval) notes.push('Shadow & paper background corrected');
  if (options.sharpen > 0) notes.push('Text sharpness enhanced');

  return {
    originalDataUrl,
    processedDataUrl: working.toDataURL('image/jpeg', 0.92),
    mimeType: 'image/jpeg',
    width: working.width,
    height: working.height,
    detectedCorners,
    appliedSkewDeg: Number(appliedSkewDeg.toFixed(1)),
    processingNotes: notes,
  };
}

/**
 * Crops a single row strip from a document image using a 0..1000 normalized bounding box.
 */
export async function cropRowFromImage(
  imageUrl: string,
  bbox: BoundingBox | null | undefined,
  paddingY = 22,
  paddingX = 18
): Promise<string> {
  if (!imageUrl || !bbox || bbox.width <= 0 || bbox.height <= 0) return '';
  try {
    const img = await loadImage(imageUrl);
    const sx = Math.max(0, Math.floor(((bbox.x - paddingX) / 1000) * img.width));
    const sy = Math.max(0, Math.floor(((bbox.y - paddingY) / 1000) * img.height));
    const ex = Math.min(img.width, Math.ceil(((bbox.x + bbox.width + paddingX) / 1000) * img.width));
    const ey = Math.min(img.height, Math.ceil(((bbox.y + bbox.height + paddingY) / 1000) * img.height));
    const cw = Math.max(20, ex - sx);
    const ch = Math.max(16, ey - sy);

    // Upscale tiny crops slightly so Gemini/teachers see maximum stroke clarity
    const scale = Math.min(2.2, Math.max(1, 900 / cw));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(cw * scale);
    canvas.height = Math.round(ch * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(img, sx, sy, cw, ch, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.94);
  } catch {
    return '';
  }
}

/**
 * Generates a realistic tilted, shadowed, ruled mobile-photo handwritten marksheet
 * in an isolated sandbox (Grade 11 / 11 A) with corrections, overwrites, circled marks,
 * dashes/dashes-separated rows, and a blank mark so the entire pipeline can be tested
 * without touching permanent Firestore school collections.
 */
export function generateSampleHandwrittenSheet(): SandboxSampleDocument {
  const w = 1280;
  const h = 1600;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark wooden desk border around photographed paper
  ctx.fillStyle = '#3b2920';
  ctx.fillRect(0, 0, w, h);

  // Subtle desk grain
  ctx.strokeStyle = 'rgba(20,12,8,0.22)';
  ctx.lineWidth = 3;
  for (let y = 0; y < h; y += 26) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + 12);
    ctx.stroke();
  }

  ctx.save();
  // Tilt paper slightly (-2.4 deg) to simulate mobile phone capture
  ctx.translate(w / 2, h / 2);
  ctx.rotate((-2.4 * Math.PI) / 180);
  ctx.translate(-w / 2, -h / 2);

  // Paper rectangle inside desk border
  const px = 75;
  const py = 75;
  const pw = w - 150;
  const ph = h - 150;

  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#f8f5ec';
  ctx.fillRect(px, py, pw, ph);
  ctx.shadowBlur = 0;

  // Notebook ruled horizontal lines
  ctx.strokeStyle = '#b9d1ea';
  ctx.lineWidth = 2;
  for (let y = py + 230; y < py + ph - 50; y += 92) {
    ctx.beginPath();
    ctx.moveTo(px + 20, y);
    ctx.lineTo(px + pw - 20, y);
    ctx.stroke();
  }
  // Pink left margin line
  ctx.strokeStyle = '#df8d96';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(px + 105, py + 20);
  ctx.lineTo(px + 105, py + ph - 20);
  ctx.stroke();

  // Handwritten header (dark blue ballpoint ink)
  ctx.fillStyle = '#152d6e';
  ctx.font = 'bold 34px "Comic Sans MS", "Bradley Hand", cursive, sans-serif';
  ctx.fillText('AL-FURKHAN MUSLIM MAHA VIDYALAYA', px + 130, py + 76);

  ctx.font = 'bold 28px "Comic Sans MS", cursive, sans-serif';
  ctx.fillText('CLASS: 11 A    |    SUBJECT: MATHEMATICS', px + 130, py + 128);
  ctx.fillStyle = '#1c2430';
  ctx.font = '25px "Comic Sans MS", cursive, sans-serif';
  ctx.fillText('2ND TERM TEST - 2026        MAX MARKS: 100', px + 130, py + 174);

  // Column header
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 24px "Comic Sans MS", cursive, sans-serif';
  ctx.fillText('No.', px + 40, py + 220);
  ctx.fillText('Adm No.   -   Student Name', px + 130, py + 220);
  ctx.fillText('Marks', px + 885, py + 220);

  const sampleRows: Array<{
    no: string;
    adm: string;
    name: string;
    mark: string;
    crossedOut?: string;
    circled?: boolean;
    ink: string;
    jitterY: number;
  }> = [
    { no: '1', adm: '5805', name: 'A.R.M. Ashraf', mark: '50', ink: '#142f75', jitterY: -3 },
    {
      no: '2',
      adm: '5806',
      name: 'M.N. Rifham',
      mark: '78',
      crossedOut: '73',
      ink: '#17202e',
      jitterY: 2,
    },
    {
      no: '3',
      adm: '5807',
      name: 'M.I. Lukman',
      mark: '64',
      circled: true,
      ink: '#142f75',
      jitterY: -2,
    },
    { no: '4', adm: '5808', name: 'M.S. Sinan', mark: 'AB', ink: '#17202e', jitterY: 4 },
    { no: '5', adm: '5809', name: 'F.N. Zainab', mark: '91', ink: '#142f75', jitterY: -1 },
    { no: '6', adm: '5810', name: 'M.F. Hamza', mark: '', ink: '#17202e', jitterY: 2 },
    { no: '7', adm: '5811', name: 'A.L. Rifai', mark: '47', ink: '#142f75', jitterY: -3 },
    { no: '8', adm: '5812', name: 'M.A. Thaha', mark: '82', ink: '#17202e', jitterY: 1 },
  ];

  sampleRows.forEach((row, idx) => {
    const baselineY = py + 314 + idx * 92 + row.jitterY;
    ctx.fillStyle = row.ink;
    ctx.font = '27px "Comic Sans MS", "Bradley Hand", cursive, sans-serif';
    ctx.fillText(row.no + '.', px + 46, baselineY);
    ctx.fillText(`${row.adm}  -  ${row.name}`, px + 130, baselineY);

    if (row.crossedOut) {
      // Crossed-out previous number beside new mark
      ctx.fillStyle = '#334155';
      ctx.fillText(row.crossedOut, px + 835, baselineY);
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px + 830, baselineY - 6);
      ctx.lineTo(px + 882, baselineY - 14);
      ctx.stroke();
    }

    if (row.mark) {
      ctx.fillStyle = row.ink;
      ctx.font = 'bold 31px "Comic Sans MS", cursive, sans-serif';
      ctx.fillText(row.mark, px + 905, baselineY);
      if (row.mark === '47') {
        // Horizontal European crossbar on 7
        ctx.strokeStyle = row.ink;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(px + 926, baselineY - 12);
        ctx.lineTo(px + 944, baselineY - 12);
        ctx.stroke();
      }
      if (row.circled) {
        ctx.strokeStyle = '#142f75';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(px + 925, baselineY - 10, 32, 20, -0.1, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  });

  // Diagonal phone hand shadow across lower-right corner
  const grad = ctx.createLinearGradient(w * 0.45, h * 0.45, w, h);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.65, 'rgba(20,18,16,0.18)');
  grad.addColorStop(1, 'rgba(15,12,10,0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, pw, ph);

  ctx.restore();

  const sandboxRoster: SandboxRosterStudent[] = [
    { id: 'sb_5805', admissionNumber: '5805', fullName: 'A.R.M. Ashraf', nameWithInitials: 'Ashraf', grade: 'Grade 11', className: '11 A' },
    { id: 'sb_5806', admissionNumber: '5806', fullName: 'M.N. Rifham', nameWithInitials: 'Rifham', grade: 'Grade 11', className: '11 A' },
    { id: 'sb_5807', admissionNumber: '5807', fullName: 'M.I. Lukman', nameWithInitials: 'Lukman', grade: 'Grade 11', className: '11 A' },
    { id: 'sb_5808', admissionNumber: '5808', fullName: 'M.S. Sinan', nameWithInitials: 'Sinan', grade: 'Grade 11', className: '11 A' },
    { id: 'sb_5809', admissionNumber: '5809', fullName: 'F.N. Zainab', nameWithInitials: 'Zainab', grade: 'Grade 11', className: '11 A' },
    { id: 'sb_5810', admissionNumber: '5810', fullName: 'M.F. Hamza', nameWithInitials: 'Hamza', grade: 'Grade 11', className: '11 A' },
    { id: 'sb_5811', admissionNumber: '5811', fullName: 'A.L. Rifai', nameWithInitials: 'Rifai', grade: 'Grade 11', className: '11 A' },
    { id: 'sb_5812', admissionNumber: '5812', fullName: 'M.A. Thaha', nameWithInitials: 'Thaha', grade: 'Grade 11', className: '11 A' },
  ];

  return {
    fileName: 'Sample_11A_Handwritten_Maths_MobilePhoto.jpg',
    mimeType: 'image/jpeg',
    dataUrl: canvas.toDataURL('image/jpeg', 0.92),
    grade: 'Grade 11',
    className: '11 A',
    subject: 'Mathematics',
    examTitle: '2nd Term Mathematics Test (Sandbox)',
    term: 'Term 2',
    academicYear: '2026',
    maxMarks: 100,
    sandboxRoster,
  };
}
