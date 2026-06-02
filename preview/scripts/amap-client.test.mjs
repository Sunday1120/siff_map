import { describe, expect, it } from "vitest";
import {
  createAmapFetch,
  createAmapClient,
  getNextWorkdayQueryTime,
  parseBicyclingResponse,
  parseDrivingDistanceResponse,
  parseTransitResponse,
} from "./amap-client.mjs";

describe("高德服务端客户端", () => {
  it("选择下一个工作日上午 10 点作为可配置的公交查询时间", () => {
    const fridayNight = new Date("2026-05-29T20:00:00+08:00");
    expect(getNextWorkdayQueryTime(fridayNight)).toEqual({ date: "2026-06-01", time: "10:00" });
  });

  it("解析驾车距离测量、公交和骑行响应", () => {
    expect(parseDrivingDistanceResponse({
      status: "1",
      results: [{ origin_id: "1", dest_id: "1", distance: "1234", duration: "900" }],
    })[0]).toMatchObject({ distanceM: 1234, durationS: 900 });

    expect(parseTransitResponse({
      status: "1",
      route: {
        transits: [{
          duration: "2400",
          walking_distance: "350",
          segments: [{ bus: { buslines: [{ type: "地铁线路", name: "地铁2号线" }] } }],
        }],
      },
    })).toMatchObject({ durationS: 2400, routeSummary: { containsSubway: true } });

    expect(parseBicyclingResponse({
      errmsg: "OK",
      data: { paths: [{ distance: 4200, duration: 1260 }] },
    })).toMatchObject({ distanceM: 4200, durationS: 1260 });
  });

  it("真实客户端默认尊重 mock 开关，不消耗高德额度", async () => {
    const client = createAmapClient({ mock: true, throttleMs: 0 });
    const result = await client.transit({ origin: "121.1,31.2", destination: "121.2,31.3" });
    expect(result.provider).toBe("MOCK_AMAP_TRANSIT");
    expect(result.durationS).toBeGreaterThan(0);
  });

  it("服务端请求显式使用代理并对网络错误做有限重试", async () => {
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push({ url, init });
      if (calls.length === 1) throw new TypeError("fetch failed");
      return {
        ok: true,
        json: async () => ({ status: "1", info: "OK" }),
      };
    };

    const amapFetch = createAmapFetch({ fetchImpl, proxyUrl: "http://127.0.0.1:7897", retryCount: 1, retryDelayMs: 0 });
    const response = await amapFetch(new URL("https://restapi.amap.com/v3/geocode/geo"));

    expect(await response.json()).toEqual({ status: "1", info: "OK" });
    expect(calls).toHaveLength(2);
    expect(calls[0].init.dispatcher).toBeTruthy();
    expect(calls[0].init.headers.connection).toBe("close");
  });
});
