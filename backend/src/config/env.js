require('dotenv').config();

const splitList = (value, fallback = []) =>
  value ? value.split(',').map((item) => item.trim()).filter(Boolean) : fallback;


const intervalMs = (name, fallback) => Number(process.env[`${name}_MIN_INTERVAL_MS`]) || fallback;

/** Free, OpenAI-compatible providers. Models can be overridden with <PREFIX>_VISION_MODELS / <PREFIX>_CHAT_MODELS. */
const PROVIDER_DEFS = [
  {
    id: 'groq', name: 'Groq', prefix: 'GROQ', baseUrl: 'https://api.groq.com/openai/v1', minIntervalMs: 2100,
    vision: ['qwen/qwen3.8-27b'],
    chat: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'],
  },
  {
    id: 'gemini', name: 'Gemini', prefix: 'GEMINI', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', minIntervalMs: 4100,
    vision: ['gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemma-4-31b-it'],
    chat: ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest'],
  },
  {
    id: 'openrouter', name: 'OpenRouter', prefix: 'OPENROUTER', baseUrl: 'https://openrouter.ai/api/v1', minIntervalMs: 3100,
    vision: ['nvidia/nemotron-3.5-super-vl:free', 'google/gemma-4-31b-it:free', 'google/gemma-4-26b-a4b-it:free', 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free'],
    chat: ['nvidia/nemotron-3.5-lightning:free', 'google/gemma-4-31b-it:free'],
    supportsJsonMode: false,
    extraHeaders: { 'HTTP-Referer': 'https://lumendx.vercel.app', 'X-Title': 'LumenDx' },
  },
  {
    id: 'github', name: 'GitHub Models', prefix: 'GITHUB_MODELS', baseUrl: 'https://models.github.ai/inference', minIntervalMs: 4100,
    vision: ['openai/gpt-4o-mini', 'openai/gpt-4.1-mini', 'meta/Llama-4-Scout-17B-16E-Instruct'],
    chat: ['openai/gpt-4o-mini', 'openai/gpt-4.1-mini'],
  },
  {
    id: 'cerebras', name: 'Cerebras', prefix: 'CEREBRAS', baseUrl: 'https://api.cerebras.ai/v1', minIntervalMs: 2100,
    vision: [], // text only
    chat: ['llama-3.3-70b', 'llama3.1-8b', 'qwen-3-32b'],
  },
  {
    id: 'huggingface', name: 'Hugging Face', prefix: 'HF', baseUrl: 'https://router.huggingface.co/v1', minIntervalMs: 2100,
    vision: ['google/gemma-3-27b-it', 'Qwen/Qwen2.5-VL-7B-Instruct'],
    chat: ['meta-llama/Llama-3.3-70B-Instruct', 'Qwen/Qwen2.5-72B-Instruct'],
    supportsJsonMode: false,
  },
  {
    id: 'cloudflare', name: 'Cloudflare Workers AI', prefix: 'CLOUDFLARE',
    baseUrl: process.env.CLOUDFLARE_ACCOUNT_ID
      ? `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/v1`
      : '',
    minIntervalMs: 1100,
    vision: ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/meta/llama-3.2-11b-vision-instruct'],
    chat: ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct'],
    supportsJsonMode: false,
  },
];

function buildProviders() {
  const order = splitList(process.env.AI_PROVIDER_ORDER, PROVIDER_DEFS.map((p) => p.id));
  return order
    .map((id) => PROVIDER_DEFS.find((p) => p.id === id.toLowerCase()))
    .filter(Boolean)
    .map((p) => ({
      id: p.id,
      name: p.name,
      baseUrl: p.baseUrl,
      supportsJsonMode: p.supportsJsonMode,
      extraHeaders: p.extraHeaders,
      apiKeys: splitList(process.env[`${p.prefix}_API_KEYS`] || process.env[`${p.prefix}_API_KEY`]),
      visionModels: splitList(process.env[`${p.prefix}_VISION_MODELS`], p.vision),
      chatModels: splitList(process.env[`${p.prefix}_CHAT_MODELS`], p.chat),
      minIntervalMs: intervalMs(p.prefix, p.minIntervalMs),
    }));
}

const env = {
  appName: 'LumenDx',
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  clientUrls: splitList(process.env.CLIENT_URL, ['http://localhost:5173']),
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  brevo: {
    apiKey: process.env.BREVO_API_KEY,
    senderEmail: process.env.BREVO_SENDER_EMAIL,
    senderName: process.env.BREVO_SENDER_NAME || 'LumenDx',
  },
  ai: {
    // Providers are tried in this order; one is enabled as soon as its key is set.
    providers: buildProviders(),
  },
  upload: {
    maxFileSizeBytes: 15 * 1024 * 1024,
  },
};

const missing = ['mongoUri', 'jwtSecret'].filter((key) => !env[key]);
if (missing.length) {
  // eslint-disable-next-line no-console
  console.error(`Missing required environment variables: ${missing.join(', ')}. See backend/.env.example`);
  process.exit(1);
}

module.exports = env;
