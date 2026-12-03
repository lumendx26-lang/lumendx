"""Trains every LumenDx specialist model in sequence. Logs go to ml/logs/<task>.log.

Usage: python ml/scripts/train_all.py
"""
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LOG_DIR = ROOT / "ml" / "logs"
JOBS = [
    ("brain_mri", 5, ROOT / "ml" / "data" / "brain_mri" / "data"),
    ("breast_ultrasound", 12, ROOT / "ml" / "data" / "breast_ultrasound" / "malignant"),
    ("kidney_ct", 4, ROOT / "ml" / "data" / "kidney_ct" / "data"),
]


def wait_for(path, timeout_s=3600):
    started = time.time()
    while not (path.exists() and any(path.iterdir())):
        if time.time() - started > timeout_s:
            raise TimeoutError(f"Dataset not found: {path}. Run download_datasets.py first.")
        time.sleep(20)


def main():
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    for task, epochs, data_path in JOBS:
        wait_for(data_path)
        with open(LOG_DIR / f"{task}.log", "w", encoding="utf-8") as log:
            code = subprocess.call(
                [sys.executable, "-u", str(ROOT / "ml" / "scripts" / "train_specialist.py"), task, "--epochs", str(epochs)],
                stdout=log, stderr=subprocess.STDOUT, cwd=ROOT,
            )
        print(f"{task}: exit code {code}", flush=True)


if __name__ == "__main__":
    main()
