const sharp = require('sharp');
const env = require('../config/env');
const aiClient = require('./aiClient');
const specialistModels = require('./specialistModelService');
const { loadGrayscale } = require('./imageQualityService');
const { MODALITIES } = require('../utils/roles');

const SEVERITIES = ['none', 'mild', 'moderate', 'severe'];
const AUDIENCES = ['doctor', 'radiologist', 'patient', 'medical_student', 'researcher'];

const clamp = (value, min, max, fallback = min) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
};

function describeSpecialist(specialist) {
  if (!specialist) return '';
  const top = specialist.predictions
    .slice(0, 5)
    .map((p) => `${p.label} ${p.probability}%`)
    .join(', ');
  const accuracy = specialist.modelMetrics?.accuracy ? ` (test accuracy ${Math.round(specialist.modelMetrics.accuracy * 100)}%)` : '';
  return `A validated specialist deep-learning model, ${specialist.modelName}${accuracy}, already analysed this image.
Its outputs: ${top}. ${specialist.isNormal ? 'It considers the image normal for its target conditions.' : `Positive findings: ${specialist.findings.map((f) => `${f.name} (${f.confidence}%, ${f.location})`).join('; ')}.`}
Treat this as strong but not infallible evidence: confirm or refute it visually, use the same finding names when you agree, and mention any disagreement in "imageQualityNotes". If the image is not the anatomy this model was trained on, ignore it.`;
}

function buildPrompt({ modality, bodyPart, clinicalNotes, quality, specialist }) {
  return `You are an expert radiologist AI assistant inside the LumenDx medical imaging platform.
Analyse the attached 2-D ${MODALITIES[modality] || modality} image${bodyPart ? ` of the ${bodyPart}` : ''}.
${clinicalNotes ? `Clinical notes from the referring clinician: "${clinicalNotes}".` : ''}
${describeSpecialist(specialist)}
Measured image quality: blur ${quality?.blurPercent ?? 'unknown'}%, contrast ${quality?.contrast ?? 'unknown'}/100.

Return ONLY a JSON object with exactly this structure:
{
  "isMedicalImage": boolean,             // false if this is not a radiological image
  "detectedModality": "xray|ct|mri|ultrasound|other",
  "bodyRegion": string,                  // e.g. "Chest (PA view)"
  "isNormal": boolean,
  "findings": [                          // empty array if no abnormality
    {
      "name": string,                    // concise radiological name, e.g. "Right lower lobe consolidation"
      "confidence": number,              // 0-100 calibrated confidence
      "severity": "none|mild|moderate|severe",
      "location": string,                // anatomical location
      "description": string,             // 1-3 sentences of imaging features
      "region": {"x": number, "y": number, "width": number, "height": number} // bounding box, normalised 0-1, origin top-left
    }
  ],
  "overallSeverityScore": number,        // 0 (normal) - 100 (critical) disease burden
  "impression": string,                  // radiology-style impression, 2-4 sentences
  "differentialDiagnosis": [string],
  "recommendations": [string],           // next clinical / imaging steps
  "imageQualityNotes": string,
  "explanations": {
    "doctor": string,                    // clinical significance and management pointers
    "radiologist": string,               // detailed imaging description, technique, signs, measurements if estimable
    "patient": string,                   // simple, calm, jargon-free language, no alarming tone, advise consulting the doctor
    "medical_student": string,           // educational: what to look for, anatomy, classic signs, learning points
    "researcher": string                 // technical: features, confidence limits, potential biases, dataset considerations
  },
  "keyTerms": [{"term": string, "meaning": string}]
}
Be precise, conservative and honest about uncertainty. Never invent patient identity details.`;
}

function normaliseResult(raw) {
  const findings = (Array.isArray(raw.findings) ? raw.findings : [])
    .slice(0, 8)
    .map((finding) => {
      const region = finding.region || {};
      const x = clamp(region.x, 0, 1, 0.3);
      const y = clamp(region.y, 0, 1, 0.3);
      return {
        name: String(finding.name || 'Unspecified finding').slice(0, 160),
        confidence: Math.round(clamp(finding.confidence, 0, 100, 50)),
        severity: SEVERITIES.includes(finding.severity) ? finding.severity : 'mild',
        location: String(finding.location || 'Not specified').slice(0, 160),
        description: String(finding.description || '').slice(0, 1200),
        region: { x, y, width: clamp(region.width, 0.02, 1 - x, 0.3), height: clamp(region.height, 0.02, 1 - y, 0.3) },
      };
    })
    .sort((a, b) => b.confidence - a.confidence);

  const explanations = {};
  AUDIENCES.forEach((audience) => {
    explanations[audience] = String(raw.explanations?.[audience] || raw.impression || '').slice(0, 4000);
  });

  const isNormal = typeof raw.isNormal === 'boolean' ? raw.isNormal : findings.length === 0;
  return {
    isMedicalImage: raw.isMedicalImage !== false,
    bodyRegion: String(raw.bodyRegion || '').slice(0, 120),
    isNormal,
    findings,
    primaryFinding: findings[0]?.name || (isNormal ? 'No significant abnormality detected' : 'Indeterminate'),
    overallSeverityScore: Math.round(clamp(raw.overallSeverityScore, 0, 100, isNormal ? 0 : 40)),
    impression: String(raw.impression || '').slice(0, 3000),
    differentialDiagnosis: (raw.differentialDiagnosis || []).map(String).slice(0, 8),
    recommendations: (raw.recommendations || []).map(String).slice(0, 8),
    imageQualityNotes: String(raw.imageQualityNotes || '').slice(0, 1000),
    explanations,
    keyTerms: (raw.keyTerms || [])
      .filter((item) => item?.term)
      .slice(0, 12)
      .map((item) => ({ term: String(item.term), meaning: String(item.meaning || '') })),
  };
}

async function analyseWithVisionLlm(buffer, context) {
  const jpeg = await sharp(buffer, { failOn: 'none' })
    .rotate()
    .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();

  const { content, model, provider } = await aiClient.complete({
    task: 'vision',
    json: true,
    temperature: 0.1,
    maxTokens: 3500,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: buildPrompt(context) },
          { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${jpeg.toString('base64')}` } },
        ],
      },
    ],
  });
  return { ...normaliseResult(aiClient.parseJson(content)), engine: `${provider} ${model}`, engineMode: 'ai' };
}

/**
 * Offline fallback used only when every AI provider/key is unavailable,
 * so the platform never stops working. It locates the most structurally
 * atypical region and flags it for expert review - it never claims a diagnosis.
 */
async function analyseOffline(buffer, context) {
  const { pixels, width, height } = await loadGrayscale(buffer, 256);
  const grid = 8;
  const cellW = Math.floor(width / grid);
  const cellH = Math.floor(height / grid);
  const stats = [];
  for (let gy = 0; gy < grid; gy += 1) {
    for (let gx = 0; gx < grid; gx += 1) {
      let sum = 0;
      let sumSq = 0;
      let n = 0;
      for (let y = gy * cellH; y < (gy + 1) * cellH; y += 1) {
        for (let x = gx * cellW; x < (gx + 1) * cellW; x += 1) {
          const v = pixels[y * width + x];
          sum += v;
          sumSq += v * v;
          n += 1;
        }
      }
      const mean = sum / n;
      stats.push({ gx, gy, mean, std: Math.sqrt(Math.max(0, sumSq / n - mean * mean)) });
    }
  }
  const globalMean = stats.reduce((acc, s) => acc + s.mean, 0) / stats.length;
  const globalStd = Math.sqrt(stats.reduce((acc, s) => acc + (s.mean - globalMean) ** 2, 0) / stats.length) || 1;
  const inner = stats.filter((s) => s.gx > 0 && s.gy > 0 && s.gx < grid - 1 && s.gy < grid - 1);
  const top = inner.map((s) => ({ ...s, z: Math.abs(s.mean - globalMean) / globalStd })).sort((a, b) => b.z - a.z)[0];
  const anomaly = Math.min(1, top.z / 3);
  const confidence = Math.round(25 + anomaly * 25);
  const modalityName = MODALITIES[context.modality] || context.modality;

  const note = 'This is a preliminary automated screening generated while the AI engine was temporarily unavailable. Please re-run the analysis for a full AI interpretation.';
  return {
    isMedicalImage: true,
    bodyRegion: context.bodyPart || '',
    isNormal: false,
    findings: [
      {
        name: 'Region of interest requiring expert review',
        confidence,
        severity: anomaly > 0.66 ? 'moderate' : 'mild',
        location: `Image sector row ${top.gy + 1}, column ${top.gx + 1}`,
        description: 'Localised intensity pattern that deviates from the surrounding tissue distribution. Nature cannot be characterised by the offline engine.',
        region: { x: (top.gx - 0.5) / grid, y: (top.gy - 0.5) / grid, width: 2 / grid, height: 2 / grid },
        source: 'offline',
      },
    ],
    primaryFinding: 'Region of interest requiring expert review',
    overallSeverityScore: Math.round(anomaly * 40),
    impression: `Preliminary offline screening of the ${modalityName}. A region with atypical intensity distribution was flagged. ${note}`,
    differentialDiagnosis: [],
    recommendations: ['Re-run AI analysis when the AI service is available', 'Correlate with radiologist review and clinical findings'],
    imageQualityNotes: '',
    explanations: Object.fromEntries(AUDIENCES.map((a) => [a, note])),
    keyTerms: [{ term: 'Region of interest (ROI)', meaning: 'An area of the image highlighted for closer inspection.' }],
    engine: 'LumenDx offline screening engine',
    engineMode: 'offline',
  };
}

// ------------------------------------------------------------------ fusion of specialist CNN + vision LLM
const tokens = (text) => new Set(String(text || '').toLowerCase().split(/[^a-z]+/).filter((t) => t.length > 3));
const SYNONYMS = [
  ['effusion', 'pleural'],
  ['oedema', 'edema'],
  ['tumour', 'tumor', 'mass', 'neoplasm', 'lesion'],
  ['calculus', 'stone', 'nephrolithiasis', 'urolithiasis'],
  ['pneumonia', 'consolidation', 'infiltrate', 'opacity'],
  ['cardiomegaly', 'cardiac', 'enlarged'],
  ['malignant', 'malignancy', 'carcinoma', 'suspicious'],
];
function namesOverlap(a, b) {
  const ta = tokens(a);
  const tb = tokens(b);
  if ([...ta].some((t) => tb.has(t))) return true;
  return SYNONYMS.some((group) => group.some((g) => [...ta].some((t) => t.includes(g))) && group.some((g) => [...tb].some((t) => t.includes(g))));
}

function modelInsightsFrom(specialist, agreement) {
  return {
    modelId: specialist.modelId,
    modelName: specialist.modelName,
    architecture: specialist.architecture,
    accuracy: specialist.modelMetrics?.accuracy,
    macroAuc: specialist.modelMetrics?.macroAuc,
    applicability: specialist.applicability,
    predictions: specialist.predictions,
    isNormal: specialist.isNormal,
    agreement,
  };
}

function fuseResults(ai, specialist) {
  const specialistFindings = specialist.findings;
  const merged = ai.findings.map((finding) => ({ ...finding, source: 'vision-llm' }));
  let agreements = 0;

  specialistFindings.forEach((sf) => {
    const match = merged.find((f) => f.source !== 'specialist' && namesOverlap(f.name, sf.name));
    if (match) {
      agreements += 1;
      match.confidence = Math.round(0.6 * sf.confidence + 0.4 * match.confidence);
      match.region = sf.region || match.region;
      match.cam = sf.cam;
      match.source = 'consensus';
    } else {
      merged.push({ ...sf });
    }
  });

  let agreement = 'not-applicable';
  if (specialist.isNormal && ai.isNormal) agreement = 'agree';
  else if (specialistFindings.length && agreements === specialistFindings.length) agreement = 'agree';
  else if (agreements > 0) agreement = 'partial';
  else agreement = 'disagree';

  merged.sort((a, b) => b.confidence - a.confidence);
  const isNormal = merged.length === 0;
  return {
    ...ai,
    findings: merged.slice(0, 8),
    isNormal,
    primaryFinding: merged[0]?.name || 'No significant abnormality detected',
    overallSeverityScore: Math.round(Math.max(ai.overallSeverityScore * 0.6 + specialist.severityScore * 0.4, isNormal ? 0 : specialist.severityScore * 0.8)),
    engine: `${ai.engine} + ${specialist.modelName}`,
    modelInsights: modelInsightsFrom(specialist, agreement),
  };
}

const AUDIENCE_TEMPLATES = {
  doctor: (s, list) => `The ${s.modelName} reports ${list}. Correlate with the clinical presentation and consider confirmatory imaging or specialist referral where indicated.`,
  radiologist: (s, list) => `CNN output (${s.modelName}): ${list}. The class activation map highlights the image region driving the prediction. Please review the study for confirmation and characterisation.`,
  patient: (s, list, normal) =>
    normal
      ? 'The computer analysis did not find signs of the conditions it checks for. Your doctor will review the images and explain the results to you.'
      : `The computer analysis noticed an area that may need attention (${list.split(' (')[0]}). This is not a final diagnosis — your doctor will review the images and discuss the next steps with you.`,
  medical_student: (s, list) => `Learning point: a convolutional neural network (${s.architecture}) classified this image as ${list}. Compare the highlighted heat-map region with the classic imaging signs of each condition listed in the glossary.`,
  researcher: (s, list) => `Model ${s.modelName} (${s.architecture}); test accuracy ${s.modelMetrics?.accuracy ?? 'n/a'}, macro AUC ${s.modelMetrics?.macroAuc ?? 'n/a'}. Output distribution: ${s.predictions.map((p) => `${p.label} ${p.probability}%`).join(', ')}. Heat map = class activation map (equivalent to Grad-CAM for a GAP + linear head).`,
};

/** Builds a full analysis from the specialist CNN alone (used when the vision LLM is unavailable). */
function specialistOnlyResult(specialist, context) {
  const list = specialist.findings.length
    ? specialist.findings.map((f) => `${f.name} (${f.confidence}%)`).join(', ')
    : `no target abnormality (normal ${specialist.normalProbability ?? specialist.predictions.find((p) => p.normal)?.probability ?? ''}%)`;
  return {
    isMedicalImage: true,
    bodyRegion: context.bodyPart || '',
    isNormal: specialist.isNormal,
    findings: specialist.findings,
    primaryFinding: specialist.findings[0]?.name || 'No significant abnormality detected',
    overallSeverityScore: specialist.severityScore,
    impression: specialist.isNormal
      ? `The ${specialist.modelName} did not detect any of its target abnormalities in this ${MODALITIES[context.modality]}. Detailed descriptive interpretation by the vision AI was temporarily unavailable.`
      : `The ${specialist.modelName} detected: ${list}. The heat map shows the region responsible for the prediction. Detailed descriptive interpretation by the vision AI was temporarily unavailable — re-analyse later for a full narrative report.`,
    differentialDiagnosis: specialist.predictions.filter((p) => !p.normal && p.probability >= 10).map((p) => `${p.label} (${p.probability}%)`),
    recommendations: specialist.isNormal
      ? ['Correlate clinically', 'Re-analyse later for a full AI narrative report']
      : ['Radiologist review to confirm the AI finding', 'Correlate with clinical findings and prior imaging', 'Re-analyse later for a full AI narrative report'],
    imageQualityNotes: '',
    explanations: Object.fromEntries(AUDIENCES.map((a) => [a, AUDIENCE_TEMPLATES[a](specialist, list, specialist.isNormal)])),
    keyTerms: [
      ...specialist.findings.map((f) => ({ term: f.name, meaning: f.description })),
      { term: 'Class activation map (heat map)', meaning: 'Shows which part of the image most influenced the model’s prediction.' },
    ],
    engine: `${specialist.modelName} (vision LLM unavailable)`,
    engineMode: 'specialist',
    modelInsights: modelInsightsFrom(specialist, 'not-applicable'),
  };
}

/**
 * Full analysis pipeline:
 *   1. specialist CNN (if one exists for this modality/anatomy)
 *   2. vision LLM (free providers: Groq, Gemini, OpenRouter, ...), given the CNN output as evidence
 *   3. fusion; falls back to CNN-only, then to the offline screening engine
 */
async function analyseImage(buffer, context) {
  const specialist = await specialistModels.predict(buffer, {
    modality: context.modality,
    hints: [context.bodyPart, context.clinicalNotes],
  });

  let ai = null;
  if (aiClient.isConfigured()) {
    try {
      ai = await analyseWithVisionLlm(buffer, { ...context, specialist });
    } catch (error) {
      console.error(`Vision LLM failed: ${error.message}`);
    }
  }

  if (ai) {
    const specialistValid =
      specialist && ai.isMedicalImage && (specialist.applicability === 'matched' || specialistModels.regionMatchesModel(specialist, ai.bodyRegion));
    return specialistValid ? fuseResults(ai, specialist) : ai;
  }
  // Without the vision LLM we cannot confirm the anatomy, so a CNN result is only trusted
  // when the body part / clinical notes explicitly match the model's anatomy.
  if (specialist?.applicability === 'matched') return specialistOnlyResult(specialist, context);
  return analyseOffline(buffer, context);
}

module.exports = { analyseImage };
