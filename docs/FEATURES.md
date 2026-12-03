# Features & User Guide

> Everything LumenDx can do, who can do it, and step-by-step instructions for each role.

[← Back to README](../README.md)

---

## Contents
1. [Roles & permissions](#1-roles--permissions)
2. [Accounts: sign-up, login, password reset](#2-accounts)
3. [Dashboard](#3-dashboard)
4. [Patients](#4-patients)
5. [Uploading a scan](#5-uploading-a-scan)
6. [Scan library](#6-scan-library)
7. [Analysing an image](#7-analysing-an-image)
8. [Reading the results](#8-reading-the-results)
9. [Disease progression](#9-disease-progression)
10. [Similar-case insight](#10-similar-case-insight)
11. [PDF report](#11-pdf-report)
12. [Lumi — the AI assistant](#12-lumi--the-ai-assistant)
13. [AI models page](#13-ai-models-page)
14. [Profile](#14-profile)

---

## 1. Roles & permissions

| Capability | Doctor | Radiologist | Patient | Medical student | Researcher |
|---|:-:|:-:|:-:|:-:|:-:|
| Register / edit patients | ✅ | ✅ | — | — | — |
| Search patients by **name** or ID | ✅ | ✅ | — | ID only | ID only |
| See patient identity (name, DOB, contact) | ✅ | ✅ | own only | ❌ de-identified | ❌ de-identified |
| Upload scans | ✅ | ✅ | ❌ | ❌ | ❌ |
| Delete a scan | uploader only | uploader only | ❌ | ❌ | ❌ |
| View & download scans | all | all | **own only** | all (de-identified) | all (de-identified) |
| Run AI analysis | ✅ | ✅ | own scans | ✅ | ✅ |
| Re-analyse a completed analysis | ✅ | ✅ | only if preliminary | only if preliminary | only if preliminary |
| See explanations for every audience | ✅ | ✅ | own role | own role | own role |
| Download heat map & PDF report | ✅ | ✅ | own | ✅ (de-identified) | ✅ (de-identified) |
| Lumi chatbot | ✅ | ✅ | ✅ | ✅ | ✅ |

**Role-specific analysis.** The same scan is explained differently for each role:

| Role | Explanation style |
|---|---|
| Doctor | Clinical significance and management pointers |
| Radiologist | Detailed imaging description, signs, technique |
| Patient | Simple, calm, jargon-free language; advises talking to the doctor |
| Medical student | Educational — anatomy, classic signs, learning points |
| Researcher | Technical — model behaviour, confidence, limitations, biases |

All rules are enforced **on the server** (`authorizeRoles`, `accessService`, `serialisePatient`); the UI simply hides what a role cannot use.

---

## 2. Accounts

### Create an account (with email OTP)
1. Open the app → **Create an account**.
2. Pick your **role** (doctor, radiologist, patient, medical student, researcher).
3. Fill in name, email, password (min 8 characters, letters + numbers). Clinicians can add specialisation and licence number.
4. Click **Create account** — a 6-digit code is emailed to you (valid 10 minutes).
5. Type or paste the code → **Verify & continue**. You are logged in.

*Didn't get the email?* Check spam, wait 45 seconds and press **Resend code**. After 5 wrong attempts you must request a new code.

> **Patients:** if a doctor already registered you with the same email, your account is automatically linked to that record, so you immediately see your scans.

### Log in (no OTP)
Email + password → **Log in**. If the email was never verified, LumenDx sends a fresh code and takes you to the verification screen.

### Forgot password (email OTP)
1. Login page → **Forgot password?**
2. Enter your email → **Send reset code**.
3. Enter the 6-digit code and your new password twice → **Reset password**.

---

## 3. Dashboard
* Greeting with a role-specific description and quick actions (Upload scan, Scan library, "What can I do here?").
* Statistics: patients, scans, analyses, abnormal findings (patients see only their own numbers).
* **Recent scans** table with result badges (Normal / Abnormal · score / Preliminary / Not analysed).
* **Scans by modality** bar chart.

## 4. Patients
* **Patients list** (doctors, radiologists) / **Case records** (students, researchers — de-identified): search, pagination, scan count.
* **New patient**: name (required), date of birth, gender, blood group, phone, email, address, medical history, allergies. A unique ID like `LDX-000042` is generated automatically.
* **Patient detail**: summary card, **severity trend chart** (one line per modality, click a point to open that scan), all scans filterable by modality, **Edit** and **Upload scan** buttons for clinicians.
* Patients see this page as **My Health Record**.

## 5. Uploading a scan
*(Doctor and radiologist only.)* The page enforces the order of steps — later steps are locked until earlier ones are complete.

1. **Choose patient** — search by patient ID (e.g. `LDX-000001`) or name. Not registered yet? **New patient**.
2. The **patient's details are shown**. Check them, then tick **"I have verified the patient details"**.
3. **Select image type**: X-Ray, CT Scan, MRI Scan or Ultrasound. Optionally enter body part (e.g. *Chest PA*, *Brain axial T1*), study date and clinical notes.
   *Tip: the body part decides which specialist AI model is used — always fill it in.*
4. **Upload image** — drag & drop or click. JPEG, PNG, WEBP, BMP or TIFF, single 2-D image, max 15 MB. Multi-frame/3-D files are rejected.
5. **Upload scan** → you are taken to the analysis page.

Image quality (blur %, sharpness, brightness, contrast) is measured immediately on upload.

## 6. Scan library
Grid of scan cards with thumbnail, modality, body region, patient, date and result badge, filterable by modality. Patients see **My scans** (their own only).

## 7. Analysing an image
1. Open a scan → the **quality summary** is shown → **Analyse image**.
2. **Quality gate.** If the image is more than **55 % blurry**, too dark/bright or too low in contrast, LumenDx stops and shows:
   * how blurry the image is (e.g. *"Image quality below analysis threshold — 72 % blurry"*),
   * meters for blur, sharpness, brightness and contrast and the list of issues,
   * **Analyse anyway** (results are marked as based on a below-threshold image) or **Cancel**.
3. A progress panel shows the pipeline steps: quality check → AI model → heat map → comparison with previous studies → similar-case search.
4. Results appear on the right; the image viewer switches to the heat map.

## 8. Reading the results

| Element | Meaning |
|---|---|
| **Verdict card** | Normal / primary abnormality, body region, engine used, **severity score 0–100** gauge (0 = normal, 100 = critical) |
| **Detected abnormalities** | Each finding: name, **severity** badge, **confidence %** bar, location, description, and its **source** tag — *CNN + Vision AI* (both agree), *Specialist CNN*, *Vision AI*, *Offline screening*. Click a finding to outline it on the image |
| **Specialist deep-learning model** | Probability for every class from the CNN, its test accuracy/AUC, and the **consensus** flag (agree / partial / disagree / sole engine) |
| **Image viewer** | *Original*, *Heat map* (Grad-CAM: red/yellow = strongest influence on the AI, blue = little) and *Compare* side-by-side. Resolution, file size, blur %, quality status |
| **Impression** | Radiology-style summary |
| **Explanation for you** | Tailored to your role; doctors/radiologists can switch between all five audiences |
| **Differential diagnosis / Recommendations** | Alternatives to consider and next steps |
| **Disease progression** | See §9 |
| **Similar case insight** | See §10 |
| **Key terms explained** | Glossary of the terms used |
| **Banners** | *Specialist model only* (vision AI was busy) or *Preliminary offline screening* — both offer **Re-analyse** |

Downloads: **Image** (original file), **Heat map** (PNG), **Download report** (PDF).

## 9. Disease progression
When a patient has an earlier analysed study **of the same modality**, every new analysis is compared with it:

* **Change %** in severity score, previous vs current score bars and dates.
* **Direction:**
  * *Positive progression* — **Improving** (score down ≥ 5 points) or **Resolved** (was abnormal, now normal)
  * *Negative progression* — **Worsening** (score up ≥ 5 points) or **New abnormality** (was normal)
  * *Stable* — change smaller than 5 points
* **Per-finding details**: new findings, resolved findings, severity changes.
* The first study is labelled **Baseline**.

## 10. Similar-case insight
If other patients had a similar abnormality (same modality, matching finding names and similar image appearance), LumenDx says e.g. *"similar to findings identified in 3 other anonymised cases (average similarity 71 %) — there is a possibility this patient has the same condition"*.
**No names, IDs, images or dates of other patients are ever revealed** — only a count and the finding label.

## 11. PDF report
A professional, multi-page A4 report with the LumenDx logo and branding:
header with report number & generation time · patient information (de-identified for students/researchers) · study details · image-quality assessment · original image and heat map with colour legend · result banner · findings table with severity pills and confidence bars · finding details · specialist model output · impression · differential diagnosis · recommendations · disease progression · similar-case insight · explanation for the requesting role · glossary · signature lines for radiologist and referring physician · disclaimer · footer with confidentiality notice and page *x of y*.

## 12. Lumi — the AI assistant
Click **Ask Lumi** (bottom-right) on any page. Lumi:
* explains how to use every feature of the app,
* explains every parameter of an analysis or report (severity score, confidence, heat map, blur %, progression, consensus…),
* explains medical terms and abnormalities in general,
* knows which analysis you are looking at (*"Discussing: X-Ray · Pneumonia"*), and
* adapts its language to your role.

Buttons labelled **Ask Lumi** next to result sections send a ready-made question. Lumi never discloses other patients' information and reminds users that it does not give diagnoses. If the AI service is down, Lumi answers common questions from a built-in FAQ.

## 13. AI models page
Lists the specialist models installed in this deployment with modality, classes, architecture, dataset and accuracy/AUC, and explains the three-engine design (CNN → vision LLM → fusion). See [AI_MODELS.md](AI_MODELS.md).

## 14. Profile
Edit name, phone, organisation, specialisation, licence number; change password (requires the current password).
