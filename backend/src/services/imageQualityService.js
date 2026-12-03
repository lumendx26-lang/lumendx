const sharp = require('sharp');
const ApiError = require('../utils/ApiError');

// Laplacian variance at which an image of that modality is considered fully sharp.
// Ultrasound has natural speckle, MRI is naturally smoother.
const SHARPNESS_REFERENCE = { xray: 110, ct: 95, mri: 70, ultrasound: 140 };
const MAX_BLUR_PERCENT = 55;

async function loadGrayscale(buffer, maxSize = 512) {
  const { data, info } = await sharp(buffer, { failOn: 'none' })
    .rotate()
    .resize(maxSize, maxSize, { fit: 'inside', withoutEnlargement: true })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { pixels: data, width: info.width, height: info.height };
}

/** Rejects multi-frame / volumetric files - only single 2-D images are allowed. */
async function assertTwoDimensionalImage(buffer) {
  let metadata;
  try {
    metadata = await sharp(buffer, { failOn: 'none' }).metadata();
  } catch {
    throw ApiError.badRequest('The file could not be read as an image');
  }
  if ((metadata.pages || 1) > 1) {
    throw ApiError.badRequest('Multi-frame / 3-D image stacks are not supported. Please upload a single 2-D image.');
  }
  if (!metadata.width || !metadata.height || Math.min(metadata.width, metadata.height) < 64) {
    throw ApiError.badRequest('Image resolution is too small (minimum 64 x 64 pixels)');
  }
  return metadata;
}

/**
 * Variance of the Laplacian measured over the anatomy only. MRI / CT / ultrasound frames
 * contain large black backgrounds that would otherwise make every image look "blurry".
 */
function laplacianVariance(pixels, width, height) {
  const BACKGROUND = 18;
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      if (pixels[i] < BACKGROUND && pixels[i - 1] < BACKGROUND && pixels[i + 1] < BACKGROUND) continue;
      const lap = 4 * pixels[i] - pixels[i - 1] - pixels[i + 1] - pixels[i - width] - pixels[i + width];
      sum += lap;
      sumSq += lap * lap;
      count += 1;
    }
  }
  if (count < 100) return 0;
  const mean = sum / count;
  return sumSq / count - mean * mean;
}

function meanAndStd(pixels) {
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < pixels.length; i += 1) {
    sum += pixels[i];
    sumSq += pixels[i] * pixels[i];
  }
  const mean = sum / pixels.length;
  return { mean, std: Math.sqrt(Math.max(0, sumSq / pixels.length - mean * mean)) };
}

async function assessImageQuality(buffer, modality = 'xray') {
  const { pixels, width, height } = await loadGrayscale(buffer);
  const variance = laplacianVariance(pixels, width, height);
  const { mean, std } = meanAndStd(pixels);
  const reference = SHARPNESS_REFERENCE[modality] || 100;

  const sharpnessScore = Math.round(Math.min(100, (variance / reference) * 100));
  const blurPercent = Math.round(Math.max(0, Math.min(100, 100 - sharpnessScore)));
  const issues = [];
  if (blurPercent > MAX_BLUR_PERCENT) issues.push(`Image is ${blurPercent}% blurry (maximum allowed ${MAX_BLUR_PERCENT}%)`);
  if (mean < 12) issues.push('Image is too dark');
  if (mean > 243) issues.push('Image is overexposed / too bright');
  if (std < 10) issues.push('Image contrast is too low to distinguish structures');

  return {
    blurPercent,
    sharpnessScore,
    brightness: Math.round((mean / 255) * 100),
    contrast: Math.round(Math.min(100, (std / 80) * 100)),
    passed: issues.length === 0,
    issues,
  };
}

module.exports = { assessImageQuality, assertTwoDimensionalImage, loadGrayscale, MAX_BLUR_PERCENT };
