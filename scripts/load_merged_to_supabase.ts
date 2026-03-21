import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

type PrimitiveRecord = Record<string, string | string[]>;

type CliOptions = {
  csvPath: string;
  imagesDir: string;
  imagePathPrefix: string;
  idColumn: string;
  imageColumn: string;
  table: string;
  onConflict: string;
  batchSize: number;
  dryRun: boolean;
  insertOnly: boolean;
  mode: "rest" | "postgres";
};

function parseCsv(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < content.length; i += 1) {
    const char = content[i];
    const next = content[i + 1];

    if (char === "\"") {
      if (inQuotes && next === "\"") {
        field += "\"";
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(field);
      field = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      continue;
    }

    field += char;
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  if (rows.length > 0 && rows[rows.length - 1].every((cell) => cell.trim() === "")) {
    rows.pop();
  }

  return rows;
}

function sortImageNames(names: string[]): string[] {
  return [...names].sort((a, b) => {
    const aMain = /^main\./i.test(a);
    const bMain = /^main\./i.test(b);
    if (aMain && !bMain) {
      return -1;
    }
    if (!aMain && bMain) {
      return 1;
    }

    const aBase = path.parse(a).name;
    const bBase = path.parse(b).name;
    const aNum = Number.parseInt(aBase, 10);
    const bNum = Number.parseInt(bBase, 10);
    const aIsNum = Number.isFinite(aNum) && String(aNum) === aBase;
    const bIsNum = Number.isFinite(bNum) && String(bNum) === bBase;

    if (aIsNum && bIsNum) {
      return aNum - bNum;
    }
    if (aIsNum && !bIsNum) {
      return -1;
    }
    if (!aIsNum && bIsNum) {
      return 1;
    }

    return a.localeCompare(b);
  });
}

function getImagePathsForId(imagesDir: string, imagePathPrefix: string, id: string): string[] {
  const itemImageDir = path.join(imagesDir, id);
  if (!existsSync(itemImageDir)) {
    return [];
  }

  const files = readdirSync(itemImageDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => /\.(png|jpg|jpeg|webp|gif)$/i.test(name));

  const sorted = sortImageNames(files);
  return sorted.map((name) => path.posix.join(imagePathPrefix, id, name));
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function parsePositiveInt(value: string, fieldName: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${fieldName} must be a positive integer. Received: ${value}`);
  }
  return parsed;
}

function validateIdentifier(value: string, fieldName: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) {
    throw new Error(`${fieldName} must be a valid SQL identifier. Received: ${value}`);
  }
  return value;
}

function parseArgs(argv: string[]): CliOptions {
  const cwd = process.cwd();
  const defaultCsvPath = path.join(cwd, "data", "merged.csv");
  const defaultImagesDir = path.join(cwd, "data", "images");
  const relativeImagesDir = path.relative(cwd, defaultImagesDir).split(path.sep).join(path.posix.sep);

  let csvPath = defaultCsvPath;
  let imagesDir = defaultImagesDir;
  let imagePathPrefix = relativeImagesDir;
  let idColumn = process.env.SUPABASE_ID_COLUMN ?? "id";
  let imageColumn = process.env.SUPABASE_IMAGE_COLUMN ?? "image_paths";
  let table = process.env.SUPABASE_TABLE ?? "items";
  let onConflict = process.env.SUPABASE_ON_CONFLICT ?? "id";
  let batchSize = parsePositiveInt(process.env.SUPABASE_BATCH_SIZE ?? "250", "SUPABASE_BATCH_SIZE");
  let dryRun = false;
  let insertOnly = false;
  let mode = (process.env.SUPABASE_LOAD_MODE ?? "postgres").toLowerCase() as "rest" | "postgres";

  for (const arg of argv) {
    if (arg === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (arg === "--insert-only") {
      insertOnly = true;
      continue;
    }
    if (arg.startsWith("--mode=")) {
      const parsedMode = arg.slice("--mode=".length).toLowerCase();
      if (parsedMode !== "rest" && parsedMode !== "postgres") {
        throw new Error(`Invalid mode: ${parsedMode}. Use rest or postgres.`);
      }
      mode = parsedMode;
      continue;
    }
    if (arg.startsWith("--csv=")) {
      csvPath = path.resolve(cwd, arg.slice("--csv=".length));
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
    if (arg.startsWith("--id-column=")) {
      idColumn = arg.slice("--id-column=".length);
      continue;
    }
    if (arg.startsWith("--image-column=")) {
      imageColumn = arg.slice("--image-column=".length);
      continue;
    }
    if (arg.startsWith("--table=")) {
      table = arg.slice("--table=".length);
      continue;
    }
    if (arg.startsWith("--on-conflict=")) {
      onConflict = arg.slice("--on-conflict=".length);
      continue;
    }
    if (arg.startsWith("--batch-size=")) {
      batchSize = parsePositiveInt(arg.slice("--batch-size=".length), "batch size");
      continue;
    }
    if (arg === "--help") {
      console.log(`Usage:
  npx tsx scripts/load_merged_to_supabase.ts [options]

Options:
  --csv=<path>                CSV file path (default: data/merged.csv)
  --images-dir=<path>         Image root directory (default: data/images)
  --image-path-prefix=<path>  Prefix stored in image paths (default: data/images)
  --id-column=<name>          CSV column used as item id (default: id)
  --image-column=<name>       Destination field name for image paths (default: image_paths)
  --table=<name>              Supabase table name (default: items)
  --on-conflict=<column>      Upsert conflict target column (default: id)
  --batch-size=<n>            Rows per request (default: 250)
  --mode=<rest|postgres>      Upload mode (default: postgres)
  --insert-only               Insert only; disable upsert mode
  --dry-run                   Parse/enrich only, do not upload
  --help                      Show this help

Env vars:
  For --mode=postgres:
    DATABASE_URL (or equivalent Prisma datasource env)
  For --mode=rest:
    SUPABASE_URL
    SUPABASE_SERVICE_ROLE_KEY
`);
      process.exit(0);
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  return {
    csvPath,
    imagesDir,
    imagePathPrefix,
    idColumn,
    imageColumn,
    table,
    onConflict,
    batchSize,
    dryRun,
    insertOnly,
    mode,
  };
}

function buildRecords(rows: string[][], options: CliOptions): { records: PrimitiveRecord[]; missingImages: number } {
  if (rows.length < 2) {
    throw new Error("CSV has no data rows.");
  }

  const header = rows[0];
  const records: PrimitiveRecord[] = [];
  let missingImages = 0;

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    const record: PrimitiveRecord = {};

    for (let col = 0; col < header.length; col += 1) {
      const key = (header[col] ?? "").trim();
      if (!key) {
        continue;
      }
      record[key] = row[col] ?? "";
    }

    const rawId = record[options.idColumn];
    const itemId = typeof rawId === "string" ? rawId.trim() : "";
    if (!itemId) {
      throw new Error(`Missing "${options.idColumn}" at CSV row ${i + 1}.`);
    }

    const imagePaths = getImagePathsForId(options.imagesDir, options.imagePathPrefix, itemId);
    if (imagePaths.length === 0) {
      missingImages += 1;
    }
    record[options.imageColumn] = imagePaths;
    records.push(record);
  }

  return { records, missingImages };
}

async function uploadBatchesRest(
  records: PrimitiveRecord[],
  options: CliOptions,
  supabaseUrl: string,
  serviceRoleKey: string,
): Promise<void> {
  const batches = chunk(records, options.batchSize);

  for (let i = 0; i < batches.length; i += 1) {
    const batch = batches[i];
    const url = new URL(`/rest/v1/${options.table}`, supabaseUrl);

    if (!options.insertOnly) {
      url.searchParams.set("on_conflict", options.onConflict);
    }

    const prefer = options.insertOnly ? "return=minimal" : "resolution=merge-duplicates,return=minimal";
    const response = await fetch(url, {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        authorization: `Bearer ${serviceRoleKey}`,
        "content-type": "application/json",
        prefer,
      },
      body: JSON.stringify(batch),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Supabase request failed on batch ${i + 1}/${batches.length} (status ${response.status}): ${errorText}`,
      );
    }

    console.log(`Uploaded batch ${i + 1}/${batches.length} (${batch.length} rows).`);
  }
}

async function uploadBatchesPostgres(records: PrimitiveRecord[], options: CliOptions): Promise<void> {
  const table = validateIdentifier(options.table, "table");
  const onConflict = validateIdentifier(options.onConflict, "onConflict");
  const prisma = new PrismaClient();

  try {
    const batches = chunk(records, options.batchSize);
    const columns = Object.keys(records[0] ?? {});

    for (const column of columns) {
      validateIdentifier(column, `column name (${column})`);
    }
    if (!columns.includes(onConflict)) {
      throw new Error(`onConflict column "${onConflict}" is not present in CSV payload columns.`);
    }

    const selectColumns = columns.map((column) => `r."${column}"`).join(", ");
    const columnList = columns.map((column) => `"${column}"`).join(", ");
    const columnDefs = columns
      .map((column) => `"${column}" ${column === options.imageColumn ? "text[]" : "text"}`)
      .join(", ");
    const updateAssignments = columns
      .filter((column) => column !== onConflict)
      .map((column) => `"${column}" = EXCLUDED."${column}"`)
      .join(", ");

    for (let i = 0; i < batches.length; i += 1) {
      const batch = batches[i];
      const payload = JSON.stringify(batch);

      const sql = options.insertOnly
        ? `insert into public."${table}" (${columnList})
           select ${selectColumns}
           from jsonb_to_recordset($1::jsonb) as r(${columnDefs})`
        : `insert into public."${table}" (${columnList})
           select ${selectColumns}
           from jsonb_to_recordset($1::jsonb) as r(${columnDefs})
           on conflict ("${onConflict}") do update set ${updateAssignments}`;

      await prisma.$executeRawUnsafe(sql, payload);
      console.log(`Uploaded batch ${i + 1}/${batches.length} (${batch.length} rows).`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const csvContent = readFileSync(options.csvPath, "utf8");
  const rows = parseCsv(csvContent);
  const { records, missingImages } = buildRecords(rows, options);

  console.log(`Parsed ${records.length} rows from ${options.csvPath}.`);
  console.log(`Rows with no matching image files: ${missingImages}.`);
  console.log(`Image path column: ${options.imageColumn}`);
  console.log(`Target table: ${options.table}`);
  console.log(`Upload mode: ${options.mode}`);

  if (options.dryRun) {
    console.log("Dry run enabled. No data uploaded.");
    return;
  }

  if (options.mode === "rest") {
    const supabaseUrl = process.env.SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl) {
      throw new Error("Missing SUPABASE_URL environment variable.");
    }
    if (!serviceRoleKey) {
      throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY environment variable.");
    }
    await uploadBatchesRest(records, options, supabaseUrl, serviceRoleKey);
  } else {
    await uploadBatchesPostgres(records, options);
  }

  console.log("Upload complete.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
