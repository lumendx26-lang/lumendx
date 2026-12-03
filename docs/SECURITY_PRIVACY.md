# Security & Privacy

[← Back to README](../README.md)

## Authentication
* Passwords hashed with **bcrypt** (cost 12); minimum 8 characters with letters and numbers.
* **Email OTP** for sign-up and password reset: 6 digits from `crypto.randomInt`, stored only as an **HMAC-SHA256** hash, 10-minute expiry (MongoDB TTL index), 45-second resend cool-down, 5 attempts, timing-safe comparison.
* "Forgot password" returns the same response for known and unknown emails (no account enumeration).
* Stateless **JWT** (HS256, 7-day default). On `401` the frontend logs the user out.

## Authorisation (server-side)
* `authorizeRoles(...)` guards clinician-only routes (create/edit patients, upload, delete).
* `accessService` scopes every patient/image/analysis query: a patient can only reach records linked to their own account.
* `serialisePatient` removes name, date of birth, email, phone, address, history and allergies for **medical students and researchers**, who see `Anonymised Patient LDX-…`. They can only search by case ID.
* Similar-case search returns only a **count and a finding label** — never another patient's identity, images or dates.
* Only the uploader can delete a scan.

## Transport & HTTP hardening
* HTTPS everywhere (Vercel and Render provide TLS).
* `helmet` security headers, strict **CORS** allow-list (`CLIENT_URL` + `*.vercel.app` previews), JSON body limit 1 MB.
* Rate limits: whole API 1000 / 15 min, auth 40 / 15 min, OTP 10 / 15 min, AI 20 / min per IP.
* Uploads: memory storage, 15 MB limit, MIME allow-list, decoded with sharp, multi-frame files rejected.

## Data sent to third parties
| Service | What is sent | What is **not** sent |
|---|---|---|
| AI providers (whichever of Groq, Gemini, OpenRouter, GitHub Models, Cerebras, Hugging Face, Cloudflare are configured) | Down-scaled image, modality, body part, clinical notes, specialist model output; chatbot questions + analysis summary | Patient name, ID, DOB, contact details |
| Brevo | Recipient email, name and OTP | Medical data |

> **Important:** on some free tiers (e.g. Gemini's free tier, some OpenRouter `:free` models) requests may be used by the provider to improve their models (check the current terms in each provider's console and opt out where available). **Do not write identifying information in "Clinical notes".** For real patient data use a paid plan with a data-processing agreement, or self-host a model.

## Compliance note
LumenDx is a technical demonstration of an AI-assisted imaging workflow. It is **not** a certified medical device and has not been validated for clinical use. Before handling real patient data you need: a legal basis and consent, a data-processing agreement with each provider, encryption-at-rest policies, audit logging, data-retention rules, and compliance with your jurisdiction's laws (e.g. India's DPDP Act 2023, HIPAA in the US, GDPR in the EU).

## Secrets
* Never commit `.env` files (they are in `.gitignore`).
* Generate `JWT_SECRET` with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
* Rotate keys immediately if they leak (Render → Environment).
