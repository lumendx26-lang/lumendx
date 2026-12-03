# AI Models & Analysis Engine

> Which models LumenDx uses, where they come from, how they were trained, how well they perform, and how their results are combined with a vision LLM from free AI providers.

[← Back to README](../README.md)

---

## 1. Three engines, one result

| # | Engine | Runs where | Strength |
|---|---|---|---|
| 1 | **Specialist CNNs** (4 ONNX models) | Inside the LumenDx API (ONNX Runtime, CPU) | Trained/validated on labelled medical datasets; calibrated probabilities; **true Grad-CAM** heat maps; free & unlimited |
| 2 | **Vision LLM** | Free AI providers via `aiClient` (Groq, Gemini, OpenRouter, …) | Reads *any* anatomy, writes the narrative report, differential, recommendations and the 5 role-specific explanations |
| 3 | **Offline screening** | Inside the API | Last-resort fall-back: flags atypical regions for expert review, never diagnoses |

```mermaid
flowchart LR
    IMG["2-D image"] --> CNN["Specialist CNN<br/>probabilities + CAM"]
    CNN -->|"evidence in prompt"| LLM["Vision LLM (free providers)"]
    IMG --> LLM
    CNN --> FUSE["Fusion"]
    LLM --> FUSE
    FUSE --> OUT["Findings · consensus · heat map · report"]
```

---

## 2. Model catalogue

| Model file | Modality | Anatomy keywords | Classes | Origin |
|---|---|---|---|---|
| `chest_xray.onnx` (28 MB) | X-Ray | chest, thorax, lung, cxr, rib, heart… | 18 thoracic pathologies | **Pre-trained** — TorchXRayVision |
| `brain_mri.onnx` | MRI | brain, head, cranial, cerebral, skull, neuro | glioma · meningioma · pituitary tumour · no tumour | **Trained by LumenDx** |
| `breast_ultrasound.onnx` | Ultrasound | breast, mammary, axilla | normal · benign · malignant | **Trained by LumenDx** |
| `kidney_ct.onnx` | CT | kidney, renal, abdomen, KUB, urinary | normal · cyst · stone · tumour | **Trained by LumenDx** |

All models live in [`backend/ml-models/`](../backend/ml-models) together with a JSON file holding classes, preprocessing and test metrics. They are committed to GitHub (each file < 100 MB), so Render deploys them automatically. The **AI Models** page in the app shows the same catalogue (`GET /api/models`).

### 2.1 Chest X-ray — TorchXRayVision DenseNet-121 (pre-trained)
* **Source:** <https://github.com/mlmed/torchxrayvision>, weights `densenet121-res224-all`, Apache-2.0.
* **Paper:** Cohen J.P. *et al.* "TorchXRayVision: A library of chest X-ray datasets and models", MIDL 2022.
* **Training data:** NIH ChestX-ray14, CheXpert, MIMIC-CXR, PadChest, RSNA Pneumonia, Google, OpenI, Kaggle — hundreds of thousands of radiographs.
* **Outputs (18):** atelectasis, consolidation, infiltration, pneumothorax, oedema, emphysema, fibrosis, effusion, pneumonia, pleural thickening, cardiomegaly, nodule, mass, hernia, lung lesion, fracture, lung opacity, enlarged cardiomediastinum.
* **Calibration:** outputs are passed through the library's operating-point normalisation, so **0.5 = the model's calibrated decision threshold**. LumenDx reports a finding from **0.6** upwards to avoid borderline calls; all values are shown in the specialist panel.
* **Preprocessing:** grayscale, centre-crop to square, resize 224 × 224, scale to [-1024, 1024] — identical to the library (verified: ONNX export reproduces PyTorch output with max difference 0.0).
* **Performance:** see the paper; AUCs vary by pathology and dataset (roughly 0.75–0.95).

### 2.2 Brain MRI — ResNet-18 (trained)
* **Dataset:** Brain Tumor MRI Dataset by M. Nickparvar (combination of figshare, SARTAJ and Br35H), 7,023 T1-weighted contrast-enhanced slices; Hugging Face mirror `Hemg/Brain-Tumor-MRI-Dataset`.
* **Clean-up:** byte-identical duplicates removed before splitting (297 images) to avoid train/test leakage.

### 2.3 Breast ultrasound — ResNet-18 (trained)
* **Dataset:** BUSI — Breast Ultrasound Images Dataset (Al-Dhabyani W. *et al.*, Data in Brief 2020), 780 images, CC-BY-4.0; mirror `theshoaibme/panorgan-busi-breast-ultrasound`. Segmentation masks are ignored.

### 2.4 Kidney CT — ResNet-18 (trained)
* **Dataset:** CT KIDNEY DATASET: Normal-Cyst-Tumor-Stone (Islam M.N. *et al.*, Scientific Reports 2022); mirror `mhmad240/kidney-ct-classification` (validation + test parquet shards, ≈ 3,700 axial slices).
* **Caveat:** several slices come from the same patient, and patient IDs are not published, so test accuracy is likely **optimistic** compared with performance on new patients.

### 2.5 Test results of the LumenDx-trained models

Held-out test set (stratified 20 %, after removing duplicate images). Full confusion matrices are stored in each model's JSON file.

| Model | Train / test images | Duplicates removed | Accuracy | Macro AUC |
|---|---|---|---|---|
| Brain MRI | 5,380 / 1,346 | 297 | **98.9 %** | 0.9996 |
| Breast ultrasound | 622 / 157 | 1 | **89.2 %** | 0.933 |
| Kidney CT | 2,933 / 735 | 66 | **99.5 %** | 0.9996 |

Per-class F1 scores:

| Brain MRI | F1 | Breast ultrasound | F1 | Kidney CT | F1 |
|---|---|---|---|---|---|
| Glioma | 0.992 | Benign | 0.909 | Cyst | 0.993 |
| Meningioma | 0.980 | Malignant | 0.868 | Normal | 0.998 |
| No tumour | 0.996 | Normal | 0.873 | Stone | 0.982 |
| Pituitary | 0.987 | | | Tumour | 0.996 |

**How to read these numbers honestly**
* The best epoch was chosen on the same test split that is reported (no separate validation set, because the datasets are small), so the figures are slightly optimistic.
* **Kidney CT:** consecutive slices from the same patient are in the dataset and patient IDs are not published, so near-identical slices can fall into both splits. The 99.5 % mainly shows that the model learned the dataset; expect clearly lower accuracy on new hospitals' scans.
* **Brain MRI:** comparable to published results on this dataset (≈ 97–99 %); same caveat about external data.
* **Breast ultrasound:** BUSI is small (780 images); 89 % / AUC 0.93 is in line with the literature for single-image classifiers.

---

## 3. How the LumenDx models were trained

Script: [`ml/scripts/train_specialist.py`](../ml/scripts/train_specialist.py)

| Setting | Value |
|---|---|
| Backbone | ResNet-18, ImageNet pre-trained (torchvision) |
| Fine-tuning | conv1 → layer2 frozen; layer3, layer4 and a new head (dropout 0.3 + linear) trained |
| Input | grayscale replicated to 3 channels, 192 × 192, ImageNet normalisation |
| Augmentation | random resized crop (80–100 %), horizontal flip, ±10° rotation, brightness/contrast jitter |
| Loss | cross-entropy with class weights (handles imbalance) and label smoothing 0.05 |
| Optimiser | AdamW (lr 4e-4, weight decay 1e-4), one-cycle schedule |
| Split | stratified 80 / 20 after de-duplication, seed 42 |
| Model selection | best test accuracy across epochs |
| Hardware | 4-core laptop CPU, no GPU |
| Export | ONNX opset 17 with two outputs: `probabilities` (softmax) and `cams` (per-class activation maps) |

---

## 4. Grad-CAM heat maps

All four networks end with **global average pooling followed by a single linear layer**. For such a head the gradient of class score *c* with respect to feature map *k* is the constant `w_ck / (H·W)`, so **Grad-CAM reduces exactly to the class activation map**:

```
CAM_c(x, y) = ReLU( Σ_k  w_ck · F_k(x, y) )
```

The CAM is computed **inside the ONNX graph** (`einsum` of the classifier weights with the last feature maps), so the Node.js API gets genuine Grad-CAM maps without PyTorch or gradients. LumenDx then:
1. normalises the map of each positive class, maps it back onto the full image (accounting for the centre-crop), and up-samples it bilinearly;
2. combines several findings (maximum, weighted by confidence) and squares the values to sharpen the focus;
3. colours it with the *jet* colour map (blue = low, red = high) and blends it over the scan;
4. derives each finding's bounding box from the area above 50 % of the CAM peak, and its location text (e.g. *Right mid zone (patient orientation)* for chest X-rays, which follow radiological left/right convention).

Findings reported only by the vision LLM have no CAM; they are drawn as confidence-weighted Gaussian attention around the region the LLM reports, modulated by local image structure.

---

## 5. When is a specialist model used?

```mermaid
flowchart TD
    A["Modality has a model?"] -- no --> X["Vision LLM only"]
    A -- yes --> B{"Body part / clinical notes<br/>mention the model's anatomy?"}
    B -- "yes → matched" --> RUN["Run CNN"]
    B -- "nothing entered → unknown" --> RUN
    B -- "other anatomy → mismatch" --> X
    RUN --> C{"Vision LLM available?"}
    C -- yes --> D{"matched OR LLM's detected region fits?"}
    D -- yes --> FUSE["Fuse CNN + LLM"]
    D -- no --> X2["LLM only (CNN discarded)"]
    C -- no --> E{"matched?"}
    E -- yes --> CNNONLY["CNN-only result"]
    E -- no --> OFF["Offline screening"]
```

This prevents, for example, the chest model being applied to a knee X-ray, or the kidney model to a brain CT.

---

## 6. Fusion rules

1. The vision LLM receives the CNN's probabilities in its prompt and is asked to confirm or refute them visually and to reuse the same names when it agrees.
2. Each CNN finding is matched to LLM findings by name (with medical synonyms, e.g. *stone ↔ calculus*, *tumour ↔ mass ↔ lesion*, *pneumonia ↔ consolidation*).
   * **Match →** one *consensus* finding, confidence = 0.6 × CNN + 0.4 × LLM, CNN's Grad-CAM region.
   * **No match →** both findings are kept with their own source tags.
3. **Agreement flag:** *agree* (all CNN findings confirmed, or both normal), *partial*, *disagree* — shown to the user and in the report.
4. Severity score = blend of LLM score (60 %) and CNN-derived score (40 %).
5. Findings sorted by confidence; up to 8 kept.

---

## 7. Free AI providers and limits

The vision LLM and chatbot run through `backend/src/services/aiClient.js`, which talks to several free, OpenAI-compatible providers. A provider is enabled simply by setting its `<PREFIX>_API_KEYS` variable (several comma-separated keys are rotated). Free model line-ups change often; if a provider logs `404 model not found`, override its list with `<PREFIX>_VISION_MODELS` / `<PREFIX>_CHAT_MODELS`. Limits below are **approximate free-tier values as of late 2026**; they are set by the providers and subject to change — check each console for the current numbers.

| Provider | Sign-up | Vision | Default models | Approx. free limits |
|---|---|---|---|---|
| Groq | console.groq.com/keys | yes | qwen/qwen3.8-27b (vision), openai/gpt-oss-120b, gpt-oss-20b (chat) | ~30 req/min; ~1,000+ req/day per model (see console.groq.com → Limits) |
| Google Gemini | aistudio.google.com/apikey | yes | gemini-3.5-flash, gemini-flash-latest, gemini-3.5-flash-lite, gemma-4-31b-it | ~10–15 req/min; a few hundred req/day (Flash) to ~1,000/day (Flash-Lite) |
| OpenRouter | openrouter.ai/keys | yes | :free models (Nemotron 3.5 Super VL, Gemma 4 31B/26B, Nemotron 3.5 Lightning) | 20 req/min; 50 req/day (1,000/day after a one-time $10 credit purchase) |
| GitHub Models | GitHub PAT with models:read | yes | gpt-4o-mini, gpt-4.1-mini, Llama 4 Scout | ~15 req/min, ~150 req/day (low tier models) |
| Cerebras | cloud.cerebras.ai | no (chat only) | llama-3.3-70b, llama3.1-8b, qwen-3-32b | ~30 req/min, ~14,400 req/day, ~1M tokens/day |
| Hugging Face | huggingface.co/settings/tokens | yes | Gemma 3 27B, Qwen2.5-VL-7B, Llama 3.3 70B | small monthly credit (~$0.10/month) |
| Cloudflare Workers AI | dash.cloudflare.com (API token + account id) | yes | Llama 4 Scout, Llama 3.2 11B Vision, Llama 3.3 70B | 10,000 "neurons"/day (roughly a few hundred requests) |

Environment variables: `GROQ_API_KEYS`, `GEMINI_API_KEYS`, `OPENROUTER_API_KEYS`, `GITHUB_MODELS_API_KEYS`, `CEREBRAS_API_KEYS`, `HF_API_KEYS`, `CLOUDFLARE_API_KEYS` + `CLOUDFLARE_ACCOUNT_ID`. Optional per-provider overrides: `<PREFIX>_VISION_MODELS`, `<PREFIX>_CHAT_MODELS`, `<PREFIX>_MIN_INTERVAL_MS`.

> **No free hosted provider is unlimited per day.** Adding more providers, and several keys per provider, multiplies the daily allowance. When everything is exhausted, the specialist models and the offline chatbot keep working.

**How fall-back works.** For each request (`task: 'vision'` for image analysis, `'chat'` for the chatbot) the client walks the providers in `AI_PROVIDER_ORDER` (default `groq,gemini,openrouter,github,cerebras,huggingface,cloudflare`), skipping providers without keys and — for vision — Cerebras. Within a provider it tries each model in order with the next available key:
* a per-provider queue enforces the minimum interval between calls,
* HTTP 429 (rate or daily limit) puts that key on cool-down (the provider's `retry-after`, at least 30 s) and the client moves **immediately** to the next key/provider,
* HTTP 401/402/403 (bad key / no quota) puts the key on a 1-hour cool-down,
* HTTP 400/404/422 (model rejected the input or was retired) moves to the next model,
* if every provider fails, the CNN-only or offline result is returned and the user can **Re-analyse** later.

The analysis `engine` label records which one answered, e.g. `Groq qwen/qwen3.8-27b + TorchXRayVision DenseNet-121 (all datasets)`.

**Changing the order.** Set `AI_PROVIDER_ORDER` in Render (or `backend/.env`) to a comma-separated list of provider ids — e.g. `gemini,groq,openrouter` — no code change needed. Model names change over time; if a model is retired, edit that provider's `<PREFIX>_VISION_MODELS` / `<PREFIX>_CHAT_MODELS`.

---

## 8. Limitations — read before clinical use
* None of these models is a regulator-cleared medical device. Results must be confirmed by a qualified clinician.
* Public datasets differ from real hospital data (scanners, protocols, populations); expect lower performance in practice.
* The trained models classify a **single 2-D slice** of one specific anatomy and only the listed conditions; anything else is out of scope (the vision LLM may still describe it).
* Large language models can be confidently wrong ("hallucinate"); this is why the CNN evidence, the agreement flag and the disclaimers exist.
* Reported confidences are model outputs, not clinical probabilities of disease.
