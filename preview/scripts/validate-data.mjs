import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { COMMUTE_MODES } from "../src/lib/core.js";

const dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dirname, "..");
const dataDir = path.resolve(root, process.argv[2] || "public/data");

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(dataDir, name), "utf8"));
}

function assert(condition, message, errors) {
  if (!condition) errors.push(message);
}

const errors = [];
const warnings = [];

const cinemas = readJson("cinemas.json");
const films = readJson("films.json");
const schedules = readJson("schedules.json");
const commuteMatrix = readJson("commute-matrix.json");
const meta = readJson("dataset-meta.json");

assert(Array.isArray(cinemas) && cinemas.length > 0, "cinemas.json 不能为空", errors);
assert(Array.isArray(films), "films.json 必须是数组", errors);
assert(Array.isArray(schedules), "schedules.json 必须是数组", errors);
assert(Array.isArray(commuteMatrix), "commute-matrix.json 必须是数组", errors);
assert(meta?.scheduleCount === schedules.length, "dataset-meta.json 的 scheduleCount 与 schedules.json 不一致", errors);

const hasEmptyPublishedSchedule = Array.isArray(films) &&
  Array.isArray(schedules) &&
  films.length === 0 &&
  schedules.length === 0 &&
  meta?.filmCount === 0 &&
  meta?.scheduleCount === 0;

if (hasEmptyPublishedSchedule) {
  warnings.push("当前数据集没有排片，按发布前占位状态处理。");
} else {
  assert(Array.isArray(films) && films.length > 0, "films.json 不能为空", errors);
  assert(Array.isArray(schedules) && schedules.length > 0, "schedules.json 不能为空", errors);
}

const cinemaCodes = new Set(cinemas.map((item) => item.cinemaCode));
const scheduleUids = new Set();
for (const schedule of schedules) {
  assert(schedule.scheduleUid, `场次缺少 scheduleUid：${schedule.titleCn}`, errors);
  assert(!scheduleUids.has(schedule.scheduleUid), `重复 scheduleUid：${schedule.scheduleUid}`, errors);
  scheduleUids.add(schedule.scheduleUid);
  assert(cinemaCodes.has(schedule.cinemaCode), `场次引用未知影院：${schedule.cinemaCode}`, errors);
  assert(Boolean(schedule.startAt && schedule.endAt), `场次缺少开始或结束时间：${schedule.scheduleUid}`, errors);
}

const activeCinemaWithoutPoint = cinemas.filter((cinema) => cinema.isInSchedule && (!Number.isFinite(cinema.lat) || !Number.isFinite(cinema.lng)));
if (activeCinemaWithoutPoint.length) {
  warnings.push(`有 ${activeCinemaWithoutPoint.length} 家有排片影院尚无真实坐标，地图将使用本地近似点位。`);
}

const modes = new Set(commuteMatrix.map((item) => item.mode));
for (const mode of [COMMUTE_MODES.DRIVING, COMMUTE_MODES.TRANSIT_SUBWAY, COMMUTE_MODES.BICYCLING]) {
  if (!modes.has(mode)) warnings.push(`通勤矩阵暂缺 ${mode} 数据，前端会显示“暂无该方式通勤数据”。`);
}

console.log(JSON.stringify({ ok: errors.length === 0, errors, warnings }, null, 2));
if (errors.length) process.exitCode = 1;
