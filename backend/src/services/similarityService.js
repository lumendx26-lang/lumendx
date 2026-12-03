/**
 * Finds whether other patients had a similar abnormality.
 * Returns ONLY aggregate, de-identified information: a count and a matched
 * finding label. No patient ids, names, images or dates are ever returned.
 */
const Analysis = require('../models/Analysis');
const { cosineSimilarity } = require('./imageFeatureService');

const MATCH_THRESHOLD = 0.55;
const STOP_WORDS = new Set(['the', 'of', 'and', 'with', 'in', 'on', 'a', 'an', 'left', 'right', 'mild', 'moderate', 'severe', 'possible', 'suspected']);

const tokens = (text) =>
  new Set(String(text || '').toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2 && !STOP_WORDS.has(t)));

function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let intersection = 0;
  a.forEach((t) => {
    if (b.has(t)) intersection += 1;
  });
  return intersection / (a.size + b.size - intersection);
}

async function findSimilarCases({ analysis, embedding }) {
  if (analysis.isNormal || !analysis.findings?.length || analysis.engineMode === 'offline') {
    return { found: false, count: 0, message: 'No abnormality to compare with other cases.' };
  }

  const candidates = await Analysis.find({
    patient: { $ne: analysis.patient },
    modality: analysis.modality,
    isNormal: false,
    engineMode: { $in: ['ai', 'specialist'] },
  })
    .select('+embedding findings patient')
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();

  const currentTokens = analysis.findings.map((f) => ({ name: f.name, tokens: tokens(f.name) }));
  const matchesByPatient = new Map();

  candidates.forEach((candidate) => {
    let bestText = 0;
    let bestName = null;
    candidate.findings.forEach((cf) => {
      const candidateTokens = tokens(cf.name);
      currentTokens.forEach((current) => {
        const score = jaccard(current.tokens, candidateTokens);
        if (score > bestText) {
          bestText = score;
          bestName = current.name;
        }
      });
    });
    const visual = Math.max(0, cosineSimilarity(embedding, candidate.embedding));
    const similarity = 0.65 * bestText + 0.35 * visual;
    if (bestText >= 0.34 && similarity >= MATCH_THRESHOLD) {
      const patientKey = String(candidate.patient);
      const existing = matchesByPatient.get(patientKey);
      if (!existing || existing.similarity < similarity) matchesByPatient.set(patientKey, { similarity, finding: bestName });
    }
  });

  if (!matchesByPatient.size) {
    return { found: false, count: 0, message: 'No closely matching abnormality was found among other patients on record.' };
  }

  const matches = [...matchesByPatient.values()];
  const average = Math.round((matches.reduce((acc, m) => acc + m.similarity, 0) / matches.length) * 100);
  const findingCounts = matches.reduce((acc, m) => acc.set(m.finding, (acc.get(m.finding) || 0) + 1), new Map());
  const matchedFinding = [...findingCounts.entries()].sort((a, b) => b[1] - a[1])[0][0];

  return {
    found: true,
    count: matches.length,
    matchedFinding,
    averageSimilarity: average,
    message: `This abnormality (${matchedFinding}) is similar to findings previously identified in ${matches.length} other anonymised patient case${matches.length > 1 ? 's' : ''} (average similarity ${average}%). There is a possibility that this patient has the same condition; clinical correlation is advised. No identity or data of other patients is disclosed.`,
  };
}

module.exports = { findSimilarCases };
