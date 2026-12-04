"""Explicit disposable CI boundary shared by Atlas recovery scripts."""
import os
from pathlib import Path

def recovery_root():
    if os.environ.get("GITHUB_ACTIONS")=="true":
        key="RUNNER_TEMP"
    elif os.environ.get("WORKERS_CI")=="1" and os.environ.get("ATLAS_CF_RECOVERY") in {"stage-only","static-public"}:
        key="ATLAS_RECOVERY_TEMP"
    else:
        raise SystemExit("Atlas live data only in approved disposable cloud recovery runner")
    root=Path(os.environ[key]).resolve(strict=True)
    if not root.is_dir() or root==Path("/") or root==Path.cwd().resolve():
        raise ValueError("Invalid recovery temporary directory")
    return root

def recovery_path(value):
    p=Path(value).resolve()
    if not p.is_relative_to(recovery_root()):
        raise ValueError("Source and export data must remain in recovery temp")
    return p
