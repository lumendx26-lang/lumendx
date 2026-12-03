# LumenDx — machine-learning workspace

Scripts that produce the ONNX models in [`backend/ml-models/`](../backend/ml-models). **You do not need this folder to run or deploy the app**; the finished models are already committed.

| Script | Purpose |
|---|---|
| `scripts/export_chest_xray_model.py` | Downloads the pre-trained TorchXRayVision DenseNet-121 and exports it to ONNX (probabilities + Grad-CAM maps) |
| `scripts/download_datasets.py` | Downloads the open datasets (brain MRI, BUSI breast ultrasound, kidney CT) into `ml/data/` |
| `scripts/train_specialist.py` | Fine-tunes a ResNet-18 for one task, evaluates it and exports ONNX + metadata JSON |
| `scripts/train_all.py` | Trains all three specialist models in sequence (logs in `ml/logs/`) |

Full instructions, hyper-parameters and results: [docs/AI_MODELS.md](../docs/AI_MODELS.md) and [docs/DEVELOPMENT.md](../docs/DEVELOPMENT.md#7-re-creating--retraining-the-ai-models).

`ml/.venv`, `ml/data` and `ml/logs` are git-ignored.
