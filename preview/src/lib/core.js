export const COMMUTE_MODES = {
  DRIVING: "DRIVING",
  TRANSIT_SUBWAY: "TRANSIT_SUBWAY",
  BICYCLING: "BICYCLING",
  WALKING: "WALKING",
};

export const DEFAULT_COMMUTE_MODE = COMMUTE_MODES.TRANSIT_SUBWAY;
export const WATCHLIST_STORAGE_KEY = "siff-map-watchlist-v1";

export const EXIT_BUFFER_MIN = 10;
export const ENTRY_BUFFER_MIN = 10;
export const SAME_CINEMA_BUFFER_MIN = 10;

export function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s·.。,:：;；'"“”‘’`~!！?？/\\|()[\]{}（）【】《》<>〈〉\-—_]+/g, "");
}

function stableHash(input) {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function createScheduleUid({ title, cinemaName, startAt, hall = "", version = "" }) {
  const raw = [
    normalizeText(title),
    normalizeText(cinemaName),
    String(startAt ?? "").trim(),
    normalizeText(hall),
    normalizeText(version),
  ].join("|");
  return `sch_${stableHash(raw)}`;
}

export function createFilmUid({ titleCn, titleOriginal = "", director = "" }) {
  return `film_${stableHash([normalizeText(titleCn), normalizeText(titleOriginal), normalizeText(director)].join("|"))}`;
}

export function parseDurationMin(value) {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
  const match = String(value ?? "").match(/\d+/);
  if (!match) return null;
  const minutes = Number.parseInt(match[0], 10);
  return Number.isFinite(minutes) && minutes > 0 ? minutes : null;
}

function pad2(value) {
  return String(value).padStart(2, "0");
}

export function parseFestivalDateTime(dateValue, timeValue, festivalYear = 2026) {
  const dateText = String(dateValue ?? "").trim();
  const timeText = String(timeValue ?? "").trim();
  const dateMatch = dateText.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*日?/);
  const timeMatch = timeText.match(/(\d{1,2})\s*[:：]\s*(\d{1,2})/);
  if (!dateMatch || !timeMatch) return null;
  const month = Number.parseInt(dateMatch[1], 10);
  const day = Number.parseInt(dateMatch[2], 10);
  const hour = Number.parseInt(timeMatch[1], 10);
  const minute = Number.parseInt(timeMatch[2], 10);
  if (![month, day, hour, minute].every(Number.isFinite)) return null;
  return `${festivalYear}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:00+08:00`;
}

export function addMinutesToIso(iso, minutes) {
  const date = new Date(iso);
  date.setUTCMinutes(date.getUTCMinutes() + minutes);
  return toShanghaiIso(date);
}

export function toShanghaiIso(date) {
  const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  return [
    `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`,
    `T${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}:${pad2(shifted.getUTCSeconds())}+08:00`,
  ].join("");
}

export function formatFestivalDate(iso) {
  const shifted = new Date(new Date(iso).getTime() + 8 * 60 * 60 * 1000);
  return `${shifted.getUTCMonth() + 1}月${shifted.getUTCDate()}日`;
}

export function formatShanghaiDate(iso) {
  const shifted = new Date(new Date(iso).getTime() + 8 * 60 * 60 * 1000);
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

export function formatClock(iso) {
  const shifted = new Date(new Date(iso).getTime() + 8 * 60 * 60 * 1000);
  return `${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}`;
}

export function minutesBetween(aIso, bIso) {
  return Math.round((new Date(bIso).getTime() - new Date(aIso).getTime()) / 60000);
}

export function extractFormatTags(hall = "", version = "") {
  const text = `${hall} ${version}`.toUpperCase();
  const rules = ["IMAX", "CINITY", "LUXE", "ONYX", "REALD CINEMA", "4K", "杜比", "巨幕", "AMAX"];
  return rules.filter((rule) => text.includes(rule.toUpperCase()));
}

export function buildCommuteKey(originCinemaCode, destCinemaCode, mode) {
  return `${originCinemaCode}->${destCinemaCode}:${mode}`;
}

export function findCommute(commuteMatrix, originCinemaCode, destCinemaCode, mode) {
  if (originCinemaCode === destCinemaCode) {
    return {
      originCinemaCode,
      destCinemaCode,
      mode,
      distanceM: 0,
      durationS: 0,
      provider: "SAME_CINEMA",
      routeSummary: { containsSubway: true },
    };
  }
  return commuteMatrix.find(
    (item) =>
      item.originCinemaCode === originCinemaCode &&
      item.destCinemaCode === destCinemaCode &&
      item.mode === mode &&
      item.rawStatus !== "MISSING",
  );
}

export function detectWatchlistIssues({ scheduleUids, schedulesByUid, commuteMatrix, mode = DEFAULT_COMMUTE_MODE }) {
  const issues = [];
  for (const uid of scheduleUids) {
    if (!schedulesByUid[uid]) {
      issues.push({ type: "SCHEDULE_REMOVED", scheduleUid: uid, message: "该场次可能已取消或变更" });
    }
  }

  const schedules = scheduleUids
    .map((uid) => schedulesByUid[uid])
    .filter(Boolean)
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  for (let index = 0; index < schedules.length - 1; index += 1) {
    const current = schedules[index];
    const next = schedules[index + 1];
    const hasTimeOverlap = new Date(current.startAt) < new Date(next.endAt) && new Date(next.startAt) < new Date(current.endAt);
    const availableGapMin = minutesBetween(current.endAt, next.startAt);

    if (hasTimeOverlap) {
      issues.push({
        type: "TIME_OVERLAP",
        fromScheduleUid: current.scheduleUid,
        toScheduleUid: next.scheduleUid,
        message: "两个场次时间重叠",
      });
      continue;
    }

    if (current.cinemaCode === next.cinemaCode) {
      if (availableGapMin < SAME_CINEMA_BUFFER_MIN) {
        issues.push({
          type: "SAME_CINEMA_RISK",
          fromScheduleUid: current.scheduleUid,
          toScheduleUid: next.scheduleUid,
          availableGapMin,
          requiredGapMin: SAME_CINEMA_BUFFER_MIN,
          message: "同影院换场间隔不足",
        });
      }
      continue;
    }

    const commute = findCommute(commuteMatrix, current.cinemaCode, next.cinemaCode, mode);
    if (!commute || !Number.isFinite(commute.durationS)) {
      issues.push({
        type: "MISSING_COMMUTE",
        fromScheduleUid: current.scheduleUid,
        toScheduleUid: next.scheduleUid,
        mode,
        message: "暂无该方式通勤数据",
      });
      continue;
    }

    const commuteDurationMin = Math.ceil(commute.durationS / 60);
    const requiredGapMin = EXIT_BUFFER_MIN + commuteDurationMin + ENTRY_BUFFER_MIN;
    if (availableGapMin < requiredGapMin) {
      issues.push({
        type: "TRANSFER_RISK",
        fromScheduleUid: current.scheduleUid,
        toScheduleUid: next.scheduleUid,
        mode,
        availableGapMin,
        requiredGapMin,
        commuteDurationMin,
        message: "通勤和缓冲时间不足",
      });
    }

    if (mode === COMMUTE_MODES.TRANSIT_SUBWAY && commute.routeSummary?.containsSubway === false) {
      issues.push({
        type: "TRANSIT_NO_SUBWAY",
        fromScheduleUid: current.scheduleUid,
        toScheduleUid: next.scheduleUid,
        mode,
        message: "公共交通方案未包含地铁段",
      });
    }
  }

  return issues;
}

export function issuesByScheduleUid(issues) {
  return issues.reduce((result, issue) => {
    const uids = [issue.scheduleUid, issue.fromScheduleUid, issue.toScheduleUid].filter(Boolean);
    for (const uid of new Set(uids)) {
      if (!result[uid]) result[uid] = [];
      result[uid].push(issue);
    }
    return result;
  }, {});
}

export function groupBy(items, getKey) {
  return items.reduce((result, item) => {
    const key = getKey(item);
    if (!result[key]) result[key] = [];
    result[key].push(item);
    return result;
  }, {});
}

export function buildVisibleCinemas(cinemas = [], schedules = []) {
  const counts = groupBy(schedules, (schedule) => schedule.cinemaCode);
  const hasSchedules = schedules.length > 0;

  return cinemas
    .map((cinema) => ({
      ...cinema,
      scheduleCount: counts[cinema.cinemaCode]?.length || 0,
    }))
    .filter((cinema) => !hasSchedules || cinema.scheduleCount > 0);
}
