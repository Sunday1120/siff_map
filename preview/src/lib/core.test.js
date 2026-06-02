import { describe, expect, it } from "vitest";
import {
  COMMUTE_MODES,
  createScheduleUid,
  detectWatchlistIssues,
  formatFestivalDate,
  issuesByScheduleUid,
  minutesBetween,
  normalizeText,
  parseDurationMin,
  parseFestivalDateTime,
} from "./core.js";

describe("核心排片工具", () => {
  it("归一化中文影院名时忽略空白、大小写和常见标点差异", () => {
    expect(normalizeText(" 上海百丽宫影城（环贸 iapm 店） ")).toBe("上海百丽宫影城环贸iapm店");
  });

  it("生成稳定 scheduleUid，同一场次重复导入不会变化", () => {
    const first = createScheduleUid({
      title: "适合我的酒店",
      cinemaName: "曹杨影城",
      startAt: "2026-06-13T15:30:00+08:00",
      hall: "1号4K激光厅",
      version: "",
    });
    const second = createScheduleUid({
      title: " 适合 我的酒店 ",
      cinemaName: "曹杨影城",
      startAt: "2026-06-13T15:30:00+08:00",
      hall: "1号4K激光厅",
      version: "",
    });

    expect(second).toBe(first);
    expect(first).toMatch(/^sch_[a-z0-9]+$/);
  });

  it("解析中文片长和上海电影节日期时间", () => {
    expect(parseDurationMin("99分钟")).toBe(99);
    expect(parseFestivalDateTime("6月13日", "15:30", 2026)).toBe("2026-06-13T15:30:00+08:00");
    expect(formatFestivalDate("2026-06-13T15:30:00+08:00")).toBe("6月13日");
  });

  it("计算两个 ISO 时间之间的分钟差", () => {
    expect(minutesBetween("2026-06-13T17:09:00+08:00", "2026-06-13T18:00:00+08:00")).toBe(51);
  });
});

describe("想看冲突检测", () => {
  const base = {
    title: "A",
    dateText: "6月13日",
    durationMin: 90,
    cinemaName: "影院A",
    hall: "1号厅",
  };

  it("识别时间重叠", () => {
    const issues = detectWatchlistIssues({
      scheduleUids: ["a", "b"],
      schedulesByUid: {
        a: { ...base, scheduleUid: "a", cinemaCode: "a", startAt: "2026-06-13T10:00:00+08:00", endAt: "2026-06-13T12:00:00+08:00" },
        b: { ...base, scheduleUid: "b", cinemaCode: "b", startAt: "2026-06-13T11:30:00+08:00", endAt: "2026-06-13T13:00:00+08:00" },
      },
      commuteMatrix: [],
      mode: COMMUTE_MODES.TRANSIT_SUBWAY,
    });

    expect(issues.map((issue) => issue.type)).toContain("TIME_OVERLAP");
  });

  it("识别同影院换场间隔不足", () => {
    const issues = detectWatchlistIssues({
      scheduleUids: ["a", "b"],
      schedulesByUid: {
        a: { ...base, scheduleUid: "a", cinemaCode: "a", startAt: "2026-06-13T10:00:00+08:00", endAt: "2026-06-13T12:00:00+08:00" },
        b: { ...base, scheduleUid: "b", cinemaCode: "a", startAt: "2026-06-13T12:05:00+08:00", endAt: "2026-06-13T14:00:00+08:00" },
      },
      commuteMatrix: [],
      mode: COMMUTE_MODES.TRANSIT_SUBWAY,
    });

    expect(issues).toEqual(expect.arrayContaining([expect.objectContaining({ type: "SAME_CINEMA_RISK" })]));
  });

  it("识别不同影院通勤不足、缺失数据和地铁方案不含地铁", () => {
    const schedulesByUid = {
      a: { ...base, scheduleUid: "a", cinemaCode: "a", startAt: "2026-06-13T10:00:00+08:00", endAt: "2026-06-13T12:00:00+08:00" },
      b: { ...base, scheduleUid: "b", cinemaCode: "b", startAt: "2026-06-13T12:50:00+08:00", endAt: "2026-06-13T14:00:00+08:00" },
      c: { ...base, scheduleUid: "c", cinemaCode: "c", startAt: "2026-06-13T16:00:00+08:00", endAt: "2026-06-13T18:00:00+08:00" },
    };

    const issues = detectWatchlistIssues({
      scheduleUids: ["a", "b", "c", "removed"],
      schedulesByUid,
      commuteMatrix: [
        {
          originCinemaCode: "a",
          destCinemaCode: "b",
          mode: COMMUTE_MODES.TRANSIT_SUBWAY,
          durationS: 2700,
          routeSummary: { containsSubway: false },
        },
      ],
      mode: COMMUTE_MODES.TRANSIT_SUBWAY,
    });

    expect(issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "TRANSFER_RISK" }),
      expect.objectContaining({ type: "TRANSIT_NO_SUBWAY" }),
      expect.objectContaining({ type: "MISSING_COMMUTE" }),
      expect.objectContaining({ type: "SCHEDULE_REMOVED" }),
    ]));
  });

  it("把成对冲突同时归属到两个相关排片，便于卡片就地提示", () => {
    const issues = [
      { type: "TIME_OVERLAP", fromScheduleUid: "a", toScheduleUid: "b", message: "两个场次时间重叠" },
      { type: "TRANSFER_RISK", fromScheduleUid: "b", toScheduleUid: "c", message: "通勤和缓冲时间不足" },
      { type: "SCHEDULE_REMOVED", scheduleUid: "removed", message: "该场次可能已取消或变更" },
    ];

    const map = issuesByScheduleUid(issues);

    expect(map.a.map((issue) => issue.type)).toEqual(["TIME_OVERLAP"]);
    expect(map.b.map((issue) => issue.type)).toEqual(["TIME_OVERLAP", "TRANSFER_RISK"]);
    expect(map.c.map((issue) => issue.type)).toEqual(["TRANSFER_RISK"]);
    expect(map.removed.map((issue) => issue.type)).toEqual(["SCHEDULE_REMOVED"]);
  });
});
