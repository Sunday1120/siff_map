import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { COMMUTE_MODES } from "../src/lib/core.js";
import { isRecoverableRouteMissingError, shouldRequestCommuteEntry, toMissingCommuteEntry } from "../src/lib/commuteRequestPolicy.js";
import { createAmapClient } from "./amap-client.mjs";

const dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dirname, "..");
const dataDir = path.resolve(root, "public/data");

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(dataDir, name), "utf8"));
}

function writeJson(name, data) {
  fs.writeFileSync(path.join(dataDir, name), `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1];
  return fallback;
}

function readKey() {
  if (process.env.AMAP_WEB_SERVICE_KEY) return process.env.AMAP_WEB_SERVICE_KEY.trim();
  const keyFile = path.resolve(root, "../高德api.txt");
  if (!fs.existsSync(keyFile)) return "";
  return fs.readFileSync(keyFile, "utf8").split(/\r?\n/).map((line) => line.trim()).find((line) => /^[a-z0-9]{20,}$/i.test(line)) || "";
}

function coord(cinema) {
  return `${Number(cinema.lng).toFixed(6)},${Number(cinema.lat).toFixed(6)}`;
}

function upsert(matrix, item) {
  const index = matrix.findIndex(
    (entry) => entry.originCinemaCode === item.originCinemaCode && entry.destCinemaCode === item.destCinemaCode && entry.mode === item.mode,
  );
  if (index >= 0) matrix[index] = item;
  else matrix.push(item);
}

function flushMatrix(matrix) {
  writeJson("commute-matrix.json", matrix.sort((a, b) => `${a.mode}${a.originCinemaCode}${a.destCinemaCode}`.localeCompare(`${b.mode}${b.originCinemaCode}${b.destCinemaCode}`)));
}

function modeList() {
  return argValue("--modes", "DRIVING,TRANSIT_SUBWAY,BICYCLING")
    .split(",")
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);
}

function providerForMode(mode) {
  if (mode === COMMUTE_MODES.TRANSIT_SUBWAY) return "AMAP_TRANSIT_V3";
  if (mode === COMMUTE_MODES.BICYCLING) return "AMAP_BICYCLING_V4";
  if (mode === COMMUTE_MODES.WALKING) return "AMAP_WALKING_V3";
  return "AMAP_DISTANCE_V3";
}

async function geocodeMissing(cinemas, client, refresh = false) {
  let count = 0;
  for (const cinema of cinemas) {
    if (!refresh && Number.isFinite(cinema.lat) && Number.isFinite(cinema.lng)) continue;
    const result = await client.geocode({ address: cinema.fullAddress || `${cinema.district}${cinema.address}` });
    cinema.lng = result.lng;
    cinema.lat = result.lat;
    cinema.amapPoiId = result.amapPoiId || cinema.amapPoiId || null;
    count += 1;
  }
  return count;
}

function orderedPairs(cinemas) {
  const pairs = [];
  for (const origin of cinemas) {
    for (const dest of cinemas) {
      if (origin.cinemaCode !== dest.cinemaCode) pairs.push([origin, dest]);
    }
  }
  return pairs;
}

async function computeDriving({ client, cinemas, matrix, force, replaceMock }) {
  let requestGroups = 0;
  for (const dest of cinemas) {
    const origins = cinemas.filter((origin) => origin.cinemaCode !== dest.cinemaCode);
    for (let index = 0; index < origins.length; index += 25) {
      const chunk = origins.slice(index, index + 25).filter((origin) => {
        if (force) return true;
        return shouldRequestCommuteEntry(matrix, {
          originCinemaCode: origin.cinemaCode,
          destCinemaCode: dest.cinemaCode,
          mode: COMMUTE_MODES.DRIVING,
          replaceMock,
        });
      });
      if (!chunk.length) continue;
      const results = await client.drivingDistanceBatch({ origins: chunk.map(coord), destination: coord(dest) });
      results.forEach((result, resultIndex) => {
        const origin = chunk[resultIndex];
        upsert(matrix, {
          originCinemaCode: origin.cinemaCode,
          destCinemaCode: dest.cinemaCode,
          mode: COMMUTE_MODES.DRIVING,
          ...result,
          calculatedAt: new Date().toISOString(),
        });
      });
      requestGroups += 1;
      flushMatrix(matrix);
    }
  }
  return requestGroups;
}

async function computePairwise({ client, pairs, matrix, mode, force, maxPairs, replaceMock }) {
  let computed = 0;
  for (const [origin, dest] of pairs) {
    if (maxPairs && computed >= maxPairs) break;
    if (!force && !shouldRequestCommuteEntry(matrix, {
      originCinemaCode: origin.cinemaCode,
      destCinemaCode: dest.cinemaCode,
      mode,
      replaceMock,
    })) continue;
    const payload = { origin: coord(origin), destination: coord(dest) };
    let result;
    try {
      result =
        mode === COMMUTE_MODES.TRANSIT_SUBWAY
          ? await client.transit(payload)
          : mode === COMMUTE_MODES.BICYCLING
            ? await client.bicycling(payload)
            : await client.walking(payload);
    } catch (error) {
      if (!isRecoverableRouteMissingError(error)) throw error;
      result = toMissingCommuteEntry({
        originCinemaCode: origin.cinemaCode,
        destCinemaCode: dest.cinemaCode,
        mode,
        provider: providerForMode(mode),
        error,
      });
    }
    upsert(matrix, {
      originCinemaCode: origin.cinemaCode,
      destCinemaCode: dest.cinemaCode,
      mode,
      ...result,
      calculatedAt: new Date().toISOString(),
    });
    computed += 1;
    flushMatrix(matrix);
  }
  return computed;
}

const mock = process.env.AMAP_API_MOCK !== "false" && !process.argv.includes("--real");
const force = process.argv.includes("--force");
const replaceMock = process.argv.includes("--replace-mock");
const refreshGeocode = process.argv.includes("--refresh-geocode");
const geocodeOnly = process.argv.includes("--geocode-only");
const allowLargeRun = process.argv.includes("--allow-large-run");
const maxPairs = Number(argValue("--max-pairs", "0")) || 0;
const throttleMs = Number(argValue("--throttle-ms", mock ? "0" : "700"));
const key = readKey();

const cinemas = readJson("cinemas.json").filter((cinema) => cinema.isInSchedule);
const matrix = readJson("commute-matrix.json");
const client = createAmapClient({ key, mock, throttleMs });

const geocoded = await geocodeMissing(cinemas, client, refreshGeocode);
writeJson("cinemas.json", readJson("cinemas.json").map((cinema) => cinemas.find((item) => item.cinemaCode === cinema.cinemaCode) || cinema));

if (geocodeOnly) {
  console.log(JSON.stringify({ ok: true, mock, geocoded, geocodeOnly: true, throttleMs }, null, 2));
  process.exit(0);
}

const pairs = orderedPairs(cinemas);
if (!mock && !allowLargeRun && modeList().some((mode) => mode !== COMMUTE_MODES.DRIVING) && pairs.length > 500 && !maxPairs) {
  console.error(`真实公共交通/骑行请求将产生约 ${pairs.length} 个有向影院对，请使用 --max-pairs 或 --allow-large-run 显式确认。`);
  process.exit(2);
}

const summary = { mock, geocoded, modes: {}, throttleMs, replaceMock };
for (const mode of modeList()) {
  if (mode === COMMUTE_MODES.DRIVING) summary.modes[mode] = await computeDriving({ client, cinemas, matrix, force, replaceMock });
  else summary.modes[mode] = await computePairwise({ client, pairs, matrix, mode, force, maxPairs, replaceMock });
  flushMatrix(matrix);
}

console.log(JSON.stringify({ ok: true, ...summary, matrixSize: matrix.length }, null, 2));
