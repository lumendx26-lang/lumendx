/**
 * Builds a professional, print-ready PDF diagnostic report with PDFKit.
 */
const PDFDocument = require('pdfkit');
const sharp = require('sharp');
const { readBuffer } = require('./storageService');
const { serialisePatient } = require('../utils/privacy');
const { MODALITIES, ROLE_LABELS } = require('../utils/roles');

const COLORS = {
  primary: '#1D4ED8',
  teal: '#0EA5A4',
  ink: '#0F2A43',
  muted: '#5B6B7F',
  line: '#D9E2EC',
  soft: '#F3F7FB',
  severity: { none: '#16A34A', mild: '#CA8A04', moderate: '#EA580C', severe: '#DC2626' },
  progression: { positive: '#16A34A', negative: '#DC2626', neutral: '#2563EB' },
};

const PAGE = { width: 595.28, height: 841.89, margin: 42, footer: 52 };
const CONTENT_WIDTH = PAGE.width - PAGE.margin * 2;

const formatDate = (date, withTime = false) =>
  date
    ? new Date(date).toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
      })
    : '—';

const capitalise = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1).replace(/_/g, ' ') : '—');

function drawLogo(doc, x, y, size) {
  const s = size / 64;
  doc.save();
  doc.translate(x, y).scale(s);
  const gradient = doc.linearGradient(0, 0, 64, 64);
  gradient.stop(0, '#0EA5A4').stop(1, '#2563EB');
  doc.roundedRect(0, 0, 64, 64, 16).fill(gradient);
  doc.lineWidth(4).strokeColor('#FFFFFF').circle(28, 28, 15).stroke();
  doc.lineWidth(5).lineCap('round').moveTo(39, 39).lineTo(50, 50).stroke();
  doc.lineWidth(2.6).lineJoin('round').moveTo(16, 29).lineTo(22, 29).lineTo(25, 22).lineTo(29, 35).lineTo(32, 27).lineTo(40, 27).stroke();
  doc.restore();
}

function drawHeader(doc, { reportNumber, generatedAt, compact }) {
  const height = compact ? 46 : 92;
  const gradient = doc.linearGradient(0, 0, PAGE.width, height);
  gradient.stop(0, '#EAF7F7').stop(1, '#EAF1FE');
  doc.rect(0, 0, PAGE.width, height).fill(gradient);
  doc.rect(0, height - 3, PAGE.width, 3).fill(COLORS.primary);

  if (compact) {
    drawLogo(doc, PAGE.margin, 11, 24);
    doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(13).text('LumenDx', PAGE.margin + 32, 16);
    doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.muted)
      .text(`Diagnostic Imaging Report  •  ${reportNumber}`, PAGE.margin, 19, { width: CONTENT_WIDTH, align: 'right' });
    doc.y = height + 18;
    return;
  }

  drawLogo(doc, PAGE.margin, 20, 50);
  doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(22).text('LumenDx', PAGE.margin + 62, 24);
  doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.teal).text('ILLUMINATING EVERY SCAN', PAGE.margin + 63, 50, { characterSpacing: 1.2 });
  doc.fontSize(8.5).fillColor(COLORS.muted).text('AI-Assisted Medical Imaging Platform', PAGE.margin + 63, 63);

  const rightX = PAGE.width - PAGE.margin - 210;
  doc.font('Helvetica-Bold').fontSize(12.5).fillColor(COLORS.primary).text('DIAGNOSTIC IMAGING REPORT', rightX, 24, { width: 210, align: 'right' });
  doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.muted)
    .text(`Report No: ${reportNumber}`, rightX, 44, { width: 210, align: 'right' })
    .text(`Generated: ${formatDate(generatedAt, true)}`, rightX, 57, { width: 210, align: 'right' });
  doc.y = height + 20;
}

function ensureSpace(doc, needed, headerInfo) {
  if (doc.y + needed > PAGE.height - PAGE.footer - 10) {
    doc.addPage();
    drawHeader(doc, { ...headerInfo, compact: true });
  }
}

// Reserves room for the title plus the start of its content so titles are never orphaned.
function sectionTitle(doc, title, headerInfo, minContent = 70) {
  ensureSpace(doc, 40 + minContent, headerInfo);
  doc.moveDown(0.4);
  const y = doc.y;
  doc.rect(PAGE.margin, y, 4, 15).fill(COLORS.teal);
  doc.font('Helvetica-Bold').fontSize(11.5).fillColor(COLORS.ink).text(title.toUpperCase(), PAGE.margin + 12, y + 2, { characterSpacing: 0.6 });
  doc.moveTo(PAGE.margin, y + 21).lineTo(PAGE.width - PAGE.margin, y + 21).lineWidth(0.6).strokeColor(COLORS.line).stroke();
  doc.y = y + 29;
}

function keyValueGrid(doc, pairs, headerInfo, columns = 3) {
  const columnWidth = CONTENT_WIDTH / columns;
  const rowHeight = 30;
  const rows = Math.ceil(pairs.length / columns);
  ensureSpace(doc, rows * rowHeight + 16, headerInfo);
  const top = doc.y;
  doc.roundedRect(PAGE.margin, top, CONTENT_WIDTH, rows * rowHeight + 12, 6).fillAndStroke(COLORS.soft, COLORS.line);
  pairs.forEach(([label, value], index) => {
    const x = PAGE.margin + 12 + (index % columns) * columnWidth;
    const y = top + 9 + Math.floor(index / columns) * rowHeight;
    doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.muted).text(label.toUpperCase(), x, y, { width: columnWidth - 16, characterSpacing: 0.4 });
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(COLORS.ink).text(String(value ?? '—'), x, y + 11, { width: columnWidth - 16, height: 12, ellipsis: true });
  });
  doc.y = top + rows * rowHeight + 22;
}

function paragraph(doc, text, headerInfo, options = {}) {
  if (!text) return;
  doc.font(options.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(options.size || 9.5);
  const height = doc.heightOfString(text, { width: CONTENT_WIDTH, lineGap: 2 });
  ensureSpace(doc, Math.min(height, 200) + 6, headerInfo);
  doc.fillColor(options.color || COLORS.ink).text(text, PAGE.margin, doc.y, { width: CONTENT_WIDTH, lineGap: 2, align: 'justify' });
  doc.moveDown(0.5);
}

function bulletList(doc, items, headerInfo) {
  items.filter(Boolean).forEach((item) => {
    doc.font('Helvetica').fontSize(9.5);
    const height = doc.heightOfString(item, { width: CONTENT_WIDTH - 16, lineGap: 2 });
    ensureSpace(doc, height + 4, headerInfo);
    const y = doc.y;
    doc.circle(PAGE.margin + 4, y + 5, 1.8).fill(COLORS.teal);
    doc.fillColor(COLORS.ink).text(item, PAGE.margin + 14, y, { width: CONTENT_WIDTH - 14, lineGap: 2 });
    doc.moveDown(0.25);
  });
  doc.moveDown(0.3);
}

function calloutBox(doc, { title, body, color }, headerInfo) {
  doc.font('Helvetica').fontSize(9.5);
  const bodyHeight = doc.heightOfString(body, { width: CONTENT_WIDTH - 28, lineGap: 2 });
  const height = bodyHeight + 36;
  ensureSpace(doc, height + 8, headerInfo);
  const top = doc.y;
  doc.roundedRect(PAGE.margin, top, CONTENT_WIDTH, height, 6).fillOpacity(0.07).fill(color).fillOpacity(1);
  doc.rect(PAGE.margin, top, 3.5, height).fill(color);
  doc.font('Helvetica-Bold').fontSize(10).fillColor(color).text(title, PAGE.margin + 14, top + 10, { width: CONTENT_WIDTH - 28 });
  doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.ink).text(body, PAGE.margin + 14, top + 26, { width: CONTENT_WIDTH - 28, lineGap: 2 });
  doc.y = top + height + 12;
}

async function toPdfImage(buffer) {
  return sharp(buffer, { failOn: 'none' }).rotate().resize(900, 900, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#000' }).jpeg({ quality: 85 }).toBuffer();
}

function imagePanel(doc, { original, heatmap }, headerInfo) {
  const panelHeight = 212;
  ensureSpace(doc, panelHeight + 20, headerInfo);
  const top = doc.y;
  const gap = 15;
  const width = (CONTENT_WIDTH - gap) / 2;
  [
    { buffer: original, caption: 'Fig. 1 — Original study image' },
    { buffer: heatmap, caption: 'Fig. 2 — AI attention heat map (Grad-CAM)' },
  ].forEach(({ buffer, caption }, index) => {
    const x = PAGE.margin + index * (width + gap);
    doc.roundedRect(x, top, width, panelHeight - 22, 6).fill('#0B1320');
    if (buffer) {
      doc.image(buffer, x + 6, top + 6, { fit: [width - 12, panelHeight - 34], align: 'center', valign: 'center' });
    } else {
      doc.font('Helvetica').fontSize(9).fillColor('#94A3B8').text('Not available', x, top + 95, { width, align: 'center' });
    }
    doc.font('Helvetica-Oblique').fontSize(8).fillColor(COLORS.muted).text(caption, x, top + panelHeight - 15, { width, align: 'center' });
  });
  doc.y = top + panelHeight + 8;

  // Heat map legend
  const legendY = doc.y;
  const legendX = PAGE.width - PAGE.margin - 200;
  const gradient = doc.linearGradient(legendX + 60, 0, legendX + 160, 0);
  gradient.stop(0, '#0000FF').stop(0.35, '#00FFFF').stop(0.6, '#FFFF00').stop(1, '#FF0000');
  doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.muted).text('Low attention', legendX, legendY + 1, { width: 56, align: 'right' });
  doc.rect(legendX + 60, legendY, 100, 8).fill(gradient);
  doc.fillColor(COLORS.muted).text('High', legendX + 164, legendY + 1);
  doc.y = legendY + 18;
}

function findingsTable(doc, findings, headerInfo) {
  const columns = [
    { key: 'index', label: '#', width: 22 },
    { key: 'name', label: 'Finding', width: 165 },
    { key: 'location', label: 'Location', width: 128 },
    { key: 'severity', label: 'Severity', width: 70 },
    { key: 'confidence', label: 'AI Confidence', width: CONTENT_WIDTH - 385 },
  ];

  const drawHead = () => {
    const y = doc.y;
    doc.rect(PAGE.margin, y, CONTENT_WIDTH, 20).fill(COLORS.primary);
    let x = PAGE.margin;
    columns.forEach((column) => {
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#FFFFFF').text(column.label, x + 6, y + 6, { width: column.width - 10 });
      x += column.width;
    });
    doc.y = y + 20;
  };

  ensureSpace(doc, 50, headerInfo);
  drawHead();

  findings.forEach((finding, index) => {
    doc.font('Helvetica').fontSize(9);
    const height = Math.max(
      24,
      doc.heightOfString(finding.name, { width: columns[1].width - 12 }) + 12,
      doc.heightOfString(finding.location, { width: columns[2].width - 12 }) + 12
    );
    if (doc.y + height > PAGE.height - PAGE.footer - 10) {
      ensureSpace(doc, height + 30, headerInfo);
      drawHead();
    }
    const y = doc.y;
    if (index % 2 === 1) doc.rect(PAGE.margin, y, CONTENT_WIDTH, height).fill(COLORS.soft);
    let x = PAGE.margin;
    const severityColor = COLORS.severity[finding.severity] || COLORS.muted;

    doc.font('Helvetica-Bold').fontSize(9).fillColor(COLORS.ink).text(String(index + 1), x + 6, y + 7, { width: columns[0].width - 8 });
    x += columns[0].width;
    doc.font('Helvetica-Bold').text(finding.name, x + 6, y + 7, { width: columns[1].width - 12 });
    x += columns[1].width;
    doc.font('Helvetica').fillColor(COLORS.muted).text(finding.location, x + 6, y + 7, { width: columns[2].width - 12 });
    x += columns[2].width;
    doc.roundedRect(x + 6, y + 5, 56, 14, 7).fill(severityColor);
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#FFFFFF').text(capitalise(finding.severity), x + 6, y + 8.5, { width: 56, align: 'center' });
    x += columns[3].width;
    const barWidth = columns[4].width - 52;
    doc.roundedRect(x + 6, y + 9, barWidth, 6, 3).fill('#E2E8F0');
    doc.roundedRect(x + 6, y + 9, Math.max(4, (barWidth * finding.confidence) / 100), 6, 3).fill(COLORS.primary);
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.ink).text(`${finding.confidence}%`, x + barWidth + 10, y + 7, { width: 38 });

    doc.moveTo(PAGE.margin, y + height).lineTo(PAGE.width - PAGE.margin, y + height).lineWidth(0.4).strokeColor(COLORS.line).stroke();
    doc.y = y + height;
  });
  doc.moveDown(0.8);
}

function drawFooters(doc, { reportNumber }) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    const bottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = PAGE.height - 36;
    doc.moveTo(PAGE.margin, y - 8).lineTo(PAGE.width - PAGE.margin, y - 8).lineWidth(0.5).strokeColor(COLORS.line).stroke();
    doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.muted)
      .text(`LumenDx  •  Confidential medical document  •  ${reportNumber}`, PAGE.margin, y, { width: CONTENT_WIDTH / 1.4, lineBreak: false })
      .text(`Page ${i - range.start + 1} of ${range.count}`, PAGE.margin, y, { width: CONTENT_WIDTH, align: 'right', lineBreak: false });
    doc.page.margins.bottom = bottomMargin;
  }
}

/**
 * @param {object} params
 * @param {object} params.analysis populated with image (+uploadedBy) and patient
 * @param {object} params.user requesting user
 * @returns {Promise<Buffer>}
 */
async function buildReportPdf({ analysis, user }) {
  const image = analysis.image;
  const patient = serialisePatient(analysis.patient, user);
  const reportNumber = analysis.reportNumber || `LDX-R-${String(analysis._id).slice(-8).toUpperCase()}`;
  const generatedAt = new Date();
  const headerInfo = { reportNumber, generatedAt };

  const [originalRaw, heatmapRaw] = await Promise.all([
    readBuffer(image.fileId).catch(() => null),
    analysis.heatmapFileId ? readBuffer(analysis.heatmapFileId).catch(() => null) : null,
  ]);
  const [original, heatmap] = await Promise.all([
    originalRaw ? toPdfImage(originalRaw) : null,
    heatmapRaw ? toPdfImage(heatmapRaw) : null,
  ]);

  const doc = new PDFDocument({
    size: 'A4',
    bufferPages: true,
    margins: { top: PAGE.margin, bottom: PAGE.footer, left: PAGE.margin, right: PAGE.margin },
    info: { Title: `LumenDx Diagnostic Report ${reportNumber}`, Author: 'LumenDx', Subject: 'AI-assisted diagnostic imaging report' },
  });
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const finished = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

  drawHeader(doc, headerInfo);

  sectionTitle(doc, 'Patient Information', headerInfo);
  keyValueGrid(doc, [
    ['Patient name', patient.fullName],
    ['Patient ID', patient.patientCode],
    ['Age / Gender', `${patient.age ?? '—'} yrs / ${capitalise(patient.gender)}`],
    ['Date of birth', patient.isAnonymised ? 'Withheld' : formatDate(patient.dateOfBirth)],
    ['Blood group', patient.bloodGroup || '—'],
    ['Contact', patient.isAnonymised ? 'Withheld' : patient.phone || patient.email || '—'],
  ], headerInfo);

  sectionTitle(doc, 'Study Details', headerInfo);
  keyValueGrid(doc, [
    ['Modality', MODALITIES[image.modality]],
    ['Body region', analysis.bodyRegion || image.bodyPart || '—'],
    ['Study date', formatDate(image.studyDate)],
    ['Uploaded by', image.uploadedBy ? `${image.uploadedBy.fullName} (${ROLE_LABELS[image.uploadedBy.role]})` : '—'],
    ['Analysis date', formatDate(analysis.createdAt, true)],
    ['Analysis engine', analysis.engine],
    ['Image resolution', `${image.width} x ${image.height} px`],
    ['Requested by', `${user.fullName} (${ROLE_LABELS[user.role]})`],
    ['Report audience', ROLE_LABELS[user.role]],
  ], headerInfo);
  if (image.clinicalNotes) paragraph(doc, `Clinical notes: ${image.clinicalNotes}`, headerInfo, { color: COLORS.muted });

  const q = analysis.quality || {};
  sectionTitle(doc, 'Image Quality Assessment', headerInfo);
  keyValueGrid(doc, [
    ['Blur level', `${q.blurPercent ?? '—'}%`],
    ['Sharpness score', `${q.sharpnessScore ?? '—'} / 100`],
    ['Quality status', q.passed ? 'Passed' : analysis.qualityOverridden ? 'Below threshold (override)' : 'Below threshold'],
    ['Brightness', `${q.brightness ?? '—'} / 100`],
    ['Contrast', `${q.contrast ?? '—'} / 100`],
    ['Diagnostic suitability', q.passed ? 'Suitable' : 'Limited — interpret with caution'],
  ], headerInfo);

  sectionTitle(doc, 'Imaging', headerInfo, 230);
  imagePanel(doc, { original, heatmap }, headerInfo);

  sectionTitle(doc, 'AI Findings', headerInfo);
  calloutBox(doc, {
    title: analysis.isNormal ? 'RESULT: NO SIGNIFICANT ABNORMALITY DETECTED' : `RESULT: ABNORMALITY DETECTED — ${analysis.primaryFinding}`,
    body: `Overall severity score: ${analysis.overallSeverityScore}/100.  Number of findings: ${analysis.findings.length}.`,
    color: analysis.isNormal ? COLORS.severity.none : COLORS.severity[analysis.findings[0]?.severity] || COLORS.primary,
  }, headerInfo);
  if (analysis.findings.length) {
    findingsTable(doc, analysis.findings, headerInfo);
    sectionTitle(doc, 'Finding Details', headerInfo);
    analysis.findings.forEach((finding, index) => {
      paragraph(doc, `${index + 1}. ${finding.name}`, headerInfo, { bold: true, size: 10 });
      paragraph(doc, finding.description, headerInfo, { color: '#334155' });
    });
  }

  const mi = analysis.modelInsights;
  if (mi?.modelName) {
    sectionTitle(doc, 'Specialist Deep-Learning Model', headerInfo, 120);
    const agreementText = {
      agree: 'Agrees with vision AI',
      partial: 'Partially agrees',
      disagree: 'Differs from vision AI',
      'not-applicable': 'Sole AI engine',
    }[mi.agreement] || '—';
    keyValueGrid(doc, [
      ['Model', mi.modelName],
      ['Test accuracy', mi.accuracy ? `${Math.round(mi.accuracy * 1000) / 10}%` : 'Published model'],
      ['Consensus', agreementText],
    ], headerInfo);
    (mi.predictions || []).slice(0, 6).forEach((p) => {
      ensureSpace(doc, 18, headerInfo);
      const y = doc.y;
      doc.font('Helvetica').fontSize(9).fillColor(COLORS.ink).text(p.label, PAGE.margin, y, { width: 190, height: 12, ellipsis: true });
      doc.roundedRect(PAGE.margin + 200, y + 2, 250, 7, 3.5).fill('#E2E8F0');
      doc.roundedRect(PAGE.margin + 200, y + 2, Math.max(3, 2.5 * p.probability), 7, 3.5).fill(p.normal ? COLORS.severity.none : COLORS.primary);
      doc.font('Helvetica-Bold').fontSize(9).fillColor(COLORS.ink).text(`${p.probability}%`, PAGE.margin + 460, y, { width: 55, align: 'right' });
      doc.y = y + 17;
    });
    doc.moveDown(0.6);
  }

  sectionTitle(doc, 'Impression', headerInfo);
  paragraph(doc, analysis.impression, headerInfo);

  if (analysis.differentialDiagnosis?.length) {
    sectionTitle(doc, 'Differential Diagnosis', headerInfo);
    bulletList(doc, analysis.differentialDiagnosis, headerInfo);
  }
  if (analysis.recommendations?.length) {
    sectionTitle(doc, 'Recommendations', headerInfo);
    bulletList(doc, analysis.recommendations, headerInfo);
  }

  const p = analysis.progression;
  if (p) {
    sectionTitle(doc, 'Disease Progression', headerInfo, p.hasBaseline ? 110 : 70);
    if (p.hasBaseline) {
      keyValueGrid(doc, [
        ['Previous study', formatDate(p.previousStudyDate)],
        ['Previous score', `${p.previousScore}/100`],
        ['Current score', `${p.currentScore}/100`],
        ['Change', `${p.changePercent > 0 ? '+' : ''}${p.changePercent}%`],
        ['Trend', capitalise(p.direction)],
        ['Progression', p.progressionType === 'positive' ? 'Positive (improving)' : p.progressionType === 'negative' ? 'Negative (worsening)' : 'Neutral (stable)'],
      ], headerInfo);
    }
    calloutBox(doc, { title: 'Progression summary', body: p.summary, color: COLORS.progression[p.progressionType] || COLORS.primary }, headerInfo);
    if (p.details?.length) bulletList(doc, p.details, headerInfo);
  }

  if (analysis.similarCases?.found) {
    sectionTitle(doc, 'Similar Case Insight', headerInfo);
    calloutBox(doc, { title: 'Pattern match with anonymised records', body: analysis.similarCases.message, color: '#7C3AED' }, headerInfo);
  }

  const explanation = analysis.explanations?.[user.role];
  if (explanation) {
    sectionTitle(doc, `Explanation for ${ROLE_LABELS[user.role]}`, headerInfo);
    paragraph(doc, explanation, headerInfo);
  }

  if (analysis.keyTerms?.length) {
    sectionTitle(doc, 'Glossary of Terms', headerInfo);
    analysis.keyTerms.forEach((term) => paragraph(doc, `${term.term}: ${term.meaning}`, headerInfo, { size: 9 }));
  }

  sectionTitle(doc, 'Authorisation', headerInfo);
  ensureSpace(doc, 70, headerInfo);
  const signY = doc.y + 30;
  doc.moveTo(PAGE.margin, signY).lineTo(PAGE.margin + 200, signY).lineWidth(0.6).strokeColor(COLORS.muted).stroke();
  doc.moveTo(PAGE.width - PAGE.margin - 200, signY).lineTo(PAGE.width - PAGE.margin, signY).stroke();
  doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.muted)
    .text('Reporting Radiologist (signature & date)', PAGE.margin, signY + 5, { width: 200 })
    .text('Referring Physician (signature & date)', PAGE.width - PAGE.margin - 200, signY + 5, { width: 200, align: 'right' });
  doc.y = signY + 30;

  calloutBox(doc, {
    title: 'Disclaimer',
    body: 'This report was generated with the assistance of artificial intelligence and is intended to support — not replace — the judgement of qualified healthcare professionals. All findings must be confirmed by a licensed radiologist or physician in correlation with the clinical history before any diagnostic or treatment decision is made.',
    color: COLORS.muted,
  }, headerInfo);

  drawFooters(doc, headerInfo);
  doc.end();
  return finished;
}

module.exports = { buildReportPdf };
