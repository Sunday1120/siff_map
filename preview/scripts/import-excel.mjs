import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildStaticDataset, readCinemaJsonl } from "../src/lib/importer.js";
import { readFirstSheetRows } from "./xlsx-reader.mjs";

const dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dirname, "..");

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1];
  return fallback;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeJson(file, data) {
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

const excelPath = path.resolve(root, argValue("--excel", "../第27届上海国际电影节排片表.xlsx"));
const cinemaPath = path.resolve(root, argValue("--cinemas", "../影院地址.jsonl"));
const outDir = path.resolve(root, argValue("--out", "public/data"));
const festivalYear = Number(argValue("--year", "2026"));

const rows = await readFirstSheetRows(excelPath);
const cinemas = readCinemaJsonl(fs.readFileSync(cinemaPath, "utf8"));
const dataset = buildStaticDataset({
  rows,
  cinemas,
  festivalYear,
  sourceFile: path.basename(excelPath),
});

ensureDir(outDir);
writeJson(path.join(outDir, "cinemas.json"), dataset.cinemas);
writeJson(path.join(outDir, "films.json"), dataset.films);
writeJson(path.join(outDir, "schedules.json"), dataset.schedules);
writeJson(path.join(outDir, "dataset-meta.json"), dataset.meta);
writeJson(path.join(outDir, "import-report.json"), {
  errors: dataset.errors,
  warnings: dataset.warnings,
  meta: dataset.meta,
});

const commuteFile = path.join(outDir, "commute-matrix.json");
if (!fs.existsSync(commuteFile)) writeJson(commuteFile, []);

console.log(JSON.stringify({
  ok: true,
  outDir,
  schedules: dataset.schedules.length,
  films: dataset.films.length,
  cinemas: dataset.meta.cinemaCount,
  errors: dataset.errors.length,
  warnings: dataset.warnings.length,
}, null, 2));

if (dataset.errors.length > 0 && process.argv.includes("--fail-on-error")) {
  process.exitCode = 1;
}
