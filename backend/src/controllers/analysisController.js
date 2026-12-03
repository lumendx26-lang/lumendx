const Analysis = require('../models/Analysis');
const Counter = require('../models/Counter');
const ApiError = require('../utils/ApiError');
const { isClinical, MODALITIES } = require('../utils/roles');
const { serialisePatient } = require('../utils/privacy');
const { readBuffer, saveBuffer, streamToResponse, deleteFile } = require('../services/storageService');
const { getAccessibleImage, canAccessPatient } = require('../services/accessService');
const { analyseImage } = require('../services/aiAnalysisService');
const { generateHeatmap } = require('../services/heatmapService');
const { computeEmbedding } = require('../services/imageFeatureService');
const { computeProgression } = require('../services/progressionService');
const { findSimilarCases } = require('../services/similarityService');
const { buildReportPdf } = require('../services/reportService');

// Prevents the same image being analysed twice concurrently.
const inFlight = new Map();

/** Shapes an analysis for the requesting role (explanation tailored to the role). */
function serialiseAnalysis(analysis, user) {
  const plain = analysis.toObject ? analysis.toObject() : analysis;
  delete plain.embedding;
  const explanations = isClinical(user) ? plain.explanations : { [user.role]: plain.explanations?.[user.role] };
  return {
    ...plain,
    explanations,
    explanationForYou: plain.explanations?.[user.role] || plain.impression,
    patient: plain.patient?.patientCode ? serialisePatient(plain.patient, user) : plain.patient,
  };
}

async function loadAccessibleAnalysis(user, analysisId) {
  const analysis = await Analysis.findById(analysisId)
    .populate('patient')
    .populate({ path: 'image', populate: { path: 'uploadedBy', select: 'fullName role' } });
  if (!analysis || !analysis.image) throw ApiError.notFound('Analysis not found');
  if (!canAccessPatient(user, analysis.patient._id)) throw ApiError.forbidden('You can only access your own records');
  return analysis;
}

async function nextReportNumber() {
  const sequence = await Counter.next('report');
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `LDX-R-${date}-${String(sequence).padStart(5, '0')}`;
}

async function runAnalysis({ image, user, force }) {
  const buffer = await readBuffer(image.fileId);
  const context = {
    modality: image.modality,
    bodyPart: image.bodyPart,
    clinicalNotes: image.clinicalNotes,
    quality: image.quality,
  };

  const result = await analyseImage(buffer, context);
  const [heatmap, embedding] = await Promise.all([
    generateHeatmap(buffer, result.isNormal ? [] : result.findings),
    computeEmbedding(buffer),
  ]);
  const heatmapFileId = await saveBuffer(heatmap, `heatmap-${image._id}.png`, 'image/png', { kind: 'heatmap', image: image._id });

  // Replace older analyses of this image so progression compares distinct studies.
  const previousForImage = await Analysis.find({ image: image._id }).select('heatmapFileId');
  await Promise.all(previousForImage.map((a) => deleteFile(a.heatmapFileId)));
  await Analysis.deleteMany({ image: image._id });

  const analysis = new Analysis({
    ...result,
    image: image._id,
    patient: image.patient._id,
    modality: image.modality,
    requestedBy: user._id,
    qualityOverridden: Boolean(force) && !image.quality?.passed,
    quality: image.quality,
    heatmapFileId,
    embedding,
    reportNumber: await nextReportNumber(),
  });
  analysis.createdAt = new Date();
  analysis.progression = await computeProgression({ analysis, image });
  analysis.similarCases = await findSimilarCases({ analysis, embedding });
  await analysis.save();

  image.latestAnalysis = analysis._id;
  await image.save();
  return analysis;
}

exports.analyseImage = async (req, res) => {
  const image = await getAccessibleImage(req.user, req.params.imageId);
  const force = req.body.force === true;
  const reanalyse = req.body.reanalyse === true;

  if (image.latestAnalysis) {
    const existing = await Analysis.findById(image.latestAnalysis).select('engineMode');
    const mayRerun = reanalyse && (isClinical(req.user) || existing?.engineMode !== 'ai');
    if (existing && !mayRerun) {
      const analysis = await loadAccessibleAnalysis(req.user, existing._id);
      return res.json({ analysis: serialiseAnalysis(analysis, req.user), cached: true });
    }
  }

  if (!image.quality?.passed && !force) {
    throw new ApiError(422, 'The image did not pass the quality check required for reliable analysis.', {
      code: 'QUALITY_CHECK_FAILED',
      quality: image.quality,
    });
  }

  const key = String(image._id);
  if (!inFlight.has(key)) {
    inFlight.set(key, runAnalysis({ image, user: req.user, force }).finally(() => inFlight.delete(key)));
  }
  const analysis = await inFlight.get(key);
  const populated = await loadAccessibleAnalysis(req.user, analysis._id);
  return res.status(201).json({ analysis: serialiseAnalysis(populated, req.user), cached: false });
};

exports.getAnalysis = async (req, res) => {
  const analysis = await loadAccessibleAnalysis(req.user, req.params.id);
  res.json({ analysis: serialiseAnalysis(analysis, req.user) });
};

exports.getHeatmap = async (req, res) => {
  const analysis = await loadAccessibleAnalysis(req.user, req.params.id);
  if (!analysis.heatmapFileId) throw ApiError.notFound('Heat map not available');
  await streamToResponse(analysis.heatmapFileId, res, {
    downloadName: `${analysis.patient.patientCode}_${analysis.modality}_heatmap.png`,
    inline: req.query.download !== '1',
  });
};

exports.downloadReport = async (req, res) => {
  const analysis = await loadAccessibleAnalysis(req.user, req.params.id);
  const pdf = await buildReportPdf({ analysis, user: req.user });
  const fileName = `LumenDx_Report_${analysis.patient.patientCode}_${MODALITIES[analysis.modality].replace(/\W/g, '')}_${analysis.reportNumber || analysis._id}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Length', pdf.length);
  res.setHeader('Content-Disposition', `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${fileName}"`);
  res.send(pdf);
};

exports.loadAccessibleAnalysis = loadAccessibleAnalysis;
