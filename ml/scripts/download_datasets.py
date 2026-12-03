"""
Downloads the open medical imaging datasets used to train LumenDx specialist models.

Usage:  python ml/scripts/download_datasets.py [brain_mri] [breast_ultrasound] [kidney_ct]
Data is stored in ml/data/<task>/ (git-ignored).
"""
import sys
from pathlib import Path

from huggingface_hub import snapshot_download

DATA_DIR = Path(__file__).resolve().parents[1] / "data"

DATASETS = {
    # Brain Tumor MRI Dataset (M. Nickparvar, 7,023 slices): glioma / meningioma / notumor / pituitary.
    # Single-parquet Hugging Face mirror (much faster than downloading 7,000 separate files).
    "brain_mri": {
        "repo": "Hemg/Brain-Tumor-MRI-Dataset",
        "allow": ["data/*.parquet", "README.md"],
    },
    # BUSI breast ultrasound: normal / benign / malignant, 780 images (CC-BY-4.0)
    "breast_ultrasound": {
        "repo": "theshoaibme/panorgan-busi-breast-ultrasound",
        "allow": ["normal/*", "benign/*", "malignant/*", "README.md"],
    },
    # Kidney CT axial slices: Cyst / Normal / Stone / Tumor (validation + test splits, ~3,700 images)
    "kidney_ct": {
        "repo": "mhmad240/kidney-ct-classification",
        "allow": ["data/validation-*", "data/test-*", "README.md"],
    },
}


def main(tasks):
    for task in tasks:
        spec = DATASETS[task]
        target = DATA_DIR / task
        print(f"Downloading {spec['repo']} -> {target}")
        snapshot_download(
            repo_id=spec["repo"],
            repo_type="dataset",
            local_dir=target,
            allow_patterns=spec["allow"],
            max_workers=8,
        )
        print(f"  done: {task}")


if __name__ == "__main__":
    main(sys.argv[1:] or list(DATASETS))
