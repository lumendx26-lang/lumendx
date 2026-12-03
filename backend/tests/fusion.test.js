/**
 * Tests the CNN + vision LLM fusion logic with a simulated vision LLM response.
 * Run: npm test
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://unused';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test';

const env = require('../src/config/env');
const aiClient = require('../src/services/aiClient');
const { analyseImage } = require('../src/services/aiAnalysisService');

const CHEST = fs.readFileSync(path.join(__dirname, 'fixtures', 'chest-xray.jpg'));
env.ai.providers[0].apiKeys = ['fake-key'];

function mockVisionLlm(payload, capture) {
  aiClient.complete = async ({ messages }) => {
    if (capture) capture.prompt = messages[0].content[0].text;
    return { content: JSON.stringify(payload), model: 'vision-mock', provider: 'Mock' };
  };
}

const baseReply = {
  isMedicalImage: true,
  bodyRegion: 'Chest (PA view)',
  overallSeverityScore: 50,
  impression: 'Findings as described.',
  differentialDiagnosis: ['Infection'],
  recommendations: ['Clinical correlation'],
  explanations: { doctor: 'd', radiologist: 'r', patient: 'p', medical_student: 's', researcher: 'x' },
  keyTerms: [],
};

test('vision LLM receives CNN evidence and agreeing findings become consensus', async () => {
  const capture = {};
  mockVisionLlm(
    {
      ...baseReply,
      isNormal: false,
      findings: [{ name: 'Pulmonary nodule', confidence: 80, severity: 'moderate', location: 'Left mid zone', description: 'Round opacity', region: { x: 0.6, y: 0.3, width: 0.2, height: 0.2 } }],
    },
    capture
  );
  const result = await analyseImage(CHEST, { modality: 'xray', bodyPart: 'Chest PA' });
  assert.match(capture.prompt, /TorchXRayVision/, 'prompt contains specialist output');
  assert.equal(result.engineMode, 'ai');
  assert.match(result.engine, /Mock vision-mock \+ TorchXRayVision/);
  const nodule = result.findings.find((f) => f.name === 'Pulmonary nodule');
  assert.equal(nodule.source, 'consensus');
  assert.ok(nodule.cam, 'consensus finding uses Grad-CAM');
  assert.ok(['agree', 'partial'].includes(result.modelInsights.agreement));
});

test('disagreement is flagged when the LLM sees nothing', async () => {
  mockVisionLlm({ ...baseReply, isNormal: true, findings: [], overallSeverityScore: 0 });
  const result = await analyseImage(CHEST, { modality: 'xray', bodyPart: 'Chest' });
  assert.equal(result.modelInsights.agreement, 'disagree');
  assert.ok(result.findings.every((f) => f.source === 'specialist'));
});

test('CNN is discarded when the LLM detects different anatomy', async () => {
  mockVisionLlm({ ...baseReply, bodyRegion: 'Left knee (AP view)', isNormal: true, findings: [] });
  const result = await analyseImage(CHEST, { modality: 'xray', bodyPart: '' });
  assert.equal(result.modelInsights, undefined);
  assert.equal(result.isNormal, true);
});

test('falls back to CNN-only when vision LLM fails, offline when anatomy is unknown', async () => {
  aiClient.complete = async () => {
    throw new Error('429 rate limited');
  };
  const cnnOnly = await analyseImage(CHEST, { modality: 'xray', bodyPart: 'Chest' });
  assert.equal(cnnOnly.engineMode, 'specialist');
  const offline = await analyseImage(CHEST, { modality: 'xray', bodyPart: '' });
  assert.equal(offline.engineMode, 'offline');
});
