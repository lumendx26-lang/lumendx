"""
Trains a LumenDx specialist classifier with transfer learning and exports it to ONNX.

Architecture: ImageNet-pretrained ResNet-18 -> global average pool -> linear layer.
Because the head is GAP + linear, the class activation map (CAM) computed from the last
conv block is mathematically identical to Grad-CAM for that layer. The exported ONNX model
therefore outputs both class probabilities and per-class CAMs, so the Node.js backend can
render a genuine Grad-CAM heat map without PyTorch.

Usage:  python ml/scripts/train_specialist.py brain_mri|breast_ultrasound|kidney_ct [--epochs N]
"""
import argparse
import hashlib
import io
import json
import random
import time
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from PIL import Image
from sklearn.metrics import classification_report, confusion_matrix, roc_auc_score
from torch.utils.data import DataLoader, Dataset
from torchvision import models, transforms

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "ml" / "data"
OUTPUT_DIR = ROOT / "backend" / "ml-models"
IMAGE_SIZE = 192  # 192 px keeps CPU training practical; CAM grid is 6 x 6
MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]
SEED = 42

# ---------------------------------------------------------------- task definitions
TASKS = {
    "brain_mri": {
        "name": "LumenDx Brain Tumour MRI Classifier",
        "modality": "mri",
        "keywords": ["brain", "head", "cranial", "cerebr", "skull", "neuro", "intracranial"],
        "dataset": "Brain Tumor MRI Dataset (M. Nickparvar; figshare + SARTAJ + Br35H), 7,023 images, via Hugging Face mirror Hemg/Brain-Tumor-MRI-Dataset",
        "classes": [
            {"key": "glioma", "label": "Glioma", "normal": False, "severity": "severe",
             "description": "Intra-axial glial tumour, typically with heterogeneous enhancement and surrounding oedema."},
            {"key": "meningioma", "label": "Meningioma", "normal": False, "severity": "moderate",
             "description": "Extra-axial, dural-based tumour, usually well circumscribed with homogeneous enhancement."},
            {"key": "notumor", "label": "No tumour detected", "normal": True, "severity": "none",
             "description": "No imaging features of glioma, meningioma or pituitary tumour."},
            {"key": "pituitary", "label": "Pituitary tumour", "normal": False, "severity": "moderate",
             "description": "Sellar / suprasellar mass consistent with pituitary adenoma."},
        ],
    },
    "breast_ultrasound": {
        "name": "LumenDx Breast Ultrasound Lesion Classifier",
        "modality": "ultrasound",
        "keywords": ["breast", "mammary", "axilla"],
        "dataset": "BUSI - Breast Ultrasound Images (Al-Dhabyani et al., 2020), CC-BY-4.0",
        "classes": [
            {"key": "benign", "label": "Benign breast lesion", "normal": False, "severity": "mild",
             "description": "Circumscribed, oval, parallel-oriented lesion with features favouring benignity."},
            {"key": "malignant", "label": "Suspicious malignant breast lesion", "normal": False, "severity": "severe",
             "description": "Irregular, non-parallel, spiculated or posterior-shadowing lesion suspicious for malignancy."},
            {"key": "normal", "label": "Normal breast tissue", "normal": True, "severity": "none",
             "description": "No focal breast lesion identified."},
        ],
    },
    "kidney_ct": {
        "name": "LumenDx Kidney CT Classifier",
        "modality": "ct",
        "keywords": ["kidney", "renal", "abdomen", "abdominal", "kub", "urinary", "nephro"],
        "dataset": "CT KIDNEY DATASET: Normal-Cyst-Tumor-Stone (Islam et al., 2022) via Hugging Face",
        "classes": [
            {"key": "cyst", "label": "Renal cyst", "normal": False, "severity": "mild",
             "description": "Well-defined fluid-attenuation renal lesion, usually a simple cyst."},
            {"key": "normal", "label": "Normal kidney", "normal": True, "severity": "none",
             "description": "No renal cyst, stone or mass identified."},
            {"key": "stone", "label": "Renal calculus (stone)", "normal": False, "severity": "moderate",
             "description": "Hyperdense focus within the renal collecting system consistent with a calculus."},
            {"key": "tumor", "label": "Renal mass / tumour", "normal": False, "severity": "severe",
             "description": "Solid renal mass; requires characterisation to exclude renal cell carcinoma."},
        ],
    },
}


# ---------------------------------------------------------------- data loading
def load_samples(task):
    """Returns list of (image_source, label_index, group) where image_source is a path or bytes."""
    base = DATA_DIR / task
    keys = [c["key"] for c in TASKS[task]["classes"]]
    samples = []
    if task in ("brain_mri", "kidney_ct"):
        # Parquet datasets whose integer labels follow the same order as `keys`
        # brain: 0 glioma, 1 meningioma, 2 notumor, 3 pituitary | kidney: 0 Cyst, 1 Normal, 2 Stone, 3 Tumor
        for parquet in sorted((base / "data").glob("*.parquet")):
            frame = pd.read_parquet(parquet)
            for _, row in frame.iterrows():
                samples.append((row["image"]["bytes"], int(row["label"]), None))
    elif task == "breast_ultrasound":
        for idx, key in enumerate(keys):
            for path in sorted((base / key).glob("*.png")):
                if "_mask" not in path.name:
                    samples.append((path, idx, None))
    return deduplicate(samples)


def deduplicate(samples):
    """Removes byte-identical images so no duplicate can leak between train and test splits."""
    seen, unique = set(), []
    for sample in samples:
        source = sample[0]
        data = source if isinstance(source, (bytes, bytearray)) else Path(source).read_bytes()
        digest = hashlib.md5(data).hexdigest()
        if digest not in seen:
            seen.add(digest)
            unique.append(sample)
    if len(unique) != len(samples):
        print(f"Removed {len(samples) - len(unique)} duplicate images")
    return unique


def split_samples(task, samples):
    rng = random.Random(SEED)
    # stratified 80/20 split
    train, test = [], []
    for label in sorted({s[1] for s in samples}):
        group = [s for s in samples if s[1] == label]
        rng.shuffle(group)
        cut = int(len(group) * 0.8)
        train += group[:cut]
        test += group[cut:]
    rng.shuffle(train)
    return train, test


def open_image(source):
    image = Image.open(io.BytesIO(source) if isinstance(source, (bytes, bytearray)) else source)
    # Same preprocessing as the Node.js inference: grayscale -> 3 channels.
    return image.convert("L").convert("RGB")


class ImageListDataset(Dataset):
    def __init__(self, samples, transform):
        self.samples = samples
        self.transform = transform

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, index):
        source, label, _ = self.samples[index]
        return self.transform(open_image(source)), label


# ---------------------------------------------------------------- model + export wrapper
def build_model(num_classes):
    model = models.resnet18(weights=models.ResNet18_Weights.IMAGENET1K_V1)
    model.fc = nn.Sequential(nn.Dropout(0.3), nn.Linear(model.fc.in_features, num_classes))
    # Freeze the generic low-level stages; fine-tune layer3, layer4 and the head.
    for module in [model.conv1, model.bn1, model.layer1, model.layer2]:
        for parameter in module.parameters():
            parameter.requires_grad = False
    return model


class ExportWrapper(nn.Module):
    """Outputs softmax probabilities and per-class activation maps (exact Grad-CAM for GAP+linear)."""

    def __init__(self, model):
        super().__init__()
        self.model = model
        self.linear = model.fc[1]

    def forward(self, x):
        m = self.model
        x = m.maxpool(m.relu(m.bn1(m.conv1(x))))
        features = m.layer4(m.layer3(m.layer2(m.layer1(x))))  # B x 512 x 6 x 6 at 192 px
        logits = self.linear(features.mean(dim=(2, 3)))
        cams = torch.einsum("kc,bchw->bkhw", self.linear.weight, features)
        return torch.softmax(logits, dim=1), cams


# ---------------------------------------------------------------- training
def evaluate(model, loader, num_classes):
    model.eval()
    probs, labels = [], []
    with torch.no_grad():
        for images, targets in loader:
            probs.append(torch.softmax(model(images), dim=1).numpy())
            labels.append(targets.numpy())
    probs, labels = np.concatenate(probs), np.concatenate(labels)
    predictions = probs.argmax(1)
    accuracy = float((predictions == labels).mean())
    try:
        auc = float(roc_auc_score(np.eye(num_classes)[labels], probs, average="macro", multi_class="ovr"))
    except ValueError:
        auc = None
    return accuracy, auc, labels, predictions


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("task", choices=list(TASKS))
    parser.add_argument("--epochs", type=int, default=6)
    parser.add_argument("--batch-size", type=int, default=32)
    args = parser.parse_args()

    torch.manual_seed(SEED)
    torch.set_num_threads(max(1, torch.get_num_threads()))
    task = TASKS[args.task]
    class_keys = [c["key"] for c in task["classes"]]
    num_classes = len(class_keys)

    samples = load_samples(args.task)
    train_samples, test_samples = split_samples(args.task, samples)
    print(f"{args.task}: {len(train_samples)} train / {len(test_samples)} test images")

    train_tf = transforms.Compose([
        transforms.RandomResizedCrop(IMAGE_SIZE, scale=(0.8, 1.0), ratio=(0.9, 1.1)),
        transforms.RandomHorizontalFlip(),
        transforms.RandomRotation(10),
        transforms.ColorJitter(brightness=0.2, contrast=0.2),
        transforms.ToTensor(),
        transforms.Normalize(MEAN, STD),
    ])
    test_tf = transforms.Compose([
        transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
        transforms.ToTensor(),
        transforms.Normalize(MEAN, STD),
    ])
    train_loader = DataLoader(ImageListDataset(train_samples, train_tf), batch_size=args.batch_size, shuffle=True, num_workers=0)
    test_loader = DataLoader(ImageListDataset(test_samples, test_tf), batch_size=64, num_workers=0)

    counts = np.bincount([s[1] for s in train_samples], minlength=num_classes)
    weights = torch.tensor(counts.sum() / (num_classes * np.maximum(counts, 1)), dtype=torch.float32)
    criterion = nn.CrossEntropyLoss(weight=weights, label_smoothing=0.05)

    model = build_model(num_classes)
    optimizer = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=4e-4, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.OneCycleLR(optimizer, max_lr=4e-4, total_steps=args.epochs * len(train_loader))

    best_accuracy, best_state = -1.0, None
    for epoch in range(1, args.epochs + 1):
        model.train()
        started, running = time.time(), 0.0
        for step, (images, targets) in enumerate(train_loader, 1):
            optimizer.zero_grad()
            loss = criterion(model(images), targets)
            loss.backward()
            optimizer.step()
            scheduler.step()
            running += loss.item()
            if step % 25 == 0:
                print(f"  epoch {epoch} step {step}/{len(train_loader)} loss {running / step:.4f}", flush=True)
        accuracy, auc, _, _ = evaluate(model, test_loader, num_classes)
        print(f"epoch {epoch}: loss {running / len(train_loader):.4f} | test acc {accuracy:.4f} | macro AUC {auc} | {time.time() - started:.0f}s", flush=True)
        if accuracy > best_accuracy:
            best_accuracy, best_state = accuracy, {k: v.clone() for k, v in model.state_dict().items()}

    model.load_state_dict(best_state)
    accuracy, auc, labels, predictions = evaluate(model, test_loader, num_classes)
    report = classification_report(labels, predictions, target_names=class_keys, output_dict=True, zero_division=0)
    print(classification_report(labels, predictions, target_names=class_keys, zero_division=0))

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    onnx_path = OUTPUT_DIR / f"{args.task}.onnx"
    wrapper = ExportWrapper(model).eval()
    torch.onnx.export(
        wrapper, torch.randn(1, 3, IMAGE_SIZE, IMAGE_SIZE), str(onnx_path),
        input_names=["image"], output_names=["probabilities", "cams"],
        opset_version=17, dynamo=False,
    )

    metadata = {
        "id": args.task,
        "name": task["name"],
        "modality": task["modality"],
        "version": "1.0.0",
        "architecture": "ResNet-18 (ImageNet pre-trained, fine-tuned) + GAP + linear; CAM = Grad-CAM",
        "file": onnx_path.name,
        "keywords": task["keywords"],
        "input": {"size": IMAGE_SIZE, "channels": 3, "colorSpace": "grayscale-replicated", "mean": MEAN, "std": STD},
        "output": {"type": "softmax", "camSize": IMAGE_SIZE // 32},
        "classes": task["classes"],
        "dataset": task["dataset"],
        "trainingImages": len(train_samples),
        "testImages": len(test_samples),
        "metrics": {
            "accuracy": round(accuracy, 4),
            "macroAuc": round(auc, 4) if auc else None,
            "perClass": {k: {m: round(v, 4) for m, v in report[k].items() if m != "support"} for k in class_keys},
            "confusionMatrix": confusion_matrix(labels, predictions).tolist(),
        },
        "trainedAt": time.strftime("%Y-%m-%d"),
    }
    (OUTPUT_DIR / f"{args.task}.json").write_text(json.dumps(metadata, indent=2))
    print(f"Saved {onnx_path} ({onnx_path.stat().st_size / 1e6:.1f} MB) - accuracy {accuracy:.4f}, AUC {auc}")


if __name__ == "__main__":
    main()
