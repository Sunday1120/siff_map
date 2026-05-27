import { describe, expect, it } from "vitest";
import { isRecoverableRouteMissingError, shouldRequestCommuteEntry, toMissingCommuteEntry } from "./commuteRequestPolicy.js";

describe("高德通勤请求限额策略", () => {
  const realEntry = {
    originCinemaCode: "a",
    destCinemaCode: "b",
    mode: "DRIVING",
    provider: "AMAP_DISTANCE_V3",
    rawStatus: "1",
  };

  const mockEntry = {
    originCinemaCode: "a",
    destCinemaCode: "b",
    mode: "DRIVING",
    provider: "MOCK_AMAP_DRIVING",
    rawStatus: "MOCK",
  };

  it("没有矩阵条目时需要请求", () => {
    expect(shouldRequestCommuteEntry([], { originCinemaCode: "a", destCinemaCode: "b", mode: "DRIVING" })).toBe(true);
  });

  it("已有真实条目时不重复请求", () => {
    expect(shouldRequestCommuteEntry([realEntry], { originCinemaCode: "a", destCinemaCode: "b", mode: "DRIVING", replaceMock: true })).toBe(false);
  });

  it("开启 replaceMock 时只替换 mock 条目，便于分批消耗额度", () => {
    expect(shouldRequestCommuteEntry([mockEntry], { originCinemaCode: "a", destCinemaCode: "b", mode: "DRIVING", replaceMock: true })).toBe(true);
    expect(shouldRequestCommuteEntry([mockEntry], { originCinemaCode: "a", destCinemaCode: "b", mode: "DRIVING", replaceMock: false })).toBe(false);
  });

  it("只把无可用方案视为可落盘缺失，不吞掉限额或网络错误", () => {
    expect(isRecoverableRouteMissingError(new Error("高德公共交通规划无可用方案"))).toBe(true);
    expect(isRecoverableRouteMissingError(new Error("高德请求 HTTP 429"))).toBe(false);
    expect(isRecoverableRouteMissingError(new Error("DAILY_QUERY_OVER_LIMIT"))).toBe(false);
  });

  it("把无方案结果写成 MISSING 条目，后续不重复消耗额度", () => {
    expect(toMissingCommuteEntry({
      originCinemaCode: "a",
      destCinemaCode: "b",
      mode: "TRANSIT_SUBWAY",
      provider: "AMAP_TRANSIT_V3",
      error: new Error("高德公共交通规划无可用方案"),
    })).toEqual(expect.objectContaining({
      originCinemaCode: "a",
      destCinemaCode: "b",
      mode: "TRANSIT_SUBWAY",
      provider: "AMAP_TRANSIT_V3",
      rawStatus: "MISSING",
      rawInfo: "高德公共交通规划无可用方案",
    }));
  });
});
