const Analysis = require('../models/Analysis');

const SEVERITY_RANK = { none: 0, mild: 1, moderate: 2, severe: 3 };
const STABLE_THRESHOLD = 5; // score points

const key = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();

function compareFindings(previous, current) {
  const details = [];
  const prevMap = new Map(previous.map((f) => [key(f.name), f]));
  const currMap = new Map(current.map((f) => [key(f.name), f]));

  currMap.forEach((finding, name) => {
    const before = prevMap.get(name);
    if (!before) {
      details.push(`New finding: ${finding.name} (${finding.severity}, ${finding.confidence}% confidence).`);
    } else {
      const severityChange = SEVERITY_RANK[finding.severity] - SEVERITY_RANK[before.severity];
      if (severityChange > 0) details.push(`${finding.name} has worsened from ${before.severity} to ${finding.severity}.`);
      else if (severityChange < 0) details.push(`${finding.name} has improved from ${before.severity} to ${finding.severity}.`);
      else details.push(`${finding.name} remains ${finding.severity} (confidence ${before.confidence}% → ${finding.confidence}%).`);
    }
  });
  prevMap.forEach((finding, name) => {
    if (!currMap.has(name)) details.push(`Previously reported ${finding.name} is no longer identified.`);
  });
  return details;
}

/**
 * Compares the new analysis with the patient's most recent earlier analysis
 * of the same modality and returns a progression summary.
 */
async function computeProgression({ analysis, image }) {
  const previous = await Analysis.findOne({
    patient: analysis.patient,
    modality: analysis.modality,
    image: { $ne: image._id },
    createdAt: { $lt: analysis.createdAt || new Date() },
  })
    .sort({ createdAt: -1 })
    .populate('image', 'studyDate createdAt');

  if (!previous) {
    return {
      hasBaseline: false,
      direction: 'baseline',
      progressionType: 'neutral',
      currentScore: analysis.overallSeverityScore,
      summary: 'This is the baseline study for this patient and modality. Future uploads will be compared against it.',
      details: [],
    };
  }

  const previousScore = previous.overallSeverityScore || 0;
  const currentScore = analysis.overallSeverityScore || 0;
  const delta = currentScore - previousScore;
  let changePercent;
  if (previousScore === 0) changePercent = currentScore === 0 ? 0 : 100;
  else changePercent = Math.round((delta / previousScore) * 1000) / 10;

  let direction;
  if (previous.isNormal === false && analysis.isNormal && currentScore <= STABLE_THRESHOLD) direction = 'resolved';
  else if (previous.isNormal && analysis.isNormal === false && delta > 0) direction = 'new';
  else if (delta >= STABLE_THRESHOLD) direction = 'worsened';
  else if (delta <= -STABLE_THRESHOLD) direction = 'improved';
  else direction = 'stable';

  const progressionType = { improved: 'positive', resolved: 'positive', worsened: 'negative', new: 'negative', stable: 'neutral' }[direction];
  const previousDate = previous.image?.studyDate || previous.createdAt;
  const phrases = {
    improved: `Positive progression: disease burden decreased by ${Math.abs(changePercent)}% since the previous study`,
    resolved: 'Positive progression: the previously reported abnormality appears resolved',
    worsened: `Negative progression: disease burden increased by ${Math.abs(changePercent)}% since the previous study`,
    new: 'Negative progression: a new abnormality has appeared since the previous normal study',
    stable: `Stable: no significant change (${changePercent > 0 ? '+' : ''}${changePercent}%) since the previous study`,
  };

  return {
    hasBaseline: true,
    previousAnalysis: previous._id,
    previousStudyDate: previousDate,
    previousScore,
    currentScore,
    changePercent,
    direction,
    progressionType,
    summary: `${phrases[direction]} on ${new Date(previousDate).toDateString()} (severity score ${previousScore} → ${currentScore}).`,
    details: compareFindings(previous.findings || [], analysis.findings || []),
  };
}

module.exports = { computeProgression };
