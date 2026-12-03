/**
 * Runs the LumenDx specialist deep-learning models (ONNX) inside Node.js.
 *
 *  - chest_xray        : TorchXRayVision DenseNet-121, 18 thoracic pathologies (pre-trained, peer reviewed)
 *  - brain_mri         : ResNet-18 trained by LumenDx on the Brain Tumor MRI dataset
 *  - breast_ultrasound : ResNet-18 trained by LumenDx on BUSI
 *  - kidney_ct         : ResNet-18 trained by LumenDx on the CT Kidney dataset
 *
 * Each model returns class probabilities and class activation maps (CAM). For these
 * architectures (global-average-pool + linear head) CAM is mathematically equal to Grad-CAM.
 * Models are loaded lazily and cached so memory stays low on free hosting tiers.
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const MODELS_DIR = path.join(__dirname, '..', '..', 'ml-models');
const SEVERITY_WEIGHT = { none: 0, mild: 35, moderate: 60, severe: 85 };

let ort = null;
try {
  // eslint-disable-next-line global-require
  ort = require('onnxruntime-node');
} catch (error) {
  console.warn(`onnxruntime-node unavailable - specialist models disabled: ${error.message}`);
}

const registry = loadRegistry();
const sessions = new Map();

function loadRegistry() {
  if (!fs.existsSync(MODELS_DIR)) return [];
  return fs
    .readdirSync(MODELS_DIR)
    .filter((file) => file.endsWith('.json'))
    .map((file) => JSON.parse(fs.readFileSync(path.join(MODELS_DIR, file), 'utf8')))
    .filter((meta) => fs.existsSync(path.join(MODELS_DIR, meta.file)));
}

function listModels() {
  return registry.map(({ id, name, modality, architecture, dataset, classes, metrics, keywords, version }) => ({
    id,
    name,
    modality,
    version,
    architecture,
    dataset,
    keywords,
    classes: classes.map((c) => c.label),
    metrics: metrics ? { accuracy: metrics.accuracy, macroAuc: metrics.macroAuc, note: metrics.note } : undefined,
  }));
}

// Keep at most this many models in memory (Render free tier has 512 MB RAM).
const MAX_LOADED_MODELS = Number(process.env.MAX_LOADED_MODELS) || 2;

async function getSession(meta) {
  if (sessions.has(meta.id)) {
    const cached = sessions.get(meta.id);
    sessions.delete(meta.id); // re-insert => most recently used
    sessions.set(meta.id, cached);
    return cached;
  }
  while (sessions.size >= MAX_LOADED_MODELS) {
    const [oldestId, oldest] = sessions.entries().next().value;
    sessions.delete(oldestId);
    oldest.then((s) => s.release?.()).catch(() => {});
  }
  const created = ort.InferenceSession.create(path.join(MODELS_DIR, meta.file), {
    intraOpNumThreads: 2,
    graphOptimizationLevel: 'all',
    enableCpuMemArena: false,
  });
  created.catch(() => sessions.delete(meta.id));
  sessions.set(meta.id, created);
  return created;
}

const normaliseText = (values) => values.filter(Boolean).join(' ').toLowerCase();

/**
 * Decides whether a model applies to this image.
 * matched  - body part / notes mention the model's anatomy
 * unknown  - no anatomical hint given (model runs, result confirmed later by the vision LLM)
 * mismatch - hint clearly refers to another body part (model skipped)
 */
function applicability(meta, hints) {
  const text = normaliseText(hints);
  if (!text.trim()) return 'unknown';
  return meta.keywords.some((keyword) => text.includes(keyword)) ? 'matched' : 'mismatch';
}

/**
 * Converts an image to the model's input tensor.
 * Returns the tensor and the `extent` (normalised part of the original image the model saw),
 * which maps activation maps back onto the full image.
 */
async function toTensor(buffer, meta) {
  const size = meta.input.size;
  const centerCrop = meta.input.resize === 'center-crop';
  let extent = { x: 0, y: 0, width: 1, height: 1 };

  if (centerCrop) {
    const info = await sharp(buffer, { failOn: 'none' }).metadata();
    const rotated = (info.orientation || 1) >= 5;
    const w = rotated ? info.height : info.width;
    const h = rotated ? info.width : info.height;
    const side = Math.min(w, h);
    extent = { x: (w - side) / 2 / w, y: (h - side) / 2 / h, width: side / w, height: side / h };
  }

  const { data } = await sharp(buffer, { failOn: 'none' })
    .rotate()
    .grayscale()
    .resize(size, size, centerCrop ? { fit: 'cover', position: 'centre' } : { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  if (meta.input.channels === 1) {
    const [low, high] = meta.input.range;
    const tensor = new Float32Array(size * size);
    for (let i = 0; i < tensor.length; i += 1) tensor[i] = (data[i] / 255) * (high - low) + low;
    return { tensor: new ort.Tensor('float32', tensor, [1, 1, size, size]), extent };
  }
  const plane = size * size;
  const tensor = new Float32Array(3 * plane);
  for (let c = 0; c < 3; c += 1) {
    for (let i = 0; i < plane; i += 1) tensor[c * plane + i] = (data[i] / 255 - meta.input.mean[c]) / meta.input.std[c];
  }
  return { tensor: new ort.Tensor('float32', tensor, [1, 3, size, size]), extent };
}

function extractCam(camTensor, classIndex, extent) {
  const [, , h, w] = camTensor.dims;
  const offset = classIndex * h * w;
  const grid = new Float32Array(h * w);
  let max = 0;
  for (let i = 0; i < grid.length; i += 1) {
    grid[i] = Math.max(0, camTensor.data[offset + i]);
    if (grid[i] > max) max = grid[i];
  }
  if (max > 0) for (let i = 0; i < grid.length; i += 1) grid[i] /= max;
  return { grid: Array.from(grid), width: w, height: h, extent };
}

/** Bounding box (normalised 0-1) of the CAM area above 60% of its peak. */
function camRegion(cam) {
  let x0 = cam.width;
  let y0 = cam.height;
  let x1 = -1;
  let y1 = -1;
  cam.grid.forEach((value, i) => {
    if (value < 0.6) return;
    const x = i % cam.width;
    const y = Math.floor(i / cam.width);
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  });
  if (x1 < 0) return null;
  const e = cam.extent || { x: 0, y: 0, width: 1, height: 1 };
  return {
    x: e.x + (x0 / cam.width) * e.width,
    y: e.y + (y0 / cam.height) * e.height,
    width: ((x1 - x0 + 1) / cam.width) * e.width,
    height: ((y1 - y0 + 1) / cam.height) * e.height,
  };
}

function describeLocation(region, modality) {
  if (!region) return 'Diffuse';
  const cx = region.x + region.width / 2;
  const cy = region.y + region.height / 2;
  const vertical = cy < 0.36 ? 'upper' : cy > 0.64 ? 'lower' : 'mid';
  if (modality === 'xray') {
    // Radiological convention: image left = patient's right.
    const side = cx < 0.42 ? 'Right' : cx > 0.58 ? 'Left' : 'Central / bilateral';
    return `${side} ${vertical} zone (patient orientation)`;
  }
  const horizontal = cx < 0.4 ? 'left' : cx > 0.6 ? 'right' : 'central';
  return `${vertical.charAt(0).toUpperCase() + vertical.slice(1)} ${horizontal} region of the image`;
}

/**
 * @returns {Promise<null | object>} null when no model applies or inference fails
 */
async function predict(buffer, { modality, hints = [] }) {
  if (!ort) return null;
  const meta = registry.find((m) => m.modality === modality);
  if (!meta) return null;
  const fit = applicability(meta, hints);
  if (fit === 'mismatch') return null;

  try {
    const session = await getSession(meta);
    const { tensor, extent } = await toTensor(buffer, meta);
    const outputs = await session.run({ image: tensor });
    const probabilities = Array.from(outputs.probabilities.data);
    const cams = outputs.cams;

    const predictions = meta.classes
      .map((cls, position) => {
        const index = cls.index ?? position;
        return { ...cls, index, probability: probabilities[index] };
      })
      .sort((a, b) => b.probability - a.probability);

    let positives;
    if (meta.output.type === 'softmax') {
      const top = predictions[0];
      positives = top.normal ? [] : predictions.filter((p) => !p.normal && p.probability >= 0.35);
    } else {
      positives = predictions.filter((p) => p.probability >= (meta.output.threshold ?? 0.5));
    }

    const findings = positives.slice(0, 4).map((p) => {
      const cam = extractCam(cams, p.index, extent);
      const region = camRegion(cam);
      return {
        name: p.label,
        confidence: Math.round(p.probability * 100),
        severity: p.severity,
        location: describeLocation(region, modality),
        description: p.description,
        region,
        cam,
        source: 'specialist',
      };
    });

    const normalClass = predictions.find((p) => p.normal);
    const severityScore = findings.length
      ? Math.round(Math.max(...findings.map((f) => SEVERITY_WEIGHT[f.severity] * Math.min(1, f.confidence / 100 + 0.15))))
      : 0;

    return {
      modelId: meta.id,
      modelName: meta.name,
      architecture: meta.architecture,
      modelMetrics: meta.metrics ? { accuracy: meta.metrics.accuracy, macroAuc: meta.metrics.macroAuc } : undefined,
      keywords: meta.keywords,
      applicability: fit,
      predictions: predictions.slice(0, 8).map((p) => ({ label: p.label, probability: Math.round(p.probability * 1000) / 10, normal: Boolean(p.normal) })),
      isNormal: findings.length === 0,
      normalProbability: normalClass ? Math.round(normalClass.probability * 100) : undefined,
      findings,
      severityScore,
    };
  } catch (error) {
    console.error(`Specialist model ${meta.id} failed: ${error.message}`);
    return null;
  }
}

/** True when the anatomical region reported by the vision LLM fits the model. */
function regionMatchesModel(result, bodyRegion) {
  if (!bodyRegion) return true;
  const text = bodyRegion.toLowerCase();
  return result.keywords.some((keyword) => text.includes(keyword));
}

module.exports = { predict, listModels, regionMatchesModel };
