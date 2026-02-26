#!/usr/bin/env python3
"""Generate sample JPEG files for image paths listed in prisma/seed.ts."""

from __future__ import annotations

import argparse
import hashlib
import re
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ITEM_PATTERN = re.compile(
    r'\{\s*slug:\s*"(?P<slug>[^"]+)",\s*imagePath:\s*"(?P<imagePath>[^"]+)",\s*tags:\s*"(?P<tags>[^"]*)"\s*\}',
    re.MULTILINE,
)


def pick_colors(slug: str) -> tuple[tuple[int, int, int], tuple[int, int, int]]:
    digest = hashlib.sha256(slug.encode("utf-8")).digest()
    c1 = (40 + digest[0] % 180, 40 + digest[1] % 180, 40 + digest[2] % 180)
    c2 = (40 + digest[3] % 180, 40 + digest[4] % 180, 40 + digest[5] % 180)
    return c1, c2


def load_font(size: int) -> ImageFont.ImageFont:
    font_paths = [
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/System/Library/Fonts/Supplemental/Arial.ttf",
    ]
    for path in font_paths:
        try:
            return ImageFont.truetype(path, size=size)
        except OSError:
            continue
    return ImageFont.load_default()


def draw_gradient(width: int, height: int, start: tuple[int, int, int], end: tuple[int, int, int]) -> Image.Image:
    image = Image.new("RGB", (width, height))
    px = image.load()
    for y in range(height):
        t = y / max(height - 1, 1)
        r = int(start[0] * (1 - t) + end[0] * t)
        g = int(start[1] * (1 - t) + end[1] * t)
        b = int(start[2] * (1 - t) + end[2] * t)
        for x in range(width):
            px[x, y] = (r, g, b)
    return image


def text_width(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.ImageFont) -> int:
    left, _, right, _ = draw.textbbox((0, 0), text, font=font)
    return right - left


def generate_image(path: Path, slug: str, tags: str, size: tuple[int, int]) -> None:
    width, height = size
    color1, color2 = pick_colors(slug)
    image = draw_gradient(width, height, color1, color2)
    draw = ImageDraw.Draw(image)

    title_font = load_font(72)
    tags_font = load_font(38)

    overlay_h = 220
    draw.rectangle(
        [(0, height - overlay_h), (width, height)],
        fill=(0, 0, 0, 90),
    )

    title = slug.replace("_", " ").upper()
    tags_text = f"tags: {tags}"

    title_w = text_width(draw, title, title_font)
    tags_w = text_width(draw, tags_text, tags_font)

    draw.text(((width - title_w) / 2, height - 185), title, font=title_font, fill=(255, 255, 255))
    draw.text(((width - tags_w) / 2, height - 92), tags_text, font=tags_font, fill=(240, 240, 240))

    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, format="JPEG", quality=92, optimize=True)


def parse_seed(seed_path: Path) -> list[dict[str, str]]:
    content = seed_path.read_text(encoding="utf-8")
    items = [m.groupdict() for m in ITEM_PATTERN.finditer(content)]
    if not items:
        raise ValueError(f"No seeded items found in {seed_path}")
    return items


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate sample images for seeded DB items.")
    parser.add_argument("--seed", default="prisma/seed.ts", help="Path to seed file.")
    parser.add_argument("--public", default="public", help="Public directory root.")
    parser.add_argument("--width", type=int, default=1200, help="Image width.")
    parser.add_argument("--height", type=int, default=800, help="Image height.")
    args = parser.parse_args()

    seed_path = Path(args.seed)
    public_root = Path(args.public)
    items = parse_seed(seed_path)

    for item in items:
        relative_image_path = item["imagePath"].lstrip("/")
        output_path = public_root / relative_image_path
        generate_image(
            output_path,
            slug=item["slug"],
            tags=item["tags"],
            size=(args.width, args.height),
        )
        print(f"Generated {output_path}")

    print(f"Done. Generated {len(items)} images.")


if __name__ == "__main__":
    main()
