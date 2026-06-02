import { COMMUTE_MODES } from "../src/lib/core.js";
import { fetch as undiciFetch, ProxyAgent } from "undici";

const SHANGHAI_CENTER = { lng: 121.4737, lat: 31.2304 };

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function proxyFromEnv() {
  return process.env.HTTPS_PROXY || process.env.HTTP_PROXY || process.env.ALL_PROXY || "";
}

export function createAmapFetch({
  fetchImpl = undiciFetch,
  proxyUrl = proxyFromEnv(),
  retryCount = 2,
  retryDelayMs = 1000,
  timeoutMs = 60000,
} = {}) {
  const dispatcher = proxyUrl ? new ProxyAgent(proxyUrl) : null;
  return async function amapFetch(url, init = {}) {
    let lastError;
    for (let attempt = 0; attempt <= retryCount; attempt += 1) {
      try {
        return await fetchImpl(url, {
          ...init,
          dispatcher: init.dispatcher || dispatcher || undefined,
          headers: {
            connection: "close",
            ...(init.headers || {}),
          },
          signal: init.signal || AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        lastError = error;
        if (attempt >= retryCount) break;
        await sleep(retryDelayMs * (attempt + 1));
      }
    }
    throw lastError;
  };
}

function toShanghaiParts(date) {
  const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    weekday: shifted.getUTCDay(),
  };
}

function pad2(value) {
  return String(value).padStart(2, "0");
}

export function getNextWorkdayQueryTime(now = new Date()) {
  let cursor = new Date(now);
  for (let attempts = 0; attempts < 10; attempts += 1) {
    const parts = toShanghaiParts(cursor);
    const isWeekday = parts.weekday >= 1 && parts.weekday <= 5;
    if (isWeekday && parts.hour < 17) {
      return { date: `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`, time: "10:00" };
    }
    cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
    const next = toShanghaiParts(cursor);
    cursor = new Date(Date.UTC(next.year, next.month - 1, next.day, 2, 0, 0));
  }
  const parts = toShanghaiParts(now);
  return { date: `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`, time: "10:00" };
}

function numeric(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function parseDrivingDistanceResponse(json) {
  if (json?.status !== "1") {
    throw new Error(`高德驾车距离测量失败：${json?.info || json?.infocode || "未知错误"}`);
  }
  return (json.results || []).map((item) => ({
    distanceM: numeric(item.distance),
    durationS: numeric(item.duration),
    rawStatus: json.status,
    rawInfo: json.info || "OK",
  }));
}

export function parseTransitResponse(json) {
  if (json?.status !== "1") {
    throw new Error(`高德公共交通规划失败：${json?.info || json?.infocode || "未知错误"}`);
  }
  const options = json.route?.transits || [];
  if (!options.length) throw new Error("高德公共交通规划无可用方案");
  const best = [...options].sort((a, b) => Number(a.duration || Infinity) - Number(b.duration || Infinity))[0];
  const serialized = JSON.stringify(best);
  const containsSubway = /地铁|轨道交通|subway|metro/i.test(serialized);
  return {
    distanceM: numeric(best.distance),
    durationS: numeric(best.duration),
    rawStatus: json.status,
    rawInfo: json.info || "OK",
    routeSummary: {
      containsSubway,
      walkingDistanceM: numeric(best.walking_distance),
      transferCount: Array.isArray(best.segments) ? Math.max(0, best.segments.length - 1) : null,
    },
  };
}

export function parseBicyclingResponse(json) {
  if (json?.errcode && Number(json.errcode) !== 0) {
    throw new Error(`高德骑行规划失败：${json?.errmsg || json.errcode}`);
  }
  const path = json?.data?.paths?.[0] || json?.route?.paths?.[0];
  if (!path) throw new Error("高德骑行规划无可用方案");
  return {
    distanceM: numeric(path.distance),
    durationS: numeric(path.duration),
    rawStatus: json.status || "1",
    rawInfo: json.errmsg || json.info || "OK",
    routeSummary: {},
  };
}

export function parseWalkingResponse(json) {
  if (json?.status !== "1") {
    throw new Error(`高德步行规划失败：${json?.info || json?.infocode || "未知错误"}`);
  }
  const path = json.route?.paths?.[0];
  if (!path) throw new Error("高德步行规划无可用方案");
  return {
    distanceM: numeric(path.distance),
    durationS: numeric(path.duration),
    rawStatus: json.status,
    rawInfo: json.info || "OK",
    routeSummary: {},
  };
}

function hashPoint(text) {
  let hash = 0;
  for (const char of text) hash = Math.imul(31, hash) + char.charCodeAt(0);
  const lng = SHANGHAI_CENTER.lng + ((hash % 1000) / 1000 - 0.5) * 0.5;
  const lat = SHANGHAI_CENTER.lat + (((hash >> 8) % 1000) / 1000 - 0.5) * 0.35;
  return { lng: Number(lng.toFixed(6)), lat: Number(lat.toFixed(6)) };
}

function haversineMeters(a, b) {
  const rad = Math.PI / 180;
  const earth = 6371000;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const lat1 = a.lat * rad;
  const lat2 = b.lat * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * earth * Math.asin(Math.sqrt(h));
}

function mockRoute(origin, destination, mode) {
  const [originLng, originLat] = origin.split(",").map(Number);
  const [destLng, destLat] = destination.split(",").map(Number);
  const distanceM = Math.max(500, Math.round(haversineMeters({ lng: originLng, lat: originLat }, { lng: destLng, lat: destLat }) * 1.25));
  const speedKmh = mode === COMMUTE_MODES.DRIVING ? 28 : mode === COMMUTE_MODES.BICYCLING ? 14 : mode === COMMUTE_MODES.WALKING ? 4.5 : 22;
  const durationS = Math.round((distanceM / 1000 / speedKmh) * 3600 + 300);
  return {
    distanceM,
    durationS,
    provider: mode === COMMUTE_MODES.TRANSIT_SUBWAY ? "MOCK_AMAP_TRANSIT" : `MOCK_AMAP_${mode}`,
    rawStatus: "MOCK",
    rawInfo: "本地 mock 数据，未消耗高德额度",
    routeSummary: { containsSubway: mode === COMMUTE_MODES.TRANSIT_SUBWAY },
  };
}

async function fetchJson({ fetchImpl, url, throttleMs }) {
  await sleep(throttleMs);
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`高德请求 HTTP ${response.status}`);
  return response.json();
}

function withKey(url, key) {
  url.searchParams.set("key", key);
  url.searchParams.set("output", "JSON");
  return url;
}

export function createAmapClient({ key = "", mock = true, throttleMs = 600, fetchImpl = createAmapFetch() } = {}) {
  if (!mock && !key) throw new Error("真实调用高德 API 需要 AMAP_WEB_SERVICE_KEY");

  return {
    async geocode({ address, city = "上海" }) {
      if (mock) {
        return { ...hashPoint(address), provider: "MOCK_AMAP_GEOCODE", rawInfo: "本地 mock 坐标" };
      }
      const url = withKey(new URL("https://restapi.amap.com/v3/geocode/geo"), key);
      url.searchParams.set("address", address);
      url.searchParams.set("city", city);
      const json = await fetchJson({ fetchImpl, url, throttleMs });
      if (json.status !== "1" || !json.geocodes?.[0]?.location) {
        throw new Error(`高德地理编码失败：${json.info || "无结果"}`);
      }
      const [lng, lat] = json.geocodes[0].location.split(",").map(Number);
      return {
        lng,
        lat,
        amapPoiId: json.geocodes[0].adcode,
        provider: "AMAP_GEOCODE_V3",
        rawInfo: json.info || "OK",
      };
    },

    async drivingDistanceBatch({ origins, destination }) {
      if (mock) {
        return origins.map((origin) => mockRoute(origin, destination, COMMUTE_MODES.DRIVING));
      }
      const url = withKey(new URL("https://restapi.amap.com/v3/distance"), key);
      url.searchParams.set("origins", origins.join("|"));
      url.searchParams.set("destination", destination);
      url.searchParams.set("type", "1");
      const json = await fetchJson({ fetchImpl, url, throttleMs });
      return parseDrivingDistanceResponse(json).map((item) => ({ ...item, provider: "AMAP_DISTANCE_V3" }));
    },

    async transit({ origin, destination, date, time }) {
      if (mock) return mockRoute(origin, destination, COMMUTE_MODES.TRANSIT_SUBWAY);
      const queryTime = date && time ? { date, time } : getNextWorkdayQueryTime();
      const url = withKey(new URL("https://restapi.amap.com/v3/direction/transit/integrated"), key);
      url.searchParams.set("origin", origin);
      url.searchParams.set("destination", destination);
      url.searchParams.set("city", "上海");
      url.searchParams.set("cityd", "上海");
      url.searchParams.set("strategy", "0");
      url.searchParams.set("extensions", "all");
      url.searchParams.set("nightflag", "0");
      url.searchParams.set("date", queryTime.date);
      url.searchParams.set("time", queryTime.time);
      const json = await fetchJson({ fetchImpl, url, throttleMs });
      return { ...parseTransitResponse(json), provider: "AMAP_TRANSIT_V3" };
    },

    async bicycling({ origin, destination }) {
      if (mock) return mockRoute(origin, destination, COMMUTE_MODES.BICYCLING);
      const url = withKey(new URL("https://restapi.amap.com/v4/direction/bicycling"), key);
      url.searchParams.set("origin", origin);
      url.searchParams.set("destination", destination);
      const json = await fetchJson({ fetchImpl, url, throttleMs });
      return { ...parseBicyclingResponse(json), provider: "AMAP_BICYCLING_V4" };
    },

    async walking({ origin, destination }) {
      if (mock) return mockRoute(origin, destination, COMMUTE_MODES.WALKING);
      const url = withKey(new URL("https://restapi.amap.com/v3/direction/walking"), key);
      url.searchParams.set("origin", origin);
      url.searchParams.set("destination", destination);
      const json = await fetchJson({ fetchImpl, url, throttleMs });
      return { ...parseWalkingResponse(json), provider: "AMAP_WALKING_V3" };
    },
  };
}
