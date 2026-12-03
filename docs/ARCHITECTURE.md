# Architecture

> How LumenDx is put together, how a request flows through it, and why each technology was chosen.

[← Back to README](../README.md)

---

## 1. Bird's-eye view

```mermaid
flowchart LR
    subgraph Client["Browser"]
        UI["React SPA<br/>(Vercel)"]
    end

    subgraph API["LumenDx API — Node.js / Express (Render)"]
        R["REST routes<br/>/api/*"]
        MW["Middleware<br/>JWT · roles · rate limits · upload"]
        C["Controllers"]
        S["Services"]
        ONNX["ONNX Runtime<br/>specialist CNNs"]
    end

    subgraph Cloud["Free cloud services"]
        DB[("MongoDB Atlas<br/>documents + GridFS files")]
        MI["Free AI providers<br/>vision + chat LLM"]
        BR["Brevo<br/>transactional email"]
        UR["UptimeRobot<br/>keep-alive ping"]
    end

    UI -- "HTTPS + JWT" --> R --> MW --> C --> S
    S --> ONNX
    S --> DB
    S --> MI
    S --> BR
    UR -- "GET /api/health every 5 min" --> R
```

| Layer | Technology | Hosted on (free) | Why |
|---|---|---|---|
| Frontend | React 18, Vite 5, React Router 6, lucide-react icons, plain CSS design system | **Vercel** | Static SPA, global CDN, zero config |
| Backend | Node.js 20, Express 4 | **Render** | Simple always-on web service, Git deploys |
| Database | MongoDB (Mongoose ODM) | **MongoDB Atlas M0** | Nested analysis documents + **GridFS** for image files in the same free DB |
| File storage | GridFS bucket `medicalFiles` | Atlas | Render's free disk is wiped on every restart |
| Deep learning | ONNX Runtime (Node), 4 bundled `.onnx` models | Inside the API | No GPU / Python server needed, fits in 512 MB RAM |
| Vision LLM & chatbot | OpenAI-compatible APIs: Groq, Gemini, OpenRouter, GitHub Models, Cerebras, Hugging Face, Cloudflare Workers AI | **Free tiers**, tried in `AI_PROVIDER_ORDER` | Free vision-capable LLMs; several providers multiply the daily allowance |
| Email | Brevo transactional API | **Brevo free** (300 emails/day) | OTP for sign-up and password reset |
| Image processing | sharp (libvips) | Inside the API | Fast resizing, quality metrics, heat-map rendering |
| PDF | PDFKit | Inside the API | Vector, print-quality reports without a headless browser |
| Monitoring | UptimeRobot | **UptimeRobot free** | Prevents Render free instance from sleeping |

---

## 2. Repository layout

```
Healsync/
├── README.md                ← project overview + navigation
├── DEPLOYMENT.md            ← beginner-friendly deployment guide
├── render.yaml              ← Render blueprint
├── docs/                    ← all documentation (this folder)
├── backend/
│   ├── ml-models/           ← bundled ONNX models + metadata JSON (committed to GitHub)
│   └── src/
│       ├── server.js        ← process entry: HTTP server + DB connect
│       ├── app.js           ← Express app: security, CORS, routes, errors
│       ├── config/          ← env.js (validated config), database.js (retrying connect)
│       ├── models/          ← Mongoose schemas
│       ├── middleware/      ← authenticate, authorizeRoles, imageUpload, rateLimiters, errorHandler
│       ├── routes/          ← URL → controller mapping
│       ├── controllers/     ← request/response logic
│       ├── services/        ← business logic & integrations (see §4)
│       └── utils/           ← roles, validators, privacy serialiser, ApiError
├── frontend/
│   └── src/
│       ├── main.jsx / App.jsx      ← bootstrapping + routes
│       ├── api/                    ← fetch wrapper (auth, retries) + typed API functions
│       ├── context/                ← AuthContext (session), ChatContext (chatbot ↔ page)
│       ├── hooks/                  ← useProtectedFileUrl (authenticated image blobs)
│       ├── components/             ← layout, common, analysis, patients, images, chat
│       ├── pages/                  ← one file per screen
│       └── styles/global.css       ← design tokens + all component styles
└── ml/
    ├── requirements.txt
    └── scripts/             ← download datasets, export pre-trained model, train specialists
```

---

## 3. Backend request pipeline

```mermaid
sequenceDiagram
    participant B as Browser
    participant E as Express
    participant M as Middleware
    participant C as Controller
    participant S as Service
    participant D as MongoDB

    B->>E: POST /api/images (multipart, Bearer JWT)
    E->>M: helmet · CORS · compression · apiLimiter
    M->>M: authenticate (verify JWT, load user)
    M->>M: authorizeRoles('doctor','radiologist')
    M->>M: imageUpload (multer, 15 MB, mime filter)
    M->>C: imageController.uploadImage
    C->>S: assertTwoDimensionalImage · assessImageQuality
    C->>S: storageService.saveBuffer → GridFS
    C->>D: MedicalImage.create(...)
    C-->>B: 201 { image }
    Note over E: Any thrown ApiError → errorHandler → JSON { message, details }
```

**Conventions**

* Every async handler is wrapped in `asyncHandler` so rejected promises reach the central `errorHandler`.
* Errors are thrown as `ApiError(status, message, details)`; the frontend shows `message` in a toast and uses `details.code` for special flows (`EMAIL_NOT_VERIFIED`, `QUALITY_CHECK_FAILED`).
* Responses that contain patients always pass through `serialisePatient(patient, user)` which removes identity fields for medical students and researchers.

---

## 4. Services (business logic)

| Service | Responsibility |
|---|---|
| `otpService` | Generates 6-digit OTPs (`crypto.randomInt`), stores an **HMAC hash** only, 10-min TTL index, 45-s resend cooldown, 5 attempts max, timing-safe compare |
| `emailService` / `emailTemplates` | Brevo HTTP API with 3 retries; branded HTML email; prints email to console in development when Brevo is not configured |
| `storageService` | GridFS save/read/stream/delete |
| `imageQualityService` | Rejects multi-frame / 3-D files; computes blur % (variance of Laplacian, calibrated per modality), brightness, contrast, pass/fail |
| `specialistModelService` | Loads ONNX models lazily, chooses the model for the modality/anatomy, pre-processes, runs inference, returns probabilities + class activation maps |
| `aiClient` | `complete({messages, task, json})` → `{content, model, provider}`; providers tried in `AI_PROVIDER_ORDER`, per-provider rate-limit queue, multi-key rotation with cool-downs (429 → retry-after or 30 s; 401/402/403 → 1 h), model fall-back list (400/404/422 → next model), 90-s timeout, JSON extraction |
| `aiAnalysisService` | The analysis pipeline: specialist CNN → vision LLM (with CNN evidence) → fusion → fall-backs |
| `heatmapService` | Renders the Grad-CAM heat map (real CAM from CNN; region-based attention for LLM-only findings), jet colour map, region outlines |
| `imageFeatureService` | 96-number de-identified image descriptor used for similar-case search |
| `progressionService` | Compares with the patient's previous study of the same modality → % change, direction, per-finding changes |
| `similarityService` | Finds similar abnormalities in *other* patients and returns only an anonymous count |
| `reportService` | Builds the multi-page branded PDF report |
| `chatbotService` | "Lumi" assistant: role-aware system prompt + app knowledge + current analysis context; offline FAQ fall-back |
| `accessService` | Central row-level access rules (patients only see their own records) |

---

## 5. The analysis pipeline

```mermaid
flowchart TD
    A["User clicks Analyse"] --> Q{"Quality passed?<br/>(stored at upload)"}
    Q -- "No & not forced" --> QF["422 QUALITY_CHECK_FAILED<br/>UI shows blur % + 'Analyse anyway'"]
    Q -- "Yes / forced" --> SP["Specialist CNN<br/>(ONNX, if modality + anatomy match)"]
    SP --> LLM["Vision LLM, free providers<br/>prompt includes CNN probabilities"]
    LLM -->|success| V{"LLM confirms<br/>anatomy fits CNN?"}
    V -- yes --> F["Fusion<br/>consensus findings, agreement flag"]
    V -- no --> L["LLM result only"]
    LLM -->|all keys/models failed| SO{"CNN result?"}
    SO -- yes --> CO["CNN-only result<br/>engineMode = specialist"]
    SO -- no --> OF["Offline screening<br/>engineMode = offline"]
    F & L & CO & OF --> H["Heat map (GridFS)"]
    H --> P["Progression vs previous study"]
    P --> SC["Similar-case search (anonymous)"]
    SC --> SAVE["Analysis document saved<br/>report number assigned"]
```

Details are in [AI_MODELS.md](AI_MODELS.md).

**Concurrency:** an in-memory `inFlight` map ensures that two clicks on *Analyse* for the same image share one pipeline run.
**Re-analysis** replaces the previous analysis of the same image (so progression always compares *different* studies).

---

## 6. Frontend architecture

```mermaid
flowchart TD
    main["main.jsx<br/>BrowserRouter · AuthProvider · ChatProvider · Toaster"] --> App["App.jsx routes"]
    App --> G["GuestOnly → Login / Signup / Forgot password"]
    App --> RA["RequireAuth → AppLayout (sidebar, topbar, Lumi chat)"]
    RA --> D["Dashboard"]
    RA --> P["Patients / Patient detail"]
    RA --> U["Upload scan (doctor, radiologist)"]
    RA --> L["Scan library"]
    RA --> IA["Image analysis"]
    RA --> M["AI models"]
    RA --> PR["Profile"]
```

* **Session** – JWT stored in `localStorage`; `AuthContext` restores it on load via `GET /auth/me`. A `401` anywhere dispatches `lumendx:unauthorized` → automatic logout.
* **Authenticated images** – `<img>` tags cannot send headers, so `useProtectedFileUrl` fetches the file as a blob and creates an object URL (revoked on unmount).
* **Cold starts** – `httpClient` retries network errors and 502/503 responses, so the UI survives a sleeping Render instance.
* **Chat context** – the analysis page registers the current analysis in `ChatContext`; Lumi sends its id so answers are about *this* study.
* **Role-aware UI** – navigation, buttons and pages are filtered by role; the server enforces the same rules independently.

---

## 7. Resilience — "the app never stops"

| Failure | What happens |
|---|---|
| AI rate / daily limit (HTTP 429) | Per-provider queue spaces calls; key goes on cool-down (retry-after or 30 s); next key/provider is used immediately |
| A model rejects the input (400/404/422) | Next model in that provider's list (`<PREFIX>_VISION_MODELS`) is tried |
| All AI providers unavailable | Analysis falls back to the specialist CNN; if no CNN applies, to offline screening. Chatbot falls back to an offline FAQ. Users can **Re-analyse** later |
| Specialist model error | Logged; analysis continues with the vision LLM only |
| MongoDB connection drop | Mongoose auto-reconnects; initial connection retries forever with back-off |
| Brevo error | 3 retries; clear error message to the user, who can press *Resend code* |
| Render instance asleep | UptimeRobot keeps it awake; frontend retries while it wakes up |
| Unexpected exception | Caught by the error middleware; `unhandledRejection` / `uncaughtException` are logged instead of crashing the process |

---

## 8. Performance & limits on free tiers

* ONNX sessions load **lazily** (first analysis of that modality) and are cached; each uses 2 intra-op threads.
* The four models total ≈ 160 MB on disk; RAM per loaded model ≈ 50–120 MB.
* Images up to 15 MB; analysed copies are down-scaled to ≤ 1024 px for the vision LLM and 224 px for the CNNs.
* MongoDB Atlas M0 = 512 MB storage ≈ 500–1000 compressed scans with heat maps.
