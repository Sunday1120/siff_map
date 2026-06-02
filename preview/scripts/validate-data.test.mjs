import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
let tempRoot;

function writeJson(dir, name, value) {
  fs.writeFileSync(path.join(dir, name), `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function writeDataset(dir, overrides = {}) {
  writeJson(dir, "cinemas.json", overrides.cinemas ?? [{ cinemaCode: "cinema_1", name: "测试影院" }]);
  writeJson(dir, "films.json", overrides.films ?? []);
  writeJson(dir, "schedules.json", overrides.schedules ?? []);
  writeJson(dir, "commute-matrix.json", overrides.commuteMatrix ?? []);
  writeJson(dir, "dataset-meta.json", {
    scheduleCount: 0,
    filmCount: 0,
    cinemaCount: 1,
    ...(overrides.meta ?? {}),
  });
}

function runValidate(dir) {
  return spawnSync(process.execPath, [path.join(root, "scripts", "validate-data.mjs"), dir], {
    cwd: root,
    encoding: "utf8",
  });
}

describe("静态数据校验脚本", () => {
  beforeEach(() => {
    const parent = path.join(root, ".tmp-tests");
    fs.mkdirSync(parent, { recursive: true });
    tempRoot = fs.mkdtempSync(path.join(parent, "validate-"));
  });

  afterEach(() => {
    if (tempRoot && tempRoot.startsWith(path.join(root, ".tmp-tests"))) {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it("允许当前发布用的空片单占位数据通过校验", () => {
    writeDataset(tempRoot);

    const result = runValidate(tempRoot);
    const output = JSON.parse(result.stdout);

    expect(result.status).toBe(0);
    expect(output.ok).toBe(true);
    expect(output.warnings).toEqual(expect.arrayContaining(["当前数据集没有排片，按发布前占位状态处理。"]));
  });

  it("真实排片数据仍要求元数据数量与 schedules.json 一致", () => {
    writeDataset(tempRoot, {
      films: [{ filmUid: "film_1", titleCn: "测试片", durationMin: 90 }],
      schedules: [{
        scheduleUid: "sch_1",
        cinemaCode: "cinema_1",
        titleCn: "测试片",
        startAt: "2026-06-13T10:00:00+08:00",
        endAt: "2026-06-13T11:30:00+08:00",
      }],
      meta: { scheduleCount: 2, filmCount: 1 },
    });

    const result = runValidate(tempRoot);
    const output = JSON.parse(result.stdout);

    expect(result.status).toBe(1);
    expect(output.errors).toEqual(expect.arrayContaining(["dataset-meta.json 的 scheduleCount 与 schedules.json 不一致"]));
  });
});
