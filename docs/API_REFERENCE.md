# API Reference

> REST API served by the backend under `/api`. All bodies are JSON unless stated otherwise.

[← Back to README](../README.md)

**Base URL** – local: `http://localhost:5000/api` · production: `https://<your-service>.onrender.com/api`
**Authentication** – `Authorization: Bearer <JWT>` (token returned by `/auth/login` and `/auth/verify-email`, valid 7 days by default).
**Errors** – `{ "message": "Human readable", "details": { ... } }` with an appropriate HTTP status.

| Status | Meaning |
|---|---|
| 400 | Validation error |
| 401 | Missing / invalid / expired token, wrong credentials |
| 403 | Role not allowed, record not yours, or `EMAIL_NOT_VERIFIED` |
| 404 | Not found |
| 409 | Duplicate (email already registered, patient email exists) |
| 422 | `QUALITY_CHECK_FAILED` (image below analysis threshold) |
| 429 | Rate limit / OTP cool-down |
| 502/503 | Email service unavailable |

---

## Public

| Method | Path | Description |
|---|---|---|
| GET | `/health` | `{ status, service, database, time }` – used by UptimeRobot |
| GET | `/models` | Catalogue of bundled specialist models (name, modality, classes, metrics) |

## Authentication `/auth`

| Method | Path | Body | Result |
|---|---|---|---|
| POST | `/auth/register` | `fullName, email, password, role, phone?, organization?, specialization?, licenseNumber?` | 201 – OTP emailed |
| POST | `/auth/verify-email` | `email, otp` | `{ token, user }` |
| POST | `/auth/resend-otp` | `email, purpose: "signup" \| "reset"` | 200 |
| POST | `/auth/login` | `email, password` | `{ token, user }` or 403 `details.code = EMAIL_NOT_VERIFIED` |
| POST | `/auth/forgot-password` | `email` | 200 (same response whether or not the email exists) |
| POST | `/auth/reset-password` | `email, otp, newPassword` | 200 |
| GET | `/auth/me` | – | `{ user }` |
| PUT | `/auth/me` | `fullName?, phone?, organization?, specialization?, licenseNumber?` | `{ user }` |
| PUT | `/auth/me/password` | `currentPassword, newPassword` | 200 |

Roles: `doctor`, `radiologist`, `patient`, `medical_student`, `researcher`.
Rate limits: register/resend/forgot – 10 per 15 min per IP; login/verify/reset – 40 per 15 min.

## Patients `/patients` (signed in)

| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/patients?search=&page=&limit=` | all | Patients get only their own record; students/researchers search by ID only and receive de-identified data |
| POST | `/patients` | doctor, radiologist | Creates `LDX-000001`-style ID |
| GET | `/patients/:id` | all (scoped) | |
| PUT | `/patients/:id` | doctor, radiologist | |
| GET | `/patients/:id/timeline` | all (scoped) | Analyses in date order for the trend chart |

## Images `/images` (signed in)

| Method | Path | Roles | Notes |
|---|---|---|---|
| POST | `/images` | doctor, radiologist | `multipart/form-data`: `image` (file), `patientId`, `patientDetailsVerified="true"`, `modality` (`xray\|ct\|mri\|ultrasound`), `bodyPart?`, `studyDate?`, `clinicalNotes?` |
| GET | `/images?patientId=&modality=&page=&limit=` | all (scoped) | Includes latest analysis summary |
| GET | `/images/:id` | all (scoped) | |
| GET | `/images/:id/file[?download=1]` | all (scoped) | Streams the original file |
| DELETE | `/images/:id` | uploader | Also deletes analyses and heat maps |

## Analyses `/analyses` (signed in)

| Method | Path | Notes |
|---|---|---|
| POST | `/analyses/image/:imageId` | Body `{ force?: boolean, reanalyse?: boolean }`. Returns the existing analysis unless `reanalyse` is allowed. 422 with `details.quality` when quality fails and `force` is not set. 20 requests/min/IP |
| GET | `/analyses/:id` | Analysis tailored to the role (`explanationForYou`; clinicians get all `explanations`) |
| GET | `/analyses/:id/heatmap[?download=1]` | PNG |
| GET | `/analyses/:id/report[?download=1]` | PDF |

### Analysis object (main fields)
```jsonc
{
  "_id": "…", "reportNumber": "LDX-R-20261201-00001",
  "modality": "xray", "bodyRegion": "Chest (PA view)",
  "engine": "Groq qwen/qwen3.8-27b + TorchXRayVision DenseNet-121 (all datasets)",
  "engineMode": "ai | specialist | offline",
  "quality": { "blurPercent": 12, "sharpnessScore": 88, "brightness": 45, "contrast": 52, "passed": true, "issues": [] },
  "qualityOverridden": false,
  "isNormal": false, "primaryFinding": "Pneumonia", "overallSeverityScore": 58,
  "findings": [{ "name": "Pneumonia", "confidence": 74, "severity": "moderate", "location": "Right lower zone",
                 "description": "…", "region": { "x": 0.14, "y": 0.43, "width": 0.29, "height": 0.29 }, "source": "consensus" }],
  "modelInsights": { "modelName": "…", "accuracy": null, "agreement": "agree",
                     "predictions": [{ "label": "Pneumonia", "probability": 71.2, "normal": false }] },
  "impression": "…", "differentialDiagnosis": ["…"], "recommendations": ["…"],
  "explanationForYou": "…", "keyTerms": [{ "term": "…", "meaning": "…" }],
  "progression": { "hasBaseline": true, "previousScore": 70, "currentScore": 58, "changePercent": -17.1,
                   "direction": "improved", "progressionType": "positive", "summary": "…", "details": ["…"] },
  "similarCases": { "found": true, "count": 2, "matchedFinding": "Pneumonia", "averageSimilarity": 68, "message": "…" }
}
```

## Dashboard & chat

| Method | Path | Notes |
|---|---|---|
| GET | `/dashboard` | `{ stats, byModality, recentImages }`, scoped to role |
| POST | `/chat` | `{ message, history?: [{role, content}], analysisId? }` → `{ reply, mode: "ai" \| "offline" }`. 20 requests/min/IP |
