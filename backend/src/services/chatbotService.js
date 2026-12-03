const env = require('../config/env');
const aiClient = require('./aiClient');
const { ROLE_LABELS, MODALITIES } = require('../utils/roles');

const APP_KNOWLEDGE = `
LumenDx is an AI-assisted medical imaging platform ("Illuminating every scan").
Roles and permissions:
- Doctor & Radiologist: create/edit patients, upload 2-D medical images (X-Ray, CT, MRI, Ultrasound), analyse, generate reports, delete their uploads.
- Patient: view & download only their own images, analyses and reports. Explanations are in simple language.
- Medical Student: view & download de-identified cases for learning; explanations are educational.
- Researcher: view & download de-identified cases; explanations are technical.
Upload workflow: choose patient by ID or name -> review patient details -> tick "I have verified the patient details" -> choose image type -> choose file -> upload. Only single 2-D images (JPEG/PNG/WEBP/BMP/TIFF up to 15 MB).
Analysis workflow: open an image -> click "Analyse". LumenDx first checks quality (blur %, brightness, contrast). If blur is above 55% or quality fails, it shows how blurry the image is and an "Analyse anyway" button.
Results: abnormality findings with confidence score (0-100%), severity (none/mild/moderate/severe), location, description, Grad-CAM style heat map (red/yellow = areas the AI focused on most, blue = low attention), overall severity score (0 = normal, 100 = critical), impression, differential diagnosis, recommendations, role-specific explanation and glossary.
AI engines: (1) specialist deep-learning models run inside LumenDx — chest X-ray: TorchXRayVision DenseNet-121 (18 thoracic pathologies, pre-trained on 8 public datasets); brain MRI: ResNet-18 (glioma, meningioma, pituitary tumour, no tumour); breast ultrasound: ResNet-18 (normal, benign, malignant); kidney CT: ResNet-18 (normal, cyst, stone, tumour). They produce probabilities and a true Grad-CAM heat map. (2) a vision language model from free providers (Groq, Google Gemini, OpenRouter, GitHub Models, Hugging Face, Cloudflare Workers AI; tried in order with automatic fallback) writes the narrative report and covers other anatomy. Results are fused; "Consensus" shows whether both agree. If no AI provider is available the specialist model alone is used; if neither applies an offline screening flags regions for review.
Progression: when a newer image of the same patient and modality is analysed, it is compared with the previous one: change in severity score in %, direction (improved/resolved = positive progression; worsened/new = negative progression; stable).
Similar cases: if other patients had a similar abnormality, LumenDx says how many anonymised cases matched - it never reveals who they are or any of their data.
Reports: "Download report" creates a professional PDF with patient details, study details, image quality, images + heat map, findings table, impression, progression, similar-case insight, explanation, glossary, signature lines and disclaimer.
Accounts: sign-up requires email OTP verification; login uses email + password; "Forgot password" sends an OTP to reset the password.
Important: AI output supports clinicians and is not a final diagnosis.`;

function describeAnalysis(analysis) {
  if (!analysis) return '';
  const findings = (analysis.findings || [])
    .map((f, i) => `${i + 1}. ${f.name} | ${f.location} | severity ${f.severity} | confidence ${f.confidence}% | ${f.description}`)
    .join('\n');
  return `
CURRENT ANALYSIS CONTEXT (the user is viewing this study; patient identity intentionally omitted):
Modality: ${MODALITIES[analysis.modality] || analysis.modality}; Body region: ${analysis.bodyRegion || 'n/a'}
Result: ${analysis.isNormal ? 'Normal' : 'Abnormal'}; Overall severity score ${analysis.overallSeverityScore}/100; Engine: ${analysis.engine}
Image quality: blur ${analysis.quality?.blurPercent}%, contrast ${analysis.quality?.contrast}, brightness ${analysis.quality?.brightness}
Findings:\n${findings || 'None'}
Impression: ${analysis.impression}
Differential: ${(analysis.differentialDiagnosis || []).join('; ')}
Recommendations: ${(analysis.recommendations || []).join('; ')}
Specialist CNN: ${analysis.modelInsights?.modelName ? `${analysis.modelInsights.modelName} — ${(analysis.modelInsights.predictions || []).map((p) => `${p.label} ${p.probability}%`).join(', ')}; agreement with vision AI: ${analysis.modelInsights.agreement}` : 'not used for this image'}
Progression: ${analysis.progression?.summary || 'n/a'}
Similar cases: ${analysis.similarCases?.message || 'n/a'}`;
}

const FALLBACK_ANSWERS = [
  { keys: ['upload'], answer: 'Only doctors and radiologists can upload. Go to "Upload Scan", search the patient by ID or name, review the details, tick "I have verified the patient details", choose the image type (X-Ray, CT, MRI or Ultrasound), select a 2-D image and click Upload.' },
  { keys: ['blur', 'quality'], answer: 'Before analysis LumenDx measures sharpness (blur %), brightness and contrast. Images more than 55% blurry fail the check; you can still click "Analyse anyway", but results should be interpreted with caution.' },
  { keys: ['heat', 'grad', 'cam'], answer: 'The heat map shows where the AI focused. Red and yellow areas received the most attention (usually the abnormality), blue areas received little attention.' },
  { keys: ['confidence'], answer: 'The confidence score (0-100%) expresses how certain the AI is about a finding. Higher is more certain, but every finding must be confirmed by a clinician.' },
  { keys: ['progress'], answer: 'Progression compares the latest analysis with the previous one of the same patient and image type. A decreasing severity score is positive progression (improving); an increasing score is negative progression (worsening).' },
  { keys: ['report', 'pdf'], answer: 'Open an analysed image and click "Download report" to get a professional PDF with findings, heat map, progression, recommendations and disclaimer.' },
  { keys: ['password', 'forgot', 'reset'], answer: 'On the login page click "Forgot password", enter your email, type the 6-digit OTP sent to you and choose a new password.' },
  { keys: ['similar'], answer: 'If other patients had a similar abnormality, LumenDx tells you how many anonymised cases matched. It never discloses their identity or data.' },
  { keys: ['severity', 'score'], answer: 'The overall severity score ranges from 0 (normal) to 100 (critical) and summarises the disease burden seen in the image.' },
];

/** Answers questions about the analysis on screen from its stored data (no LLM needed). */
function offlineAnalysisAnswer(text, analysis, user) {
  const findings = analysis.findings || [];
  const list = findings.map((f) => `- **${f.name}** — ${f.severity}, ${f.confidence}% confidence, ${f.location}`).join('\n');
  const result = analysis.isNormal
    ? 'The analysis found **no significant abnormality**.'
    : `The analysis found **${findings.length} finding${findings.length === 1 ? '' : 's'}**:\n${list}`;
  const score = `The overall severity score is **${analysis.overallSeverityScore}/100** (0 = normal, 100 = critical).`;

  if (/(next|step|recommend|what should|treatment|do now)/.test(text)) {
    return `Suggested next steps from this analysis:\n${(analysis.recommendations || []).map((r) => `- ${r}`).join('\n') || '- Discuss the result with your doctor.'}\n\nAlways confirm AI results with a qualified clinician.`;
  }
  if (/(progress|previous|compare|better|worse|improv)/.test(text)) {
    return analysis.progression?.summary || 'There is no earlier study of the same type to compare with yet.';
  }
  if (/(severity|score)/.test(text)) return `${score} It summarises how much abnormality the AI sees in this image.`;
  if (/(model|cnn|reliab|accura|trust)/.test(text) && analysis.modelInsights?.modelName) {
    const mi = analysis.modelInsights;
    return `This study was checked by **${mi.modelName}**${mi.accuracy ? ` (test accuracy ${Math.round(mi.accuracy * 1000) / 10}%)` : ''}. Its top outputs: ${(mi.predictions || []).slice(0, 3).map((p) => `${p.label} ${p.probability}%`).join(', ')}. Model accuracy on research data does not guarantee accuracy for every patient, so a clinician must confirm the result.`;
  }
  if (/(finding|each|abnormal|what is|what are|explain|mean|result|simple|understand)/.test(text)) {
    const explanation = analysis.explanations?.[user.role] || analysis.impression;
    const details = findings.map((f) => `- **${f.name}:** ${f.description}`).join('\n');
    return `${result}\n\n${score}\n\n${explanation || ''}${details ? `\n\nWhat each finding means:\n${details}` : ''}\n\nThis is AI-assisted information, not a diagnosis.`;
  }
  return null;
}

function offlineAnswer(message, analysis, user) {
  const text = message.toLowerCase();
  const hit = FALLBACK_ANSWERS.find((item) => item.keys.some((k) => text.includes(k)));
  // General concept questions (confidence, heat map, blur, upload, password…) get the FAQ answer;
  // questions about "this result" are answered from the analysis on screen.
  const conceptual = hit && !['severity', 'progress', 'report'].some((k) => hit.keys.includes(k));
  if (analysis && !conceptual) {
    const contextual = offlineAnalysisAnswer(text, analysis, user);
    if (contextual) return contextual;
  }
  return (
    hit?.answer ||
    'I am running in limited mode right now, so I can only answer common questions about uploading, analysis, image quality, heat maps, confidence scores, progression, reports and passwords. Please try again in a moment for a detailed answer.'
  );
}

async function answerQuestion({ message, history = [], user, analysis }) {
  const system = `You are "Lumi", the friendly expert assistant built into LumenDx.
You are talking to a ${ROLE_LABELS[user.role]} named ${user.fullName}.
Adapt depth and vocabulary to this role (patients: simple and reassuring; students: educational; researchers: technical; doctors/radiologists: clinical and concise).
You can explain the app, its features, reports, every parameter, medical terms and abnormalities in general.
Never disclose information about any other patient. Never claim to give a definitive diagnosis; encourage professional consultation for medical decisions.
Use short paragraphs and bullet points where useful. Keep answers under 250 words unless asked for more.
${APP_KNOWLEDGE}
${describeAnalysis(analysis)}`;

  const messages = [
    { role: 'system', content: system },
    ...history
      .filter((m) => m && ['user', 'assistant'].includes(m.role) && m.content)
      .slice(-10)
      .map((m) => ({ role: m.role, content: String(m.content).slice(0, 2000) })),
    { role: 'user', content: message },
  ];

  if (aiClient.isConfigured()) {
    try {
      const { content } = await aiClient.complete({ messages, task: 'chat', temperature: 0.4, maxTokens: 700 });
      return { reply: content.trim(), mode: 'ai' };
    } catch (error) {
      console.warn(`Chatbot falling back to offline answers: ${error.message}`);
    }
  }
  return { reply: offlineAnswer(message, analysis, user), mode: 'offline' };
}

module.exports = { answerQuestion };
