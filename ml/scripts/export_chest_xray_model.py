"""
Downloads the pre-trained TorchXRayVision DenseNet-121 ("densenet121-res224-all") and exports it to ONNX.

Model: Cohen et al., "TorchXRayVision: A library of chest X-ray datasets and models" (MIDL 2022).
Trained on NIH ChestX-ray14, CheXpert, MIMIC-CXR, PadChest, RSNA Pneumonia, Google, OpenI and Kaggle datasets.
Weights licence: Apache-2.0 (https://github.com/mlmed/torchxrayvision).

The exported graph outputs:
  probabilities : 1 x 18  calibrated scores (0.5 = the model's operating point, same as xrv op_norm)
  cams          : 1 x 18 x 7 x 7  class activation maps (DenseNet head is ReLU + GAP + linear => CAM == Grad-CAM)
"""
import json
import time
from pathlib import Path

import torch
import torch.nn as nn
import torch.nn.functional as F
import torchxrayvision as xrv

OUTPUT_DIR = Path(__file__).resolve().parents[2] / "backend" / "ml-models"

# Human-readable labels, severity and descriptions for every pathology the model predicts.
PATHOLOGY_INFO = {
    "Atelectasis": ("Atelectasis", "moderate", "Partial collapse or incomplete expansion of lung tissue."),
    "Consolidation": ("Consolidation", "moderate", "Air spaces filled with fluid, pus or cells, often due to pneumonia."),
    "Infiltration": ("Pulmonary infiltrate", "moderate", "Abnormal substance accumulating within the lung parenchyma."),
    "Pneumothorax": ("Pneumothorax", "severe", "Air in the pleural space causing partial or complete lung collapse."),
    "Edema": ("Pulmonary oedema", "severe", "Fluid accumulation in the lungs, frequently cardiogenic."),
    "Emphysema": ("Emphysema", "moderate", "Hyperinflated lungs with destruction of alveolar walls."),
    "Fibrosis": ("Pulmonary fibrosis", "moderate", "Scarring and thickening of lung tissue."),
    "Effusion": ("Pleural effusion", "moderate", "Fluid collection in the pleural space blunting the costophrenic angle."),
    "Pneumonia": ("Pneumonia", "moderate", "Infective inflammation of the lung with air-space opacity."),
    "Pleural_Thickening": ("Pleural thickening", "mild", "Thickened pleura, often from prior inflammation or asbestos exposure."),
    "Cardiomegaly": ("Cardiomegaly", "moderate", "Enlarged cardiac silhouette (cardiothoracic ratio > 0.5)."),
    "Nodule": ("Pulmonary nodule", "moderate", "Small rounded opacity (< 3 cm) in the lung."),
    "Mass": ("Pulmonary mass", "severe", "Lung opacity larger than 3 cm that needs further evaluation."),
    "Hernia": ("Hiatal hernia", "mild", "Herniation of abdominal contents through the diaphragm."),
    "Lung Lesion": ("Lung lesion", "moderate", "Focal abnormality of lung tissue."),
    "Fracture": ("Rib / bone fracture", "moderate", "Discontinuity of a rib or other visible bone."),
    "Lung Opacity": ("Lung opacity", "mild", "Area of increased density in the lung field."),
    "Enlarged Cardiomediastinum": ("Enlarged cardiomediastinum", "moderate", "Widened cardiomediastinal silhouette."),
}


class ExportWrapper(nn.Module):
    def __init__(self, model):
        super().__init__()
        self.features = model.features
        self.classifier = model.classifier
        thresholds = model.op_threshs.clone().float()
        self.register_buffer("thresholds", torch.nan_to_num(thresholds, nan=0.5))

    def forward(self, x):
        features = F.relu(self.features(x))  # 1 x 1024 x 7 x 7
        logits = self.classifier(features.mean(dim=(2, 3)))
        raw = torch.sigmoid(logits)
        t = self.thresholds.unsqueeze(0)
        calibrated = torch.where(raw < t, raw / (t * 2), 1.0 - (1.0 - raw) / ((1.0 - t) * 2))
        cams = torch.einsum("kc,bchw->bkhw", self.classifier.weight, features)
        return calibrated, cams


def main():
    model = xrv.models.DenseNet(weights="densenet121-res224-all").eval()
    wrapper = ExportWrapper(model).eval()

    # Sanity check: wrapper must reproduce the library's own output.
    sample = torch.rand(1, 1, 224, 224) * 2048 - 1024
    with torch.no_grad():
        reference = model(sample)
        ours, _ = wrapper(sample)
    valid = ~torch.isnan(reference)
    difference = (reference[valid] - ours[valid]).abs().max().item()
    print(f"max difference vs torchxrayvision: {difference:.2e}")
    assert difference < 1e-4

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    onnx_path = OUTPUT_DIR / "chest_xray.onnx"
    torch.onnx.export(wrapper, sample, str(onnx_path), input_names=["image"], output_names=["probabilities", "cams"], opset_version=17, dynamo=False)

    classes = []
    for index, key in enumerate(model.pathologies):
        if not key or torch.isnan(model.op_threshs[index]):
            continue  # output not trained in this model
        label, severity, description = PATHOLOGY_INFO.get(key, (key, "moderate", key))
        classes.append({"index": index, "key": key, "label": label, "severity": severity, "description": description, "normal": False})

    metadata = {
        "id": "chest_xray",
        "name": "TorchXRayVision DenseNet-121 (all datasets)",
        "modality": "xray",
        "version": "densenet121-res224-all",
        "architecture": "DenseNet-121, multi-label sigmoid, calibrated operating points; CAM = Grad-CAM",
        "file": onnx_path.name,
        "keywords": ["chest", "thorax", "thoracic", "lung", "pulmonary", "cxr", "cardiac", "rib", "heart"],
        # resize "center-crop" reproduces xrv.datasets.XRayCenterCrop + XRayResizer
        "input": {"size": 224, "channels": 1, "colorSpace": "grayscale", "range": [-1024, 1024], "resize": "center-crop"},
        # 0.5 is the calibrated operating point; LumenDx reports findings from 0.6 to limit borderline calls.
        "output": {"type": "multilabel-calibrated", "threshold": 0.6, "camSize": 7},
        "classes": classes,
        "dataset": "NIH ChestX-ray14, CheXpert, MIMIC-CXR, PadChest, RSNA Pneumonia, Google, OpenI, Kaggle",
        "source": "https://github.com/mlmed/torchxrayvision (Apache-2.0)",
        "citation": "Cohen JP et al. TorchXRayVision: A library of chest X-ray datasets and models. MIDL 2022.",
        "metrics": {"note": "See the TorchXRayVision paper for per-dataset AUCs (mean AUC approx. 0.80-0.90 across pathologies)."},
        "exportedAt": time.strftime("%Y-%m-%d"),
    }
    (OUTPUT_DIR / "chest_xray.json").write_text(json.dumps(metadata, indent=2))
    print(f"Saved {onnx_path} ({onnx_path.stat().st_size / 1e6:.1f} MB) with {len(classes)} pathologies")


if __name__ == "__main__":
    main()
