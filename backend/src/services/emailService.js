const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

async function sendEmail({ to, toName, subject, html, text }) {
  if (!env.brevo.apiKey || !env.brevo.senderEmail) {
    if (env.isProduction) throw new ApiError(503, 'Email service is not configured');
    console.warn(`[email:dev] Brevo not configured. Email to ${to}: ${subject}\n${text}`);
    return { delivered: false, devMode: true };
  }

  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(BREVO_URL, {
        method: 'POST',
        headers: { 'api-key': env.brevo.apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { email: env.brevo.senderEmail, name: env.brevo.senderName },
          to: [{ email: to, name: toName || to }],
          subject,
          htmlContent: html,
          textContent: text,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (response.ok) return { delivered: true };
      lastError = new Error(`Brevo responded ${response.status}: ${await response.text()}`);
      if (response.status < 500 && response.status !== 429) break;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 800 * attempt));
  }
  console.error('Email delivery failed:', lastError?.message);
  throw new ApiError(502, 'We could not send the email right now. Please try again shortly.');
}

module.exports = { sendEmail };
