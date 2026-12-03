# Troubleshooting & FAQ

[← Back to README](../README.md) · Deployment problems: see the table in [DEPLOYMENT.md](../DEPLOYMENT.md#troubleshooting)

## Reading the logs
* **Render** → service → **Logs**. Useful prefixes: `[ai]` (AI provider/model failures and fall-backs), `Vision LLM failed`, `Specialist model`, `Email delivery failed`, `MongoDB`.
* **Browser** → F12 → *Console* and *Network* tabs show failing requests and their JSON `message`.

## Common questions

**The first request after a while is slow.** Render free instances sleep after 15 minutes. Configure UptimeRobot (Deployment step 7).

**First analysis of a modality takes a few extra seconds.** The ONNX model is loaded into memory on first use and then cached.

**Analysis takes 20–60 seconds.** Free AI tiers limit requests per minute and vision requests take time; LumenDx queues requests per provider and switches to the next key/provider rather than failing. The specialist CNN itself takes < 1 second.

**Why does it say "Preliminary offline screening"?** All AI providers were unreachable or out of quota *and* no specialist model covers this image (e.g. a knee X-ray). Press **Re-analyse** later.

**Why didn't the chest/brain/breast/kidney model run?** The specialist models only run when the body part (or clinical notes) matches their anatomy, or when no body part is given and the vision AI confirms the anatomy. Enter a body part such as *Chest PA*, *Brain*, *Breast*, *Kidney* when uploading.

**The image was rejected as "Multi-frame / 3-D".** LumenDx accepts single 2-D images only. Export one slice from your viewer as PNG/JPEG.

**Can I upload DICOM?** Not directly — export the slice to PNG/JPEG first (most viewers such as RadiAnt, Horos or OHIF can do this).

**The heat map is blue everywhere.** The image was judged normal — there is no abnormality for the AI to focus on.

**I'm a patient and see no scans.** Your account links to a patient record with the **same email**. Ask your doctor to set your email on your patient record (Edit patient), or make sure you signed up with that email.

**OTP says "expired".** Codes last 10 minutes and are invalid after 5 wrong attempts. Request a new one.

**"Too many requests".** Rate limits protect the service; wait a few minutes.

## Resetting a local development database
Drop the database in Atlas (*Browse Collections → Drop database*) or use a new database name in `MONGODB_URI`.
