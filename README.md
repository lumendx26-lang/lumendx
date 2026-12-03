<div align="center">

<img src="frontend/public/favicon.svg" width="96" alt="LumenDx logo" />

# LumenDx

### *Illuminating every scan*

**AI-assisted medical imaging platform for doctors, radiologists, patients, medical students and researchers.**

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20-339933?logo=node.js&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)
![ONNX](https://img.shields.io/badge/ONNX-Runtime-005CED?logo=onnx&logoColor=white)
![Free AI](https://img.shields.io/badge/Free%20AI-Groq%20%7C%20Gemini%20%7C%20OpenRouter-FF7000)
![Cost](https://img.shields.io/badge/hosting-100%25%20free-0EA5A4)

[**🚀 Deploy it**](DEPLOYMENT.md) · [**📖 Features**](docs/FEATURES.md) · [**🏗 Architecture**](docs/ARCHITECTURE.md) · [**🧠 AI models**](docs/AI_MODELS.md) · [**🔌 API**](docs/API_REFERENCE.md)

</div>

---

## 📑 Table of contents

1. [What is LumenDx?](#-what-is-lumendx)
2. [Key features](#-key-features)
3. [Who can do what](#-who-can-do-what)
4. [How the AI works](#-how-the-ai-works)
5. [Tech stack](#-tech-stack)
6. [Project structure](#-project-structure)
7. [Quick start (local)](#-quick-start-local)
8. [Demo accounts](#-demo-accounts)
9. [Deployment](#-deployment)
10. [Documentation index](#-documentation-index)
11. [Disclaimer](#%EF%B8%8F-disclaimer)

---

## 💡 What is LumenDx?

LumenDx lets clinicians upload **2-D X-ray, CT, MRI and ultrasound images**, checks whether each image is sharp enough to analyse, and then runs **specialist deep-learning models together with a vision language model**. The result is a list of abnormalities with confidence scores, a **Grad-CAM heat map**, disease-progression tracking, anonymous similar-case insight and a **professional PDF report**. Patients, students and researchers see the same studies through privacy-safe, role-appropriate views, and **Lumi**, the built-in assistant, explains anything on screen.

Everything runs on **free tiers** (Vercel, Render, MongoDB Atlas, Brevo, free AI providers such as Groq and Gemini, UptimeRobot) and keeps working even when the external AI is rate-limited.

---

## ✨ Key features

| | Feature | Details |
|---|---|---|
| 🔐 | **Secure accounts** | Sign-up with **email OTP**, password login (no OTP), **forgot password via email OTP**, JWT sessions, bcrypt, rate limits |
| 👥 | **Five roles** | Doctor · Radiologist · Patient · Medical student · Researcher, each with its own permissions and AI explanations |
| 🧾 | **Safe upload workflow** | Pick patient by ID/name → review details → tick *verified* → choose X-Ray/CT/MRI/Ultrasound → upload (2-D only) |
| 🔍 | **Image quality gate** | Blur %, sharpness, brightness and contrast. Blurry images show *"72 % blurry"* plus an **Analyse anyway** button |
| 🧠 | **Hybrid AI analysis** | 4 specialist CNNs (1 pre-trained, 3 trained for LumenDx) + a vision LLM from free AI providers (Groq, Gemini, …), fused with a consensus flag |
| 🔥 | **Grad-CAM heat maps** | Genuine class-activation maps from the CNNs, clickable finding boxes, original / heat map / compare views |
| 📈 | **Disease progression** | % change vs the previous study, positive / negative / stable progression, per-finding changes, trend chart |
| 🧬 | **Similar-case insight** | *"Similar to 3 other anonymised cases"*, never revealing anyone's identity or data |
| 📄 | **Professional PDF report** | Branded, multi-page, with images, heat map, findings table, progression, signatures and disclaimer |
| 💬 | **Lumi chatbot** | Explains the app, reports, every parameter and abnormality, aware of the scan you're viewing |
| ♾️ | **Never stops** | Rate-limit queue, key and model rotation, retries, CNN-only and offline fall-backs |

➡️ Step-by-step guide to every feature: **[docs/FEATURES.md](docs/FEATURES.md)**

---

## 👥 Who can do what

| | Doctor | Radiologist | Patient | Med. student | Researcher |
|---|:-:|:-:|:-:|:-:|:-:|
| Register / edit patients | ✅ | ✅ | | | |
| Upload scans | ✅ | ✅ | | | |
| View & download scans / reports | ✅ | ✅ | own only | de-identified | de-identified |
| Run AI analysis | ✅ | ✅ | own | ✅ | ✅ |
| AI explanation style | clinical | radiological | plain language | educational | technical |
| Chat with Lumi | ✅ | ✅ | ✅ | ✅ | ✅ |

---

## 🧠 How the AI works

```mermaid
flowchart LR
    A["Upload"] --> Q{"Quality OK?"}
    Q -- "no" --> W["Show blur % · Analyse anyway"]
    Q -- "yes" --> C["Specialist CNN<br/>probabilities + Grad-CAM"]
    W --> C
    C --> M["Vision LLM, free providers<br/>(gets CNN evidence)"]
    M --> F["Fusion & consensus"]
    F --> P["Progression vs previous study"]
    P --> S["Anonymous similar cases"]
    S --> R["Results · heat map · PDF"]
```

| Model | Modality | Detects | Source |
|---|---|---|---|
| TorchXRayVision DenseNet-121 | Chest X-ray | 18 thoracic pathologies | Pre-trained on ~8 public datasets |
| LumenDx ResNet-18 | Brain MRI | glioma · meningioma · pituitary tumour · no tumour | Trained on the Brain Tumor MRI dataset |
| LumenDx ResNet-18 | Breast ultrasound | normal · benign · malignant | Trained on BUSI |
| LumenDx ResNet-18 | Kidney CT | normal · cyst · stone · tumour | Trained on CT-Kidney |

Other anatomy (e.g. knee X-ray, liver ultrasound) is interpreted by the vision LLM. Details, metrics and limitations: **[docs/AI_MODELS.md](docs/AI_MODELS.md)**

---

## 🛠 Tech stack

| Layer | Technology | Free host |
|---|---|---|
| Frontend | React 18 · Vite · React Router · lucide-react · custom light-theme CSS | Vercel |
| Backend | Node.js 20 · Express · Mongoose · Multer · sharp · PDFKit · ONNX Runtime | Render |
| Database & files | MongoDB + GridFS | MongoDB Atlas M0 |
| AI | 4 ONNX CNNs (in-process) + vision/chat LLMs via `aiClient` | — / free tiers (Groq, Gemini, OpenRouter, GitHub Models, Cerebras, Hugging Face, Cloudflare) |
| Email | Brevo transactional API | Brevo |
| Uptime | Health-check pings | UptimeRobot |
| Model training | Python · PyTorch · torchvision · TorchXRayVision | your computer (CPU) |

---

## 📁 Project structure

```
Healsync/
├── README.md               ← you are here
├── DEPLOYMENT.md           ← beginner deployment guide
├── render.yaml             ← Render blueprint
├── docs/                   ← detailed documentation
├── frontend/               ← React web app (Vercel)
│   └── src/{api,components,context,hooks,pages,styles,utils,constants}
├── backend/                ← Express API (Render)
│   ├── ml-models/          ← ONNX models + metadata (committed)
│   └── src/{config,models,middleware,routes,controllers,services,utils}
└── ml/                     ← scripts to download data, export & train models
```
A file-by-file explanation is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#2-repository-layout).

---

## ⚡ Quick start (local)

```bash
# 1 · Backend
cd backend
cp .env.example .env        # Windows: copy .env.example .env  → fill in MONGODB_URI and JWT_SECRET at minimum
npm install
npm run dev                 # → http://localhost:5000/api/health

# 2 · Frontend (new terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                 # → http://localhost:5173
```
Without Brevo keys the OTP codes are printed in the backend terminal; without any AI key the specialist models and offline engine still work. More in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

---

## 🧪 Demo accounts

Create them with `cd backend && npm run seed:demo` (add `-- --reset` to recreate). Password for all: **`Demo@1234`**

| Role | Email | What you'll see |
|---|---|---|
| Doctor | `doctor@lumendx.demo` | 5 patients, upload & analyse, all explanations |
| Radiologist | `radiologist@lumendx.demo` | Same as doctor, radiology-focused |
| Patient | `patient@lumendx.demo` | Only Ravi Kumar's record: 2 chest X-rays with progression |
| Medical student | `student@lumendx.demo` | De-identified cases, educational explanations |
| Researcher | `researcher@lumendx.demo` | De-identified cases, technical explanations |

Seeded studies (fictional patients, public-dataset images): chest X-ray baseline + follow-up (progression), brain MRI glioma, normal brain MRI, kidney CT stone and breast ultrasound with a benign lesion.

> ⚠️ Demo accounts use a public password. Remove them before real use: `npm run seed:demo -- --reset` recreates them; to delete only, remove the users ending in `@lumendx.demo` in Atlas.

---

## 🚀 Deployment

Follow **[DEPLOYMENT.md](DEPLOYMENT.md)**, a click-by-click guide written for complete beginners (≈ 1 hour, ₹0 / $0):

`GitHub → MongoDB Atlas → Brevo → AI keys → Render (API) → Vercel (website) → UptimeRobot → test checklist`

---

## 📚 Documentation index

| Document | What's inside |
|---|---|
| 📕 [**Product Documentation (PDF)**](docs/LumenDx_Product_Documentation.pdf) | 49-page illustrated story of the whole product: every page, every algorithm and formula, models, data, security, architecture, tests |
| 📗 [**User Walkthrough (PDF)**](docs/LumenDx_User_Walkthrough.pdf) | 44-page screen-by-screen guide for every role, from sign-up to reports |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Step-by-step free deployment, test checklist, troubleshooting |
| [docs/FEATURES.md](docs/FEATURES.md) | Every feature and a user guide for each role |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System design, request flow, services, resilience |
| [docs/AI_MODELS.md](docs/AI_MODELS.md) | Models, datasets, training, metrics, Grad-CAM, fusion, free AI providers & limits |
| [docs/API_REFERENCE.md](docs/API_REFERENCE.md) | All REST endpoints and payloads |
| [docs/DATABASE.md](docs/DATABASE.md) | Collections, fields, relationships, storage estimate |
| [docs/SECURITY_PRIVACY.md](docs/SECURITY_PRIVACY.md) | Auth, access control, de-identification, third-party data |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Local setup, env variables, conventions, retraining models |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | FAQ and fixes |

---

## ⚠️ Disclaimer

LumenDx is an AI-assisted decision-support **prototype**. It is **not** a certified medical device, and its output is **not** a diagnosis. All findings must be reviewed by a qualified radiologist or physician. Before using it with real patient data, ensure regulatory approval and compliance with data-protection laws (e.g. DPDP Act 2023, HIPAA, GDPR). Third-party model and dataset licences are listed in [docs/AI_MODELS.md](docs/AI_MODELS.md).

<div align="center"><sub>Built with ❤️ for better, clearer diagnostics.</sub></div>
