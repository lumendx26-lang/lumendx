# Development Guide

> Running LumenDx locally, configuration reference, code conventions, and how to retrain the AI models.

[← Back to README](../README.md)

## 1. Prerequisites
* Node.js **18.17+** (20 LTS recommended)
* A MongoDB connection string (free Atlas cluster, or local `mongodb://127.0.0.1:27017/lumendx`)
* Optional: Brevo and AI provider keys (the app runs without them; see below)
* Optional, only for retraining models: Python 3.10+

## 2. Run locally
```bash
# backend
cd backend
cp .env.example .env          # Windows: copy .env.example .env
npm install
npm run dev                   # nodemon-style watch via `node --watch`

# frontend (second terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                   # http://localhost:5173
```

| Missing key | Behaviour in development |
|---|---|
| `BREVO_*` | OTP emails are printed to the backend console |
| all AI `*_API_KEYS` | Specialist CNNs + offline screening only; chatbot uses offline FAQ |

## 3. Environment variables

### Backend (`backend/.env`)
| Variable | Required | Default | Description |
|---|:-:|---|---|
| `PORT` | | 5000 | Render sets this automatically |
| `NODE_ENV` | | development | `production` hides internal error messages |
| `CLIENT_URL` | ✅ prod | `http://localhost:5173` | Comma-separated allowed frontend origins |
| `MONGODB_URI` | ✅ | — | MongoDB connection string incl. database name |
| `JWT_SECRET` | ✅ | — | Long random secret |
| `JWT_EXPIRES_IN` | | `7d` | Token lifetime |
| `BREVO_API_KEY` | ✅ prod | — | Brevo API key |
| `BREVO_SENDER_EMAIL` | ✅ prod | — | Verified sender |
| `BREVO_SENDER_NAME` | | LumenDx | |
| `AI_PROVIDER_ORDER` | | `groq,gemini,openrouter,github,cerebras,huggingface,cloudflare` | Providers tried in order |
| `GROQ_API_KEYS`, `GEMINI_API_KEYS`, `OPENROUTER_API_KEYS`, `GITHUB_MODELS_API_KEYS`, `CEREBRAS_API_KEYS` (chat only), `HF_API_KEYS`, `CLOUDFLARE_API_KEYS` | recommended (at least one) | — | Setting a provider's keys enables it; several comma-separated keys are rotated |
| `CLOUDFLARE_ACCOUNT_ID` | with Cloudflare | — | Required together with `CLOUDFLARE_API_KEYS` |
| `<PREFIX>_VISION_MODELS` / `<PREFIX>_CHAT_MODELS` | | per provider, see [AI_MODELS.md](AI_MODELS.md#7-free-ai-providers-and-limits) | Override model lists (tried in order) |
| `<PREFIX>_MIN_INTERVAL_MS` | | per provider (1100–4100) | Gap between calls to that provider |
| `MAX_LOADED_MODELS` | | 2 | ONNX models kept in RAM simultaneously |

### Frontend (`frontend/.env`)
| Variable | Description |
|---|---|
| `VITE_API_URL` | Backend URL **including** `/api` |

## 4. Code conventions
* **Backend:** CommonJS, `routes → controllers → services`. Throw `ApiError`; wrap handlers with `asyncHandler`. Put access rules in `accessService`, privacy in `utils/privacy.js`.
* **Frontend:** function components + hooks, one page per file in `pages/`, reusable UI in `components/`, all HTTP via `api/lumenApi.js`, styling via the design tokens in `styles/global.css` (light theme, `--primary`, `--teal`…).
* Names describe purpose (`imageQualityService`, `UploadScanPage`, `SeverityTrendChart`).

## 5. Automated tests
```bash
cd backend
npm install        # includes dev dependency mongodb-memory-server (downloads a MongoDB binary once)
npm test
```
* `tests/e2e.test.js` – starts the real API against an **in-memory MongoDB** and walks through every feature: OTP sign-up, login, password reset, validation, patient creation, upload rules, blur quality gate + *analyse anyway*, specialist-model analysis, heat map PNG, PDF report, progression, anonymous similar cases, patient/student privacy, chatbot, dashboard, profile and deletion rights (16 tests).
* `tests/fusion.test.js` – simulates AI provider responses to verify CNN evidence in the prompt, consensus/disagreement flags, anatomy mismatch handling and fall-backs (4 tests).

## 6. Regenerating the PDF documentation
`docs/LumenDx_Product_Documentation.pdf` and `docs/LumenDx_User_Walkthrough.pdf` are built from `docs/tools/*.html` with real screenshots of the running app:
```bash
pip install playwright pymupdf pillow && python -m playwright install chromium
# start the local stack (npm run db:local, backend: node src/server.js > backend.log 2>&1, frontend: npm run dev) and seed demo data
python docs/tools/capture_screenshots.py path/to/backend.log   # ~56 screenshots → docs/assets/screenshots
python docs/tools/build_pdfs.py                                 # → the two PDFs
```

## 7. Useful checks
```bash
cd frontend && npm run build                    # production build must succeed
curl http://localhost:5000/api/health           # API up?
curl http://localhost:5000/api/models           # models loaded?
```

## 8. Re-creating / retraining the AI models
The trained models are already committed in `backend/ml-models/`. You only need this to reproduce or improve them.

```bash
python -m venv ml/.venv
# Windows: ml\.venv\Scripts\activate     macOS/Linux: source ml/.venv/bin/activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r ml/requirements.txt

# 1. Pre-trained chest X-ray model (downloads TorchXRayVision weights, exports ONNX)
python ml/scripts/export_chest_xray_model.py

# 2. Download training datasets (~1 GB) into ml/data/
python ml/scripts/download_datasets.py

# 3. Train the specialist models (CPU is fine; 10–45 min each) — or run all: python ml/scripts/train_all.py
python ml/scripts/train_specialist.py brain_mri --epochs 5
python ml/scripts/train_specialist.py breast_ultrasound --epochs 12
python ml/scripts/train_specialist.py kidney_ct --epochs 4
```
Each run writes `backend/ml-models/<task>.onnx` and `<task>.json` (classes, metrics, preprocessing). The backend picks them up on restart — no code change needed.

On Windows, if you see `UnicodeEncodeError`, run with `set PYTHONUTF8=1`.

### Adding a new specialist model
1. Add a task to `TASKS` in `ml/scripts/train_specialist.py` (classes, modality, anatomy keywords, dataset) and a loader in `load_samples`.
2. Train it. Any ONNX model with input `image` and outputs `probabilities` + `cams` plus a metadata JSON works.
3. The registry currently uses one model per modality (`registry.find(m => m.modality === modality)`); to support several per modality, select by keyword match in `specialistModelService.predict`.
