/**
 * Multi-provider AI client (free tiers only - no Mistral).
 *
 * Every provider below exposes an OpenAI-compatible /chat/completions endpoint, so one
 * request format works everywhere. A provider is enabled simply by setting its key(s).
 *
 *  - Tries providers in AI_PROVIDER_ORDER, each with its own model list (vision / chat).
 *  - Several comma-separated keys per provider are rotated to multiply free quotas.
 *  - Honours a per-provider minimum interval between requests (per-second limits).
 *  - 429 (rate / daily limit), 401/402/403 (bad key / no quota) put that key on cooldown
 *    and the client moves straight on to the next key / provider instead of waiting.
 * Callers must still handle the final failure (services fall back to offline logic).
 */
const env = require('../config/env');

const REQUEST_TIMEOUT_MS = 90000;
const MAX_ROUNDS = 2;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Per-provider request queue so the per-second limit of each provider is respected. */
const queues = new Map();
function enqueue(provider, task) {
  const state = queues.get(provider.id) || { tail: Promise.resolve(), last: 0 };
  queues.set(provider.id, state);
  const run = state.tail.then(async () => {
    const wait = state.last + provider.minIntervalMs - Date.now();
    if (wait > 0) await sleep(wait);
    state.last = Date.now();
    return task();
  });
  state.tail = run.catch(() => undefined);
  return run;
}

const cooldownUntil = new Map(); // `${provider}:${key}` -> timestamp
const keyIndex = new Map();
const coolKey = (provider, key) => `${provider.id}:${key}`;

function availableKey(provider) {
  const keys = provider.apiKeys;
  const start = keyIndex.get(provider.id) || 0;
  for (let i = 0; i < keys.length; i += 1) {
    const candidate = keys[(start + i) % keys.length];
    if ((cooldownUntil.get(coolKey(provider, candidate)) || 0) <= Date.now()) {
      keyIndex.set(provider.id, (start + i + 1) % keys.length);
      return candidate;
    }
  }
  return null; // every key of this provider is cooling down
}

function enabledProviders() {
  return env.ai.providers.filter((p) => p.apiKeys.length > 0 && p.baseUrl);
}

function isConfigured() {
  return enabledProviders().length > 0;
}

async function callOnce({ provider, apiKey, model, messages, json, temperature, maxTokens }) {
  const response = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(provider.extraHeaders || {}),
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      ...(json && provider.supportsJsonMode !== false ? { response_format: { type: 'json_object' } } : {}),
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    const error = new Error(`${provider.name} ${response.status}: ${(await response.text()).slice(0, 300)}`);
    error.status = response.status;
    error.retryAfter = Number(response.headers.get('retry-after')) || 0;
    throw error;
  }
  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error(`${provider.name} returned an empty response`);
  return typeof content === 'string' ? content : content.map((part) => part.text || '').join('');
}

/**
 * @param {{messages: object[], task: 'vision'|'chat', json?: boolean, temperature?: number, maxTokens?: number}} options
 * @returns {Promise<{content: string, model: string, provider: string}>}
 */
async function complete({ messages, task = 'chat', json = false, temperature = 0.2, maxTokens = 2500 }) {
  const providers = enabledProviders();
  if (!providers.length) throw new Error('No AI provider key configured');
  let lastError;

  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    for (const provider of providers) {
      const models = task === 'vision' ? provider.visionModels : provider.chatModels;
      for (const model of models) {
        const apiKey = availableKey(provider);
        if (!apiKey) break; // provider exhausted for now - next provider
        try {
          const content = await enqueue(provider, () =>
            callOnce({ provider, apiKey, model, messages, json, temperature, maxTokens }),
          );
          return { content, model, provider: provider.name };
        } catch (error) {
          lastError = error;
          const id = coolKey(provider, apiKey);
          if (error.status === 429 && /Provider returned error|temporarily rate-limited upstream/i.test(error.message)) {
            // OpenRouter: this free model is busy upstream - the key itself is fine, try the next model
          } else if (error.status === 429) {
            // per-minute limit -> short cooldown; daily limit usually sends a long retry-after
            cooldownUntil.set(id, Date.now() + Math.max(error.retryAfter * 1000, 30 * 1000));
          } else if ([401, 402, 403].includes(error.status)) {
            cooldownUntil.set(id, Date.now() + 60 * 60 * 1000); // invalid key / no quota
          }
          // 400/404/422 = model unavailable or rejects this input -> just try the next model
          console.warn(`[ai] ${provider.name} ${model} failed: ${error.message}`);
        }
      }
    }
    if (round < MAX_ROUNDS - 1) await sleep(1500);
  }
  throw lastError || new Error('Every AI provider failed');
}

/** Extracts a JSON object even when the model wraps it in markdown fences. */
function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    const match = String(text).match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error('AI response was not valid JSON');
  }
}

module.exports = { complete, parseJson, isConfigured, enabledProviders };
