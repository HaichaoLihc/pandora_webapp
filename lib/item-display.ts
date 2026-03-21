type ItemLike = {
  imagePaths: string[];
};

function normalizeRawPath(rawPath: string): string {
  return rawPath.replace(/\\/g, "/").trim();
}

function toRenderableImageSrc(rawPath: string): string {
  const normalized = normalizeRawPath(rawPath).replace(/^\/+/, "");

  if (/^https?:\/\//i.test(normalized)) {
    return normalized;
  }

  if (normalized.startsWith("data/images/")) {
    return `/api/item-image?path=${encodeURIComponent(normalized)}`;
  }

  if (normalized.startsWith("public/")) {
    return `/${normalized.slice("public/".length)}`;
  }

  return normalized.startsWith("/") ? normalized : `/${normalized}`;
}

function findPreferredImage(paths: string[]): string | null {
  const normalized = paths.map((path) => normalizeRawPath(path));
  const zeroImage = normalized.find((path) => /\/0\.(png|jpg|jpeg|webp|gif)$/i.test(path));
  if (zeroImage) {
    return toRenderableImageSrc(zeroImage);
  }

  const mainImage = normalized.find((path) => /\/main\.(png|jpg|jpeg|webp|gif)$/i.test(path));
  if (mainImage) {
    return toRenderableImageSrc(mainImage);
  }

  if (normalized[0]) {
    return toRenderableImageSrc(normalized[0]);
  }

  return null;
}

export function resolveItemMainImage(item: ItemLike): string {
  const fromList = findPreferredImage(item.imagePaths);
  if (fromList) {
    return fromList;
  }

  return "/images/image_01.jpg";
}
