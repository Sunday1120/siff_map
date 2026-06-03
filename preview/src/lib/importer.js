import {
  addMinutesToIso,
  createFilmUid,
  createScheduleUid,
  extractFormatTags,
  normalizeText,
  parseDurationMin,
  parseFestivalDateTime,
} from "./core.js";

const REQUIRED_FIELDS = ["中文片名", "时长", "日期", "放映时间", "影院"];

function localHash(input) {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function readCinemaJsonl(content) {
  return String(content ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .map((row) => {
      const district = String(row.district ?? "").trim();
      const address = String(row.address ?? "").trim();
      const name = String(row.cinema ?? row.name ?? "").trim();
      return {
        cinemaCode: `cinema_${row.id}`,
        sourceId: row.id,
        name,
        district,
        address,
        fullAddress: address.startsWith("上海") ? address : `上海市${district}${address}`,
        aliases: [name, name.replace(/^上海/, ""), name.replace(/^SFC/, "SFC上影")].filter(Boolean),
        lat: row.lat ?? null,
        lng: row.lng ?? null,
        amapPoiId: row.amapPoiId ?? null,
      };
    });
}

export function matchCinema(name, address, cinemas) {
  const normalizedName = normalizeText(name);
  const normalizedAddress = normalizeText(address);

  return (
    cinemas.find((cinema) => normalizeText(cinema.name) === normalizedName) ||
    cinemas.find((cinema) => cinema.aliases.some((alias) => normalizeText(alias) === normalizedName)) ||
    cinemas.find((cinema) => normalizeText(cinema.name).includes(normalizedName) || normalizedName.includes(normalizeText(cinema.name))) ||
    cinemas.find((cinema) => normalizedAddress && normalizeText(cinema.fullAddress).includes(normalizedAddress)) ||
    cinemas.find((cinema) => normalizedAddress && normalizedAddress.includes(normalizeText(cinema.address)))
  );
}

function findHeaderIndex(rows) {
  return rows.findIndex((row) => row.some((cell) => String(cell).trim() === "中文片名") && row.some((cell) => String(cell).trim() === "影院"));
}

function buildColumnMap(header) {
  return header.reduce((result, cell, index) => {
    const key = String(cell ?? "").trim();
    if (key) result[key] = index;
    return result;
  }, {});
}

function getCell(row, columnMap, key) {
  return String(row[columnMap[key]] ?? "").trim();
}

function findDatasetName(rows, sourceFile, headerIndex) {
  const titlePattern = /第\s*\d+\s*届上海国际电影节排片表/;
  const candidates = [
    ...rows.slice(0, Math.max(0, headerIndex)).flat(),
    sourceFile,
  ];
  for (const value of candidates) {
    const match = String(value ?? "").match(titlePattern);
    if (match) return match[0].replace(/\s+/g, "");
  }
  return "上海国际电影节排片表";
}

function isMeeting(value) {
  const text = String(value ?? "").trim();
  return text === "★" || text === "是" || text.toLowerCase() === "yes" || text.includes("见面");
}

export function buildStaticDataset({ rows, cinemas, festivalYear = 2026, sourceFile = "" }) {
  const errors = [];
  const warnings = [];
  const inferredCinemasByName = new Map();
  const headerIndex = findHeaderIndex(rows);
  if (headerIndex < 0) {
    return { cinemas, films: [], schedules: [], errors: [{ code: "HEADER_NOT_FOUND", rowNumber: 0, message: "未找到 Excel 表头" }], warnings, meta: {} };
  }

  const columnMap = buildColumnMap(rows[headerIndex]);
  const filmsByUid = new Map();
  const schedules = [];

  rows.slice(headerIndex + 1).forEach((row, rowOffset) => {
    const rowNumber = headerIndex + rowOffset + 2;
    const missingFields = REQUIRED_FIELDS.filter((field) => !getCell(row, columnMap, field));
    for (const field of missingFields) {
      errors.push({ code: "MISSING_REQUIRED_FIELD", rowNumber, field, message: `第 ${rowNumber} 行缺少必填字段：${field}` });
    }

    const titleCn = getCell(row, columnMap, "中文片名");
    const titleOriginal = getCell(row, columnMap, "英文片名");
    const director = getCell(row, columnMap, "导演");
    const countryOrRegion = getCell(row, columnMap, "制片国/地区");
    const durationText = getCell(row, columnMap, "时长");
    let durationMin = parseDurationMin(durationText);
    const dateText = getCell(row, columnMap, "日期");
    const timeText = getCell(row, columnMap, "放映时间");
    const cinemaName = getCell(row, columnMap, "影院");
    const hall = getCell(row, columnMap, "影厅");
    const cinemaAddress = getCell(row, columnMap, "影院地址");
    const section = getCell(row, columnMap, "单元");
    const meeting = isMeeting(getCell(row, columnMap, "见面会"));
    let cinema = matchCinema(cinemaName, cinemaAddress, [...cinemas, ...inferredCinemasByName.values()]);

    if (cinemaName && !cinema && cinemaAddress) {
      const district = (cinemaAddress.match(/^(.*?区)/)?.[1] || "").trim();
      cinema = {
        cinemaCode: `cinema_excel_${localHash(normalizeText(`${cinemaName}|${cinemaAddress}`))}`,
        sourceId: null,
        name: cinemaName,
        district,
        address: cinemaAddress.replace(/^上海市?/, "").replace(district, ""),
        fullAddress: cinemaAddress.startsWith("上海") ? cinemaAddress : `上海市${cinemaAddress}`,
        aliases: [cinemaName],
        lat: null,
        lng: null,
        amapPoiId: null,
        inferredFromExcel: true,
      };
      inferredCinemasByName.set(normalizeText(cinemaName), cinema);
      warnings.push({ code: "CINEMA_INFERRED_FROM_EXCEL", rowNumber, cinemaName, cinemaAddress, message: `第 ${rowNumber} 行影院不在影院地址.jsonl 中，已按 Excel 地址临时加入。` });
    }

    if (cinemaName && !cinema) {
      errors.push({ code: "CINEMA_NOT_MATCHED", rowNumber, cinemaName, cinemaAddress, message: `第 ${rowNumber} 行影院无法匹配：${cinemaName}` });
    }

    const startAt = parseFestivalDateTime(dateText, timeText, festivalYear);
    if (!durationMin && (durationText.includes("null") || section.includes("获奖影片"))) {
      durationMin = 120;
      warnings.push({ code: "DURATION_ASSUMED", rowNumber, value: durationText, assumedDurationMin: durationMin, message: `第 ${rowNumber} 行片长缺失，临时按 120 分钟计算结束时间。` });
    }
    if (!durationMin) errors.push({ code: "INVALID_DURATION", rowNumber, value: durationText, message: `第 ${rowNumber} 行片长无法解析` });
    if (!startAt) errors.push({ code: "INVALID_START_TIME", rowNumber, dateText, timeText, message: `第 ${rowNumber} 行日期或时间无法解析` });

    if (missingFields.length || !cinema || !durationMin || !startAt) return;

    const filmUid = createFilmUid({ titleCn, titleOriginal, director });
    if (!filmsByUid.has(filmUid)) {
      filmsByUid.set(filmUid, {
        filmUid,
        titleCn,
        titleOriginal,
        director,
        countryOrRegion,
        durationMin,
      });
    }

    const endAt = addMinutesToIso(startAt, durationMin);
    const scheduleUid = createScheduleUid({
      title: titleCn || titleOriginal,
      cinemaName: cinema.name,
      startAt,
      hall,
      version: "",
    });

    schedules.push({
      scheduleUid,
      filmUid,
      titleCn,
      titleOriginal,
      director,
      countryOrRegion,
      durationMin,
      section,
      cinemaCode: cinema.cinemaCode,
      cinemaName: cinema.name,
      district: cinema.district,
      address: cinema.fullAddress,
      startAt,
      endAt,
      dateText,
      hall,
      language: "",
      version: "",
      meeting,
      formatTags: extractFormatTags(hall),
    });
  });

  const activeCinemaCodes = new Set(schedules.map((schedule) => schedule.cinemaCode));
  const allCinemas = [...cinemas, ...inferredCinemasByName.values()];
  const activeCinemas = allCinemas.map((cinema) => ({
    ...cinema,
    scheduleCount: schedules.filter((schedule) => schedule.cinemaCode === cinema.cinemaCode).length,
    isInSchedule: activeCinemaCodes.has(cinema.cinemaCode),
  }));

  const meta = {
    datasetName: findDatasetName(rows, sourceFile, headerIndex),
    festivalYear,
    sourceFile,
    generatedAt: new Date().toISOString(),
    rowCount: rows.length - headerIndex - 1,
    filmCount: filmsByUid.size,
    cinemaCount: activeCinemaCodes.size,
    scheduleCount: schedules.length,
    errorCount: errors.length,
    warningCount: warnings.length,
  };

  return {
    cinemas: activeCinemas,
    films: [...filmsByUid.values()].sort((a, b) => a.titleCn.localeCompare(b.titleCn, "zh-Hans-CN")),
    schedules: schedules.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()),
    errors,
    warnings,
    meta,
  };
}
