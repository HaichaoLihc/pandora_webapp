import path from "node:path";
import { readFile } from "node:fs/promises";
import { NextRequest, NextResponse } from "next/server";

const RELATIVE_IMAGE_PATH_PATTERN =
  /^data\/images\/[A-Za-z0-9_-]+\/[A-Za-z0-9._-]+\.(png|jpe?g|webp|gif)$/i;

function contentTypeFromExtension(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();

  if (ext === ".png") {
    return "image/png";
  }
  if (ext === ".jpg" || ext === ".jpeg") {
    return "image/jpeg";
  }
  if (ext === ".webp") {
    return "image/webp";
  }
  if (ext === ".gif") {
    return "image/gif";
  }

  return "application/octet-stream";
}

export async function GET(request: NextRequest) {
  try {
    const rawPath = request.nextUrl.searchParams.get("path");
    if (!rawPath) {
      return NextResponse.json({ error: "Missing path query parameter" }, { status: 400 });
    }

    const normalizedRelativePath = rawPath.replace(/\\/g, "/").replace(/^\/+/, "");
    if (!RELATIVE_IMAGE_PATH_PATTERN.test(normalizedRelativePath)) {
      return NextResponse.json({ error: "Invalid image path" }, { status: 400 });
    }

    const imagesBaseDirectory = path.resolve(process.cwd(), "data", "images");
    const absoluteFilePath = path.resolve(process.cwd(), normalizedRelativePath);

    if (
      absoluteFilePath !== imagesBaseDirectory &&
      !absoluteFilePath.startsWith(`${imagesBaseDirectory}${path.sep}`)
    ) {
      return NextResponse.json({ error: "Invalid image path" }, { status: 400 });
    }

    const imageBytes = await readFile(absoluteFilePath);
    return new NextResponse(imageBytes, {
      status: 200,
      headers: {
        "Content-Type": contentTypeFromExtension(absoluteFilePath),
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "ENOENT"
    ) {
      return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }

    console.error("GET /api/item-image failed", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
