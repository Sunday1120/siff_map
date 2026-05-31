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

function pad2(value) {
  return String(value).padStart(2, "0");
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
