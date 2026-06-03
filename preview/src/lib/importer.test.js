import { describe, expect, it } from "vitest";
import { buildStaticDataset, matchCinema, readCinemaJsonl } from "./importer.js";

const cinemaJsonl = [
  JSON.stringify({ id: 1, district: "普陀区", cinema: "曹杨影城", address: "兰溪路125号2楼" }),
  JSON.stringify({ id: 2, district: "静安区", cinema: "上海艺海剧院", address: "江宁路466号" }),
].join("\n");

describe("影院与 Excel 导入", () => {
  it("读取 jsonl 影院并生成稳定影院代码", () => {
    const cinemas = readCinemaJsonl(cinemaJsonl);
    expect(cinemas[0]).toMatchObject({
      cinemaCode: "cinema_1",
      name: "曹杨影城",
      fullAddress: "上海市普陀区兰溪路125号2楼",
    });
  });

  it("按影院名或地址近似匹配 Excel 中的影院", () => {
    const cinemas = readCinemaJsonl(cinemaJsonl);
    expect(matchCinema("艺海剧院", "静安区江宁路466号", cinemas).cinemaCode).toBe("cinema_2");
  });

  it("从 Excel 二维数组构建静态数据集并报告缺字段错误", () => {
    const rows = [
      ["第27届上海国际电影节排片表"],
      ["单元", "中文片名", "英文片名", "导演", "制片国/地区", "时长", "日期", "放映时间", "影院", "影厅", "影院地址", "见面会"],
      ["世界万象", "适合我的酒店", "THE HOTEL OF MY DREAM", "堤幸彦", "日本", "99分钟", "6月13日", "15:30", "曹杨影城", "1号4K激光厅", "普陀区兰溪路125号2楼", ""],
      ["世界万象", "", "BROKEN", "", "日本", "90分钟", "6月13日", "18:00", "不存在影院", "1号厅", "", ""],
    ];

    const dataset = buildStaticDataset({ rows, cinemas: readCinemaJsonl(cinemaJsonl), festivalYear: 2026 });

    expect(dataset.schedules).toHaveLength(1);
    expect(dataset.films).toHaveLength(1);
    expect(dataset.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "MISSING_REQUIRED_FIELD" }),
      expect.objectContaining({ code: "CINEMA_NOT_MATCHED" }),
    ]));
    expect(dataset.schedules[0]).toMatchObject({
      titleCn: "适合我的酒店",
      cinemaCode: "cinema_1",
      startAt: "2026-06-13T15:30:00+08:00",
      endAt: "2026-06-13T17:09:00+08:00",
      section: "世界万象",
    });
  });

  it("Excel 中带地址的新影院会被推断加入，避免丢失有效排片", () => {
    const rows = [
      ["第27届上海国际电影节排片表"],
      ["单元", "中文片名", "英文片名", "导演", "制片国/地区", "时长", "日期", "放映时间", "影院", "影厅", "影院地址", "见面会"],
      ["世界万象", "新片", "NEW FILM", "导演", "中国", "100分钟", "6月14日", "12:30", "新影院", "1号厅", "浦东新区测试路1号", ""],
    ];

    const dataset = buildStaticDataset({ rows, cinemas: readCinemaJsonl(cinemaJsonl), festivalYear: 2026 });

    expect(dataset.errors).toHaveLength(0);
    expect(dataset.warnings).toEqual(expect.arrayContaining([expect.objectContaining({ code: "CINEMA_INFERRED_FROM_EXCEL" })]));
    expect(dataset.schedules[0].cinemaName).toBe("新影院");
    expect(dataset.cinemas.some((cinema) => cinema.name === "新影院" && cinema.isInSchedule)).toBe(true);
  });

  it("获奖影片占位场次缺少片长时保留排片并标记为估算片长", () => {
    const rows = [
      ["第27届上海国际电影节排片表"],
      ["单元", "中文片名", "英文片名", "导演", "制片国/地区", "时长", "日期", "放映时间", "影院", "影厅", "影院地址", "见面会"],
      ["金爵奖获奖影片", "金爵奖最佳动画片", "AWARD FILM", "", "", "null分钟", "6月22日", "18:30", "曹杨影城", "1号厅", "普陀区兰溪路125号2楼", ""],
    ];

    const dataset = buildStaticDataset({ rows, cinemas: readCinemaJsonl(cinemaJsonl), festivalYear: 2026 });

    expect(dataset.errors).toHaveLength(0);
    expect(dataset.warnings).toEqual(expect.arrayContaining([expect.objectContaining({ code: "DURATION_ASSUMED" })]));
    expect(dataset.schedules[0].durationMin).toBe(120);
  });

  it("从 Excel 标题读取当前届数作为数据集名称", () => {
    const rows = [
      ["第28届上海国际电影节排片表"],
      ["单元", "中文片名", "英文片名", "导演", "制片国/地区", "时长", "日期", "放映时间", "影院", "影厅", "影院地址", "见面会"],
      ["世界万象", "新片", "NEW FILM", "导演", "中国", "100分钟", "6月14日", "12:30", "曹杨影城", "1号厅", "普陀区兰溪路125号2楼", ""],
    ];

    const dataset = buildStaticDataset({ rows, cinemas: readCinemaJsonl(cinemaJsonl), festivalYear: 2026 });

    expect(dataset.meta.datasetName).toBe("第28届上海国际电影节排片表");
  });
});
