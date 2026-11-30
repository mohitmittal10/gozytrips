/**
 * @fileOverview Deterministic CPU-only image processing module for Wanderlabs.
 *
 * Uses open-source `sharp` (with safe fallback) on resized thumbnails to compute:
 * 1. Animated image detection
 * 2. 64-bit perceptual difference hash (dHash) & Hamming distance for duplicate detection
 * 3. Resolution score (0..4)
 * 4. Sharpness via variance of discrete 3x3 Laplacian (0..3)
 * 5. Exposure quality via luminance distribution & clipping ratios (0..2)
 * 6. Artifact / JPEG 8x8 blockiness & entropy integrity check (0..1)
 *
 * Strictly zero AI, zero embeddings, zero visual-semantic claims.
 */

import { DEFAULT_ENGINE_CONFIG, type WikimediaEngineConfig } from './config';
import type { ImageQualityMetrics } from './types';

type SharpFn = typeof import('sharp');

let cachedSharp: SharpFn | null | undefined = undefined;

async function getSharp(): Promise<SharpFn | null> {
  if (cachedSharp !== undefined) return cachedSharp;
  try {
    const mod = await import('sharp');
    cachedSharp = (mod.default || mod) as SharpFn;
    return cachedSharp;
  } catch {
    cachedSharp = null;
    return null;
  }
}

/**
 * Computes Hamming distance between two 16-character hex 64-bit dHashes.
 */
export function hammingDistanceHex64(hashA: string, hashB: string): number {
  if (!hashA || !hashB || hashA.length !== hashB.length) return 64;
  let dist = 0;
  for (let i = 0; i < hashA.length; i++) {
    const nibA = parseInt(hashA[i], 16);
    const nibB = parseInt(hashB[i], 16);
    if (Number.isNaN(nibA) || Number.isNaN(nibB)) return 64;
    let x = nibA ^ nibB;
    while (x > 0) {
      dist += x & 1;
      x >>= 1;
    }
  }
  return dist;
}

/**
 * Computes a 64-bit dHash (9x8 grayscale grid -> 8x8 horizontal gradient bits)
 * from a 9x8 raw uint8 grayscale buffer.
 */
export function computeDHashFromGray9x8(pixels: Uint8Array): string {
  if (pixels.length < 72) return '0'.repeat(16);
  let hex = '';
  for (let y = 0; y < 8; y++) {
    let byteVal = 0;
    for (let x = 0; x < 8; x++) {
      const left = pixels[y * 9 + x];
      const right = pixels[y * 9 + x + 1];
      if (left > right) {
        byteVal |= 1 << (7 - x);
      }
    }
    hex += byteVal.toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Computes discrete 3x3 Laplacian variance over a 2D grayscale pixel matrix.
 */
export function computeLaplacianVariance(
  pixels: Uint8Array,
  width: number,
  height: number
): number {
  if (width < 3 || height < 3 || pixels.length < width * height) return 0;

  let count = 0;
  let sum = 0;
  let sumSq = 0;

  for (let y = 1; y < height - 1; y++) {
    const rowOffset = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = rowOffset + x;
      const lap =
        pixels[idx - width] +
        pixels[idx + width] +
        pixels[idx - 1] +
        pixels[idx + 1] -
        4 * pixels[idx];
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }

  if (count === 0) return 0;
  const mean = sum / count;
  return Math.max(0, sumSq / count - mean * mean);
}

/**
 * Computes luminance distribution stats & 8x8 blockiness artifact ratio from a grayscale buffer.
 */
export function analyzeGrayscaleBufferStats(
  pixels: Uint8Array,
  width: number,
  height: number
): {
  laplacianVariance: number;
  meanLuminance: number;
  stdLuminance: number;
  clippedDarkRatio: number;
  clippedBrightRatio: number;
  blockinessRatio: number;
} {
  const n = Math.min(pixels.length, width * height);
  if (n === 0) {
    return {
      laplacianVariance: 0,
      meanLuminance: 0,
      stdLuminance: 0,
      clippedDarkRatio: 1,
      clippedBrightRatio: 0,
      blockinessRatio: 1,
    };
  }

  let sum = 0;
  let sumSq = 0;
  let darkClipped = 0;
  let brightClipped = 0;

  for (let i = 0; i < n; i++) {
    const p = pixels[i];
    sum += p;
    sumSq += p * p;
    if (p <= 6) darkClipped++;
    if (p >= 250) brightClipped++;
  }

  const mean = sum / n;
  const variance = Math.max(0, sumSq / n - mean * mean);
  const std = Math.sqrt(variance);
  const lapVar = computeLaplacianVariance(pixels, width, height);

  // Measure horizontal 8px block boundary step vs intra-block step (JPEG blockiness indicator)
  let boundaryDiffSum = 0;
  let boundaryCount = 0;
  let interiorDiffSum = 0;
  let interiorCount = 0;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 1; x < width; x++) {
      const diff = Math.abs(pixels[row + x] - pixels[row + x - 1]);
      if (x % 8 === 0) {
        boundaryDiffSum += diff;
        boundaryCount++;
      } else {
        interiorDiffSum += diff;
        interiorCount++;
      }
    }
  }

  const avgBoundary = boundaryCount > 0 ? boundaryDiffSum / boundaryCount : 0;
  const avgInterior = interiorCount > 0 ? interiorDiffSum / interiorCount : 1;
  const blockinessRatio = avgInterior > 0.5 ? avgBoundary / avgInterior : 1;

  return {
    laplacianVariance: Number(lapVar.toFixed(2)),
    meanLuminance: Number(mean.toFixed(2)),
    stdLuminance: Number(std.toFixed(2)),
    clippedDarkRatio: Number((darkClipped / n).toFixed(4)),
    clippedBrightRatio: Number((brightClipped / n).toFixed(4)),
    blockinessRatio: Number(blockinessRatio.toFixed(3)),
  };
}

/**
 * Deterministic resolution score out of 4 points.
 * Scales smoothly up to preferredLongerDimension and saturates at saturationLongerDimension.
 */
export function computeResolutionScore(
  width: number,
  height: number,
  config: WikimediaEngineConfig = DEFAULT_ENGINE_CONFIG
): number {
  if (width <= 0 || height <= 0) return 0;
  const longer = Math.max(width, height);
  const shorter = Math.min(width, height);

  // Penalize low-resolution images (< 800px longer side) proportionally
  if (longer < 800) {
    const ratio = Math.max(0, (longer - config.minWidth) / Math.max(1, 800 - config.minWidth));
    return Number((0.8 + ratio * 1.0).toFixed(2));
  }

  if (longer < config.preferredLongerDimension) {
    const ratio =
      (longer - 800) / Math.max(1, config.preferredLongerDimension - 800);
    return Number((1.8 + ratio * 1.4).toFixed(2)); // 1.8 .. 3.2
  }

  const satRatio = Math.min(
    1,
    (longer - config.preferredLongerDimension) /
      Math.max(1, config.saturationLongerDimension - config.preferredLongerDimension)
  );
  const shorterBonus = shorter >= 900 ? 0.2 : 0;
  return Number(Math.min(4, 3.2 + satRatio * 0.6 + shorterBonus).toFixed(2));
}

/**
 * Maps calibrated Laplacian variance on a 256x256 image into [0, 3] sharpness points.
 */
export function scoreSharpness(laplacianVariance: number): number {
  if (laplacianVariance <= 20) return 0.3; // heavily blurred / flat
  if (laplacianVariance <= 60) {
    return Number((0.5 + ((laplacianVariance - 20) / 40) * 1.0).toFixed(2));
  }
  if (laplacianVariance <= 250) {
    return Number((1.5 + ((laplacianVariance - 60) / 190) * 1.2).toFixed(2));
  }
  const extra = Math.min(0.3, ((laplacianVariance - 250) / 400) * 0.3);
  return Number(Math.min(3, 2.7 + extra).toFixed(2));
}

/**
 * Maps luminance distribution stats into [0, 2] exposure points while avoiding false
 * penalties on legitimate night photography or bright snow/glacier landscapes.
 */
export function scoreExposure(
  meanLuminance: number,
  stdLuminance: number,
  clippedDarkRatio: number,
  clippedBrightRatio: number
): { score: number; warnings: string[] } {
  const warnings: string[] = [];

  // Extreme flat / solid image
  if (stdLuminance < 8) {
    warnings.push('Very low tonal contrast');
    return { score: 0.4, warnings };
  }

  let score = 2.0;

  // Severe clipping penalties (only trigger when large areas are completely blown out or crushed)
  if (clippedBrightRatio > 0.35 && stdLuminance < 45) {
    score -= 1.0;
    warnings.push('Severe highlight overexposure');
  } else if (clippedBrightRatio > 0.25) {
    score -= 0.4;
  }

  if (clippedDarkRatio > 0.45 && stdLuminance < 35) {
    score -= 0.9;
    warnings.push('Severe shadow underexposure');
  } else if (clippedDarkRatio > 0.35) {
    score -= 0.35;
  }

  // Legitimate night (low mean, healthy contrast) or snow (high mean, healthy contrast) keep high scores
  if (meanLuminance < 22 && stdLuminance < 22) {
    score -= 0.5;
  } else if (meanLuminance > 235 && stdLuminance < 22) {
    score -= 0.5;
  }

  return { score: Number(Math.max(0, Math.min(2, score)).toFixed(2)), warnings };
}

/**
 * Scores compression / structural integrity out of 1 point.
 */
export function scoreArtifacts(
  blockinessRatio: number,
  stdLuminance: number
): { score: number; warnings: string[] } {
  const warnings: string[] = [];
  if (stdLuminance < 4) {
    warnings.push('Potentially blank or corrupt image frame');
    return { score: 0, warnings };
  }
  if (blockinessRatio > 2.2) {
    warnings.push('Severe JPEG compression blockiness detected');
    return { score: 0.2, warnings };
  }
  if (blockinessRatio > 1.65) {
    return { score: 0.6, warnings };
  }
  return { score: 1.0, warnings };
}

/**
 * Analyzes an image thumbnail buffer using `sharp` on CPU to extract quality metrics,
 * animation state, and 64-bit perceptual dHash.
 */
export async function analyzeImageBuffer(
  buffer: Buffer | null,
  width: number,
  height: number,
  config: WikimediaEngineConfig = DEFAULT_ENGINE_CONFIG
): Promise<ImageQualityMetrics> {
  const resScore = computeResolutionScore(width, height, config);

  if (!buffer || buffer.length === 0) {
    // Fallback when download/pixel analysis is skipped: deterministic resolution score + neutral defaults
    return {
      analyzed: false,
      resolution_score: resScore,
      sharpness_score: 1.5,
      exposure_score: 1.2,
      artifact_score: 0.7,
      total_technical_score: Number((resScore + 1.5 + 1.2 + 0.7).toFixed(2)),
      laplacian_variance: null,
      mean_luminance: null,
      clipped_dark_ratio: null,
      clipped_bright_ratio: null,
      blockiness_ratio: null,
      is_animated: false,
      perceptual_hash: null,
      analysis_warnings: [],
    };
  }

  const sharpLib = await getSharp();
  if (!sharpLib) {
    return {
      analyzed: false,
      resolution_score: resScore,
      sharpness_score: 1.5,
      exposure_score: 1.2,
      artifact_score: 0.7,
      total_technical_score: Number((resScore + 1.5 + 1.2 + 0.7).toFixed(2)),
      laplacian_variance: null,
      mean_luminance: null,
      clipped_dark_ratio: null,
      clipped_bright_ratio: null,
      blockiness_ratio: null,
      is_animated: false,
      perceptual_hash: null,
      analysis_warnings: ['Pixel processor unavailable; scored from dimensions only'],
    };
  }

  try {
    const meta = await sharpLib(buffer, { animated: true }).metadata();
    const isAnimated = Boolean(meta.pages && meta.pages > 1);

    const analysisSize = 256;
    const [grayAnalysis, hashPixels] = await Promise.all([
      sharpLib(buffer)
        .rotate()
        .resize(analysisSize, analysisSize, { fit: 'fill' })
        .greyscale()
        .raw()
        .toBuffer({ resolveWithObject: true }),
      sharpLib(buffer)
        .rotate()
        .resize(9, 8, { fit: 'fill' })
        .greyscale()
        .raw()
        .toBuffer(),
    ]);

    const stats = analyzeGrayscaleBufferStats(
      new Uint8Array(grayAnalysis.data),
      grayAnalysis.info.width,
      grayAnalysis.info.height
    );
    const dHash = computeDHashFromGray9x8(new Uint8Array(hashPixels));

    const sharpness = scoreSharpness(stats.laplacianVariance);
    const exposure = scoreExposure(
      stats.meanLuminance,
      stats.stdLuminance,
      stats.clippedDarkRatio,
      stats.clippedBrightRatio
    );
    const artifacts = scoreArtifacts(stats.blockinessRatio, stats.stdLuminance);

    const total = Number(
      Math.min(10, resScore + sharpness + exposure.score + artifacts.score).toFixed(2)
    );

    return {
      analyzed: true,
      resolution_score: resScore,
      sharpness_score: sharpness,
      exposure_score: exposure.score,
      artifact_score: artifacts.score,
      total_technical_score: total,
      laplacian_variance: stats.laplacianVariance,
      mean_luminance: stats.meanLuminance,
      clipped_dark_ratio: stats.clippedDarkRatio,
      clipped_bright_ratio: stats.clippedBrightRatio,
      blockiness_ratio: stats.blockinessRatio,
      is_animated: isAnimated,
      perceptual_hash: dHash,
      analysis_warnings: [...exposure.warnings, ...artifacts.warnings],
    };
  } catch {
    return {
      analyzed: false,
      resolution_score: resScore,
      sharpness_score: 0,
      exposure_score: 0,
      artifact_score: 0,
      total_technical_score: resScore,
      laplacian_variance: null,
      mean_luminance: null,
      clipped_dark_ratio: null,
      clipped_bright_ratio: null,
      blockiness_ratio: null,
      is_animated: false,
      perceptual_hash: null,
      analysis_warnings: ['Image buffer could not be decoded cleanly'],
    };
  }
}
