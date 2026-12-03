// Lightweight, privacy-preserving image descriptor used for similar-case matching.
// 32-bin intensity histogram + 8x8 normalised thumbnail = 96 numbers. No identity data.
const sharp = require('sharp');

async function computeEmbedding(buffer) {
  const { data } = await sharp(buffer, { failOn: 'none' })
    .rotate()
    .resize(8, 8, { fit: 'fill' })
    .grayscale()
    .normalise()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { data: histogramSource } = await sharp(buffer, { failOn: 'none' })
    .resize(128, 128, { fit: 'inside' })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const histogram = new Array(32).fill(0);
  for (let i = 0; i < histogramSource.length; i += 1) histogram[histogramSource[i] >> 3] += 1;
  const thumbnail = Array.from(data, (value) => value / 255);
  const histogramNormalised = histogram.map((count) => count / histogramSource.length);
  return [...histogramNormalised.map((v) => v * 4), ...thumbnail];
}

function cosineSimilarity(a = [], b = []) {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return normA && normB ? dot / Math.sqrt(normA * normB) : 0;
}

module.exports = { computeEmbedding, cosineSimilarity };
