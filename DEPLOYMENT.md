# 🚀 Deploying LumenDx for free — step-by-step beginner guide

> No prior deployment experience needed. Follow the steps **in order**. Total time: about **60–90 minutes**.
> Everything here uses **free plans** — no credit card is required for any of these services.

[← Back to README](README.md)

---

## What you will set up

```mermaid
flowchart LR
    U["👩‍⚕️ Users"] --> V["Vercel<br/>website"]
    V --> R["Render<br/>API server"]
    R --> M[("MongoDB Atlas<br/>database")]
    R --> MI["Free AI providers<br/>(Groq, Gemini, …)"]
    R --> B["Brevo<br/>emails"]
    UR["UptimeRobot"] -. "keeps awake" .-> R
```

| # | Service | What it does for LumenDx | Free plan |
|---|---|---|---|
| 1 | **GitHub** | Stores your code; Render & Vercel deploy from it | Free |
| 2 | **MongoDB Atlas** | Database + storage for scans | 512 MB |
| 3 | **Brevo** | Sends the OTP emails | 300 emails / day |
| 4 | **Free AI providers** (Groq, Gemini, OpenRouter, GitHub Models, Cerebras, Hugging Face, Cloudflare) | Vision AI + chatbot | Free tiers (rate-limited; use one or several) |
| 5 | **Render** | Runs the backend API | 750 hours / month |
| 6 | **Vercel** | Hosts the website | Free "Hobby" plan |
| 7 | **UptimeRobot** | Pings the API so it never sleeps | 50 monitors |

> 💡 **Tip:** open a text file (Notepad) and paste every key/URL you collect into it as you go — you'll need them in step 5. Keep that file private.

---

## Step 0 — Install the tools on your computer

1. **Git** → download from <https://git-scm.com/downloads> and install with default options.
2. **Node.js 20 LTS** → <https://nodejs.org> → install (needed only for testing locally, optional).
3. Check in a terminal (Windows: *Command Prompt* or *PowerShell*):
   ```bash
   git --version
   node --version
   ```

---

## Step 1 — Put the code on GitHub

1. Create an account at <https://github.com> (free).
2. Click **+** (top-right) → **New repository** → name it `lumendx` → choose **Private** → **Create repository**. Do **not** add a README.
3. In a terminal, go to the project folder and run (replace `YOUR-USERNAME`):
   ```bash
   cd D:\Healsync
   git init
   git add .
   git commit -m "LumenDx initial commit"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/lumendx.git
   git push -u origin main
   ```
   A browser window may ask you to sign in to GitHub — accept.
4. Refresh the GitHub page: you should see `backend`, `frontend`, `docs`, `ml`, `README.md`…
   ✅ Check that `backend/ml-models/` contains the `.onnx` files (the AI models, ~28–45 MB each — they are allowed because each is under GitHub's 100 MB limit).

> ⚠️ Never commit `.env` files. The included `.gitignore` already excludes them.

---

## Step 2 — Create the database (MongoDB Atlas)

1. Sign up at <https://www.mongodb.com/cloud/atlas/register>.
2. Choose **M0 FREE** cluster → provider **AWS** → the region closest to your users (e.g. *Mumbai ap-south-1*) → name `lumendx` → **Create Deployment**.
3. A "Connect" dialog appears:
   * **Username:** `lumendx_app`
   * **Password:** click *Autogenerate* and **copy it to your notes** (avoid `@ : / ?` characters).
   * Click **Create Database User**.
4. Left menu → **Network Access** → **Add IP Address** → **Allow access from anywhere** (`0.0.0.0/0`) → **Confirm**.
   *(Render's servers change IP addresses, so this is required on the free plan. Your database is still protected by the username/password.)*
5. Left menu → **Database** → **Connect** → **Drivers** → copy the connection string. It looks like:
   ```
   mongodb+srv://lumendx_app:<db_password>@lumendx.ab12cd.mongodb.net/?retryWrites=true&w=majority&appName=lumendx
   ```
6. Edit it in your notes:
   * replace `<db_password>` with your password,
   * add the database name **`lumendx`** after `.net/`:
   ```
   mongodb+srv://lumendx_app:YourPassword@lumendx.ab12cd.mongodb.net/lumendx?retryWrites=true&w=majority&appName=lumendx
   ```
   📝 This is your **`MONGODB_URI`**.

---

## Step 3 — Set up email (Brevo)

1. Sign up at <https://www.brevo.com> (free plan) and complete the onboarding questions.
2. Verify a sender: top-right menu → **Senders, Domains & Dedicated IPs** → **Senders** → **Add a sender** → enter a name (`LumenDx`) and an email address you own (e.g. your Gmail) → open the verification email and click the link.
   📝 This email is your **`BREVO_SENDER_EMAIL`**.
3. Top-right menu → **SMTP & API** → tab **API Keys** → **Generate a new API key** → name `lumendx` → copy it (starts with `xkeysib-`).
   📝 This is your **`BREVO_API_KEY`**.

> If OTP emails land in spam, ask users to mark them as "Not spam". Using your own domain (Brevo → *Domains* → authenticate) improves delivery.

---

## Step 4 — Get AI keys (free providers)

**Is it free?** Yes — LumenDx uses only the free tiers of OpenAI-compatible AI providers. Each is rate-limited (per minute and per day); LumenDx tries the providers in order and moves to the next key/provider as soon as one hits a limit. On some free tiers the provider may use requests to improve its models — see [Security & Privacy](docs/SECURITY_PRIVACY.md).

1. Create a key with at least one provider (more providers = higher combined daily limit). A good start is **Groq** (<https://console.groq.com/keys>) and **Google Gemini** (<https://aistudio.google.com/apikey>).
   📝 These are your **`GROQ_API_KEYS`** / **`GEMINI_API_KEYS`**.
2. *(Optional)* add more providers: **OpenRouter** (`OPENROUTER_API_KEYS`), **GitHub Models** — a GitHub personal access token with `models:read` (`GITHUB_MODELS_API_KEYS`), **Cerebras** — chat only (`CEREBRAS_API_KEYS`), **Hugging Face** (`HF_API_KEYS`), **Cloudflare Workers AI** (`CLOUDFLARE_API_KEYS` + `CLOUDFLARE_ACCOUNT_ID`).
3. *(Optional, for more capacity)* every `*_API_KEYS` variable accepts several keys joined with commas: `key1,key2`. LumenDx rotates between them.

Sign-up links, default models and approximate free limits: [docs/AI_MODELS.md](docs/AI_MODELS.md#7-free-ai-providers-and-limits).

> Even without any AI key the app keeps working: X-ray, brain MRI, breast ultrasound and kidney CT are analysed by the built-in specialist models, and the chatbot answers common questions offline.

---

## Step 5 — Deploy the backend API (Render)

1. Sign up at <https://render.com> with **GitHub** (easiest).
2. Dashboard → **New +** → **Web Service** → **Build and deploy from a Git repository** → connect GitHub → select `lumendx`.
3. Fill the form **exactly**:

   | Field | Value |
   |---|---|
   | Name | `lumendx-api` (your URL becomes `https://lumendx-api.onrender.com`; if taken, Render adds letters) |
   | Region | Singapore (or closest to you) |
   | Branch | `main` |
   | **Root Directory** | `backend` |
   | Runtime | `Node` |
   | Build Command | `npm install --omit=dev` |
   | Start Command | `npm start` |
   | Instance Type | **Free** |

4. Scroll to **Environment Variables** → **Add Environment Variable** for each row:

   | Key | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `NODE_VERSION` | `20` |
   | `MONGODB_URI` | from Step 2 |
   | `JWT_SECRET` | any long random text, e.g. 60+ random letters/numbers (generate one at <https://www.random.org/strings/> or with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`) |
   | `JWT_EXPIRES_IN` | `7d` |
   | `CLIENT_URL` | `http://localhost:5173` *(you will change this in Step 6)* |
   | `BREVO_API_KEY` | from Step 3 |
   | `BREVO_SENDER_EMAIL` | from Step 3 |
   | `BREVO_SENDER_NAME` | `LumenDx` |
   | `GROQ_API_KEYS`, `GEMINI_API_KEYS`, … | from Step 4 (only the providers you signed up for; `CLOUDFLARE_ACCOUNT_ID` too if you use Cloudflare) |

5. Click **Create Web Service**. The first build takes 3–6 minutes. Watch the **Logs**; success looks like:
   ```
   LumenDx API listening on port 10000 (production)
   MongoDB connected
   ```
6. Test it: open `https://<your-service>.onrender.com/api/health` in a browser. You should see:
   ```json
   {"status":"ok","service":"LumenDx API","database":"connected", ...}
   ```
   Also open `/api/models` — it should list 4 AI models.
   📝 Save **`https://<your-service>.onrender.com`** — your **API URL**.

> *Alternative:* **New + → Blueprint** reads the included `render.yaml` and pre-fills most settings; you then only paste the secret values.

---

## Step 6 — Deploy the website (Vercel)

1. Sign up at <https://vercel.com> with **GitHub**.
2. **Add New… → Project** → import `lumendx`.
3. Configure:

   | Field | Value |
   |---|---|
   | Framework Preset | **Vite** (auto-detected) |
   | **Root Directory** | click *Edit* → choose `frontend` |
   | Build Command | `npm run build` (default) |
   | Output Directory | `dist` (default) |

4. **Environment Variables** → add:

   | Key | Value |
   |---|---|
   | `VITE_API_URL` | `https://<your-service>.onrender.com/api` ← note the **`/api`** at the end |

5. **Deploy**. After ~1 minute you get a URL like `https://lumendx-abc.vercel.app`.
   📝 Save it — your **website URL**.
6. **Connect the two:** go back to Render → your service → **Environment** → edit `CLIENT_URL` → set it to your website URL (no trailing slash), e.g. `https://lumendx-abc.vercel.app` → **Save Changes** (Render redeploys automatically, ~2 min).
   *You can list several URLs separated by commas, e.g. a custom domain plus the Vercel URL.*

---

## Step 7 — Keep the API awake (UptimeRobot)

Render's free servers fall asleep after 15 minutes without traffic, and the first request then takes ~50 seconds. A monitor prevents this.

1. Sign up at <https://uptimerobot.com> (free).
2. **+ New monitor** →
   * Monitor type: **HTTP(s)**
   * Friendly name: `LumenDx API`
   * URL: `https://<your-service>.onrender.com/api/health`
   * Monitoring interval: **5 minutes**
3. **Create monitor**. It turns green ("Up") within a few minutes. You'll also get an email if the API ever goes down.

---

## Step 8 — Test everything (10-minute checklist)

Open your website URL and tick each item:

- [ ] **Sign up** as a *Doctor* → OTP email arrives → verify → you land on the dashboard.
- [ ] **Log out**, then **log in** with email + password (no OTP).
- [ ] **Forgot password** → OTP email → set a new password → log in with it.
- [ ] **Patients → New patient** → patient gets an ID like `LDX-000001`.
- [ ] **Upload scan** → search the patient → tick *verified* → choose **X-Ray**, body part `Chest PA` → upload a chest X-ray image (free samples: <https://openi.nlm.nih.gov>, or the test image from <https://github.com/mlmed/torchxrayvision/tree/master/tests>).
- [ ] **Analyse image** → findings, confidence, heat map, *Specialist deep-learning model* panel appear.
- [ ] Upload a **blurry** photo → analysis shows the blur % and **Analyse anyway**.
- [ ] Upload a **second chest X-ray for the same patient** and analyse → **Disease progression** shows a % change.
- [ ] **Download report** → a branded multi-page PDF opens.
- [ ] **Ask Lumi** → "Explain this result in simple words" → you get an answer.
- [ ] Sign up a second user as **Medical student** (different email) → patient names appear as *Anonymised Patient LDX-…*, no Upload button.
- [ ] Sign up a **Patient** using the email you gave the patient record → they see only their own scans.
- [ ] Open **AI Models** in the sidebar → 4 models listed.

🎉 **Done — LumenDx is live.**

---

## Updating the app later

Make changes on your computer, then:
```bash
git add .
git commit -m "Describe your change"
git push
```
Render and Vercel redeploy automatically within a few minutes.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Website shows *"Unable to reach the LumenDx server"* | Render is waking up — wait 60 s and retry. Check `VITE_API_URL` ends with `/api` and starts with `https://`. After changing a Vercel env variable you must **Redeploy** (Deployments → ⋯ → Redeploy). |
| Browser console shows a **CORS** error | `CLIENT_URL` in Render must exactly match the website URL (https, no trailing `/`). |
| `/api/health` shows `"database":"connecting"` | Wrong `MONGODB_URI` (password, missing `/lumendx`) or Atlas *Network Access* is missing `0.0.0.0/0`. Check Render logs for `MongoDB connection failed`. |
| Render log: *"Missing required environment variables"* | Add `MONGODB_URI` and `JWT_SECRET`. |
| No OTP email | Check spam; confirm the Brevo sender is **verified**; check the API key; Render logs show `Email delivery failed` with Brevo's reason. Free limit is 300/day. |
| Analysis says *"Specialist model only"* or *"Preliminary"* | All AI providers were busy/out of quota or the keys are wrong/missing. Click **Re-analyse** after a minute. Check Render logs for `[ai]` lines (401 = wrong key, 429 = rate limit). |
| Specialist panel missing for an X-ray | Enter the body part (e.g. "Chest") at upload — the chest model only runs on chest images. |
| Render build fails on `onnxruntime-node` or `sharp` | Make sure `NODE_VERSION` is `20` and the Root Directory is `backend`. Use *Manual Deploy → Clear build cache & deploy*. |
| Render: *"Out of memory"* | Rare on the free 512 MB plan; it restarts automatically. Avoid analysing many different modalities in parallel, or upgrade the instance. |
| Atlas storage full | Delete old scans in the app or upgrade the cluster. |

More: [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).

---

## Optional: run locally first

```bash
# Terminal 1 – backend
cd backend
copy .env.example .env      # macOS/Linux: cp .env.example .env  → then edit the values
npm install
npm run dev                 # http://localhost:5000/api/health

# Terminal 2 – frontend
cd frontend
copy .env.example .env
npm install
npm run dev                 # open http://localhost:5173
```
Without Brevo keys, OTP codes are printed in Terminal 1.

## Optional: custom domain
* Vercel → Project → **Settings → Domains** → add `app.yourdomain.com` and follow the DNS instructions.
* Add the new URL to Render's `CLIENT_URL` (comma-separated).
