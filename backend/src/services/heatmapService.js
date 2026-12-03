/**
 * Generates the heat-map overlay.
 *  - Findings from a specialist CNN carry a class activation map (CAM). For the GAP + linear
 *    heads used by LumenDx models, CAM equals Grad-CAM, so this is a genuine Grad-CAM heat map.
 *  - Findings reported only by the vision LLM carry a bounding region; those are rendered as
 *    confidence-weighted Gaussian attention modulated by local image saliency.
 * The heat is coloured with a jet colour map and blended over the original scan.
 */
const sharp = require('sharp');

const OUTPUT_SIZE = 768;

function jetColor(value) {
  const v = Math.max(0, Math.min(1, value));
  const r = Math.max(0, Math.min(1, 1.5 - Math.abs(4 * v - 3)));
  const g = Math.max(0, Math.min(1, 1.5 - Math.abs(4 * v - 2)));
  const b = Math.max(0, Math.min(1, 1.5 - Math.abs(4 * v - 1)));
  return [r * 255, g * 255, b * 255];
}

async function computeSaliency(buffer, size) {
  const base = sharp(buffer, { failOn: 'none' }).rotate().resize(size, size, { fit: 'inside', withoutEnlargement: false }).grayscale();
  const { data: pixels, info } = await base.clone().raw().toBuffer({ resolveWithObject: true });
  const { data: blurred } = await sharp(pixels, { raw: { width: info.width, height: info.height, channels: 1 } })
    .blur(12)
    .raw()
    .toBuffer({ resolveWithObject: true });

  const saliency = new Float32Array(pixels.length);
  let max = 1;
  for (let i = 0; i < pixels.length; i += 1) {
    saliency[i] = Math.abs(pixels[i] - blurred[i]) + 0.25 * pixels[i];
    if (saliency[i] > max) max = saliency[i];
  }
  for (let i = 0; i < saliency.length; i += 1) saliency[i] /= max;
  return { pixels, saliency, width: info.width, height: info.height };
}

function regionMask(regions, width, height) {
  const mask = new Float32Array(width * height);
  regions.forEach(({ region, confidence }) => {
    const cx = (region.x + region.width / 2) * width;
    const cy = (region.y + region.height / 2) * height;
    const sx = Math.max(8, (region.width * width) / 2.2);
    const sy = Math.max(8, (region.height * height) / 2.2);
    const weight = 0.45 + 0.55 * Math.min(1, (confidence || 50) / 100);
    const x0 = Math.max(0, Math.floor(cx - 3 * sx));
    const x1 = Math.min(width, Math.ceil(cx + 3 * sx));
    const y0 = Math.max(0, Math.floor(cy - 3 * sy));
    const y1 = Math.min(height, Math.ceil(cy + 3 * sy));
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const dx = (x - cx) / sx;
        const dy = (y - cy) / sy;
        const value = weight * Math.exp(-(dx * dx + dy * dy) / 2);
        const i = y * width + x;
        if (value > mask[i]) mask[i] = value;
      }
    }
  });
  return mask;
}

/** Bilinear up-sampling of a low-resolution class activation map to the output size. */
function upsampleCam(cam, width, height) {
  const out = new Float32Array(width * height);
  const { grid, width: gw, height: gh } = cam;
  const e = cam.extent || { x: 0, y: 0, width: 1, height: 1 };
  for (let y = 0; y < height; y += 1) {
    const v = ((y + 0.5) / height - e.y) / e.height; // position inside the area the model saw
    if (v < 0 || v > 1) continue;
    const gy = Math.min(gh - 1, Math.max(0, v * gh - 0.5));
    const y0 = Math.floor(gy);
    const y1 = Math.min(gh - 1, y0 + 1);
    const fy = gy - y0;
    for (let x = 0; x < width; x += 1) {
      const u = ((x + 0.5) / width - e.x) / e.width;
      if (u < 0 || u > 1) continue;
      const gx = Math.min(gw - 1, Math.max(0, u * gw - 0.5));
      const x0 = Math.floor(gx);
      const x1 = Math.min(gw - 1, x0 + 1);
      const fx = gx - x0;
      const top = grid[y0 * gw + x0] * (1 - fx) + grid[y0 * gw + x1] * fx;
      const bottom = grid[y1 * gw + x0] * (1 - fx) + grid[y1 * gw + x1] * fx;
      out[y * width + x] = top * (1 - fy) + bottom * fy;
    }
  }
  return out;
}

async function camMask(findings, width, height) {
  const mask = new Float32Array(width * height);
  findings.forEach((finding) => {
    const weight = 0.45 + 0.55 * Math.min(1, (finding.confidence || 50) / 100);
    const map = upsampleCam(finding.cam, width, height);
    for (let i = 0; i < mask.length; i += 1) {
      const value = map[i] * map[i] * weight; // squaring sharpens the focus like standard Grad-CAM display
      if (value > mask[i]) mask[i] = value;
    }
  });
  // Gaussian smoothing removes the blocky look of the coarse (6x6 / 7x7) activation grid.
  const bytes = Buffer.alloc(mask.length);
  for (let i = 0; i < mask.length; i += 1) bytes[i] = Math.round(Math.min(1, mask[i]) * 255);
  const smoothed = await sharp(bytes, { raw: { width, height, channels: 1 } })
    .blur(Math.max(4, width / 28))
    .extractChannel(0)
    .raw()
    .toBuffer();
  for (let i = 0; i < mask.length; i += 1) mask[i] = smoothed[i] / 255;
  return mask;
}

const isValidRegion = (r) =>
  r && [r.x, r.y, r.width, r.height].every((n) => Number.isFinite(n)) && r.width > 0 && r.height > 0;

/**
 * @param {Buffer} buffer original image
 * @param {Array<{region, confidence}>} findings
 * @returns {Promise<Buffer>} PNG overlay
 */
async function generateHeatmap(buffer, findings = []) {
  const { pixels, saliency, width, height } = await computeSaliency(buffer, OUTPUT_SIZE);
  const camFindings = findings.filter((f) => f.cam?.grid?.length);
  const regionFindings = findings.filter((f) => !f.cam && isValidRegion(f.region));
  const regions = findings.filter((f) => isValidRegion(f.region));

  let mask = null;
  if (camFindings.length || regionFindings.length) {
    mask = camFindings.length ? await camMask(camFindings, width, height) : new Float32Array(width * height);
    if (regionFindings.length) {
      const gaussian = regionMask(regionFindings, width, height);
      for (let i = 0; i < mask.length; i += 1) mask[i] = Math.max(mask[i], gaussian[i] * (0.6 + 0.4 * saliency[i]));
    }
  }

  const output = Buffer.alloc(width * height * 3);
  for (let i = 0; i < pixels.length; i += 1) {
    const heat = mask ? mask[i] : saliency[i] * 0.18;
    const alpha = Math.min(0.62, heat * 0.75);
    const [r, g, b] = jetColor(heat);
    const gray = pixels[i];
    output[i * 3] = gray * (1 - alpha) + r * alpha;
    output[i * 3 + 1] = gray * (1 - alpha) + g * alpha;
    output[i * 3 + 2] = gray * (1 - alpha) + b * alpha;
  }

  // Outline each region with a thin dashed box for clarity.
  regions.forEach(({ region }) => {
    const x0 = Math.round(region.x * width);
    const y0 = Math.round(region.y * height);
    const x1 = Math.min(width - 1, Math.round((region.x + region.width) * width));
    const y1 = Math.min(height - 1, Math.round((region.y + region.height) * height));
    const paint = (x, y) => {
      if (x < 0 || y < 0 || x >= width || y >= height || (x + y) % 8 > 4) return;
      const i = (y * width + x) * 3;
      output[i] = 255;
      output[i + 1] = 255;
      output[i + 2] = 255;
    };
    for (let x = x0; x <= x1; x += 1) {
      paint(x, y0);
      paint(x, y1);
    }
    for (let y = y0; y <= y1; y += 1) {
      paint(x0, y);
      paint(x1, y);
    }
  });

  return sharp(output, { raw: { width, height, channels: 3 } }).png({ compressionLevel: 8 }).toBuffer();
}

module.exports = { generateHeatmap };
