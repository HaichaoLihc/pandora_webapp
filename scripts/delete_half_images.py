#!/usr/bin/env python3
"""Delete half of image files in each folder under data/images.

Rules:
- If a folder contains `main.png`, keep only `main.png` and delete other images.
- Otherwise, delete half of image files (floor division), keeping the first half
  in sorted order.
"""

from __future__ import annotations

import argparse
from pathlib import Path


IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".avif"}


def natural_image_sort_key(path: Path) -> tuple[int, int | str, str]:
    stem = path.stem
    if stem.isdigit():
        return (0, int(stem), path.name.lower())
    return (1, stem.lower(), path.name.lower())


def list_image_files(folder: Path) -> list[Path]:
    return [
        path
        for path in folder.iterdir()
        if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS
    ]


def pick_files_to_delete(image_files: list[Path]) -> list[Path]:
    if any(path.name == "main.png" for path in image_files):
        return [path for path in image_files if path.name != "main.png"]

    sorted_files = sorted(image_files, key=natural_image_sort_key)
    delete_count = len(sorted_files) // 2
    if delete_count == 0:
        return []
    return sorted_files[-delete_count:]


def run(root: Path, dry_run: bool) -> None:
    if not root.exists() or not root.is_dir():
        raise ValueError(f"Invalid images directory: {root}")

    total_deleted = 0
    total_folders_changed = 0

    folders = sorted(path for path in root.iterdir() if path.is_dir())
    for folder in folders:
        image_files = list_image_files(folder)
        if not image_files:
            continue

        to_delete = pick_files_to_delete(image_files)
        if not to_delete:
            continue

        total_folders_changed += 1
        for file_path in sorted(to_delete, key=natural_image_sort_key):
            if dry_run:
                print(f"[dry-run] delete {file_path}")
            else:
                file_path.unlink(missing_ok=True)
                print(f"deleted {file_path}")
            total_deleted += 1

    mode = "Would delete" if dry_run else "Deleted"
    print(f"{mode} {total_deleted} file(s) across {total_folders_changed} folder(s).")


def main() -> None:
    parser = argparse.ArgumentParser(description="Delete half of images in each folder.")
    parser.add_argument(
        "--root",
        default="data/images",
        help="Root directory containing image folders (default: data/images).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Show files that would be deleted without deleting them.",
    )
    args = parser.parse_args()

    run(root=Path(args.root), dry_run=args.dry_run)


if __name__ == "__main__":
    main()
