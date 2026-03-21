import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

type CliOptions = {
  imagesDir: string;
  imagePathPrefix: string;
  write: boolean;
  batchSize: number;
};

type PlannedUpdate = {
  id: string;
  oldPaths: string[];
  nextPaths: string[];
};

const ALLOWED_IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);

function toPosixPath(value: string): string {
  return value.replace(/\\/g, "/").trim();
}

function parsePositiveInt(value: string, fieldName: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${fieldName} must be a positive integer. Received: ${value}`);
  }
  return parsed;
}

function sortImageNames(names: string[]): string[] {
  function rank(name: string): number {
    if (/^0\./i.test(name)) {
      return 0;
    }
    if (/^main\./i.test(name)) {
      return 1;
    }
    if (/^\d+\./.test(name)) {
      return 2;
    }
    return 3;
  }

  function numericStem(name: string): number | null {
    const stem = path.parse(name).name;
    if (!/^\d+$/.test(stem)) {
      return null;
    }
    return Number.parseInt(stem, 10);
  }

  return [...names].sort((a, b) => {
    const rankA = rank(a);
    const rankB = rank(b);

    if (rankA !== rankB) {
      return rankA - rankB;
    }

    const numA = numericStem(a);
    const numB = numericStem(b);

    if (numA !== null && numB !== null) {
      return numA - numB;
    }

    return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  });
}

function collectImagePaths(imagesDir: string, imagePathPrefix: string, itemId: string): string[] {
  const itemDir = path.join(imagesDir, itemId);
  if (!existsSync(itemDir)) {
    return [];
  }

  const imageNames = readdirSync(itemDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => ALLOWED_IMAGE_EXTENSIONS.has(path.extname(name).toLowerCase()));

  const sortedNames = sortImageNames(imageNames);
  return sortedNames.map((name) => path.posix.join(imagePathPrefix, itemId, name));
}

function areEqualPaths(a: string[], b: string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }

  for (let i = 0; i < a.length; i += 1) {
    if (toPosixPath(a[i]) !== toPosixPath(b[i])) {
      return false;
    }
  }

  return true;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function parseArgs(argv: string[]): CliOptions {
  const cwd = process.cwd();
  const defaultImagesDir = path.join(cwd, "data", "images");
  const relativeDefault = path.relative(cwd, defaultImagesDir).split(path.sep).join(path.posix.sep);

  let imagesDir = defaultImagesDir;
  let imagePathPrefix = relativeDefault;
  let write = false;
  let batchSize = parsePositiveInt(process.env.SYNC_IMAGE_PATHS_BATCH_SIZE ?? "100", "SYNC_IMAGE_PATHS_BATCH_SIZE");

  for (const arg of argv) {
    if (arg === "--write") {
      write = true;
      continue;
    }
    if (arg.startsWith("--images-dir=")) {
      imagesDir = path.resolve(cwd, arg.slice("--images-dir=".length));
      continue;
    }
    if (arg.startsWith("--image-path-prefix=")) {
      imagePathPrefix = arg.slice("--image-path-prefix=".length);
      continue;
    }
    if (arg.startsWith("--batch-size=")) {
      batchSize = parsePositiveInt(arg.slice("--batch-size=".length), "batch size");
      continue;
    }
    if (arg === "--help") {
      console.log(`Usage:
  npx tsx scripts/sync_item_image_paths.ts [options]

Options:
  --write                     Apply updates to DB (default is dry-run)
  --images-dir=<path>         Root image directory (default: data/images)
  --image-path-prefix=<path>  Path prefix stored in DB (default: data/images)
  --batch-size=<n>            Update batch size (default: 100)
  --help                      Show this help

Env vars:
  DATABASE_URL / DIRECT_URL (Prisma datasource)
  SYNC_IMAGE_PATHS_BATCH_SIZE (optional default batch size)
`);
      process.exit(0);
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  return {
    imagesDir,
    imagePathPrefix: toPosixPath(imagePathPrefix).replace(/^\/+|\/+$/g, ""),
    write,
    batchSize,
  };
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));

  if (!existsSync(options.imagesDir)) {
    throw new Error(`Images directory not found: ${options.imagesDir}`);
  }

  const prisma = new PrismaClient();

  try {
    const items = await prisma.item.findMany({
      select: {
        id: true,
        imagePaths: true,
      },
      orderBy: {
        id: "asc",
      },
    });

    const plannedUpdates: PlannedUpdate[] = [];
    let foldersMissing = 0;

    for (const item of items) {
      const nextPaths = collectImagePaths(options.imagesDir, options.imagePathPrefix, item.id);
      if (nextPaths.length === 0) {
        foldersMissing += 1;
      }

      if (!areEqualPaths(item.imagePaths, nextPaths)) {
        plannedUpdates.push({
          id: item.id,
          oldPaths: item.imagePaths,
          nextPaths,
        });
      }
    }

    console.log(`Scanned items: ${items.length}`);
    console.log(`Items with no local images found: ${foldersMissing}`);
    console.log(`Rows needing image_paths updates: ${plannedUpdates.length}`);

    if (plannedUpdates.length > 0) {
      const preview = plannedUpdates.slice(0, 20);
      console.log("Preview of pending updates:");
      for (const update of preview) {
        console.log(
          `  - ${update.id}: ${update.oldPaths.length} -> ${update.nextPaths.length} paths` +
            (update.nextPaths[0] ? ` (first: ${update.nextPaths[0]})` : ""),
        );
      }
      if (plannedUpdates.length > preview.length) {
        console.log(`  ...and ${plannedUpdates.length - preview.length} more`);
      }
    }

    if (!options.write) {
      console.log("Dry run complete. Re-run with --write to apply updates.");
      return;
    }

    const batches = chunk(plannedUpdates, options.batchSize);
    for (let i = 0; i < batches.length; i += 1) {
      const batch = batches[i];
      await prisma.$transaction(
        batch.map((update) =>
          prisma.item.update({
            where: { id: update.id },
            data: { imagePaths: update.nextPaths },
          }),
        ),
      );
      console.log(`Updated batch ${i + 1}/${batches.length} (${batch.length} rows).`);
    }

    console.log("Image path synchronization complete.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
