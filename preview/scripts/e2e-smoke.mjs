import { chromium } from "playwright";

const baseUrl = process.env.E2E_BASE_URL || "http://127.0.0.1:5173";
const watchlistStorageKey = "siff-map-watchlist-v1";
const conflictScheduleUids = ["sch_1tm4wyp", "sch_1npntsi"];
const expectedAmapDefaultZoom = 13.1;

async function readAmapViewport(page) {
  return page.evaluate(() => {
    const map = document.querySelector(".amap-container")?.amap;
    if (!map) return null;
    const center = map.getCenter();
    const lng = typeof center.getLng === "function" ? center.getLng() : center.lng;
    const lat = typeof center.getLat === "function" ? center.getLat() : center.lat;
    return {
      zoom: Number(map.getZoom().toFixed(1)),
      lng: Number(lng.toFixed(6)),
      lat: Number(lat.toFixed(6)),
    };
  });
}

function assertStableAmapViewport(before, after) {
  if (!before || !after) throw new Error("无法读取高德地图视角");
  if (Math.abs(after.zoom - before.zoom) > 0.05 || Math.abs(after.lng - before.lng) > 0.0005 || Math.abs(after.lat - before.lat) > 0.0005) {
    throw new Error(`选择影院后不应重置地图视角：before=${JSON.stringify(before)} after=${JSON.stringify(after)}`);
  }
}

async function readSelectOptions(select) {
  return select.locator("option").evaluateAll((options) => options.map((option) => option.textContent.trim()));
}

async function assertFilterSelectsCanSwitchWithoutClearing(page) {
  const selects = page.locator("select");
  const dateSelect = selects.nth(0);
  const districtSelect = selects.nth(1);
  const initialDates = await readSelectOptions(dateSelect);
  const initialDistricts = await readSelectOptions(districtSelect);

  if (initialDates.length < 3) throw new Error(`日期选项不足，无法验证直接切换：${initialDates.join(",")}`);
  if (initialDistricts.length < 3) throw new Error(`区域选项不足，无法验证直接切换：${initialDistricts.join(",")}`);

  await dateSelect.selectOption({ label: initialDates[1] });
  const datesAfterDateFilter = await readSelectOptions(dateSelect);
  if (!datesAfterDateFilter.includes(initialDates[2])) {
    throw new Error(`选择日期后仍应能直接切换其他日期，当前选项：${datesAfterDateFilter.join(",")}`);
  }
  await dateSelect.selectOption({ label: initialDates[2] });
  if ((await dateSelect.inputValue()) !== initialDates[2]) {
    throw new Error("无法在不先选择全部日期的情况下切换到其他日期");
  }
  await dateSelect.selectOption({ index: 0 });

  await districtSelect.selectOption({ label: initialDistricts[1] });
  const districtsAfterDistrictFilter = await readSelectOptions(districtSelect);
  if (!districtsAfterDistrictFilter.includes(initialDistricts[2])) {
    throw new Error(`选择区域后仍应能直接切换其他区域，当前选项：${districtsAfterDistrictFilter.join(",")}`);
  }
  await districtSelect.selectOption({ label: initialDistricts[2] });
  if ((await districtSelect.inputValue()) !== initialDistricts[2]) {
    throw new Error("无法在不先选择全部区域的情况下切换到其他区域");
  }
  await districtSelect.selectOption({ index: 0 });
}

async function assertNoRuntimeRemarks(page) {
  const bodyText = await page.locator("body").innerText();
  if (/备注|remark/i.test(bodyText)) {
    throw new Error("页面运行态不应展示备注内容");
  }
  const hasRemarkField = await page.evaluate(async () => {
    const schedules = await fetch("/data/schedules.json").then((response) => response.json());
    return schedules.some((schedule) => Object.keys(schedule).some((key) => /remark|备注/i.test(key)));
  });
  if (hasRemarkField) throw new Error("公开排片数据不应保留备注字段");
}

async function assertNoHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));
  const overflow = Math.max(metrics.scrollWidth, metrics.bodyScrollWidth) - metrics.clientWidth;
  if (overflow > 2) {
    throw new Error(`${label} 手机端出现横向溢出：${JSON.stringify(metrics)}`);
  }
}

async function assertNearPageTop(page, label) {
  const scrollY = await page.evaluate(() => window.scrollY);
  if (scrollY > 8) {
    throw new Error(`${label} 切换后应回到页面顶部，实际 scrollY=${scrollY}`);
  }
}

async function clickAnotherCinemaMarker(page) {
  const amapMarker = page.locator(".amap-cinema-marker:not(.amap-cinema-marker--selected)").first();
  if ((await amapMarker.count()) > 0) {
    await amapMarker.click();
    return;
  }
  await page.locator("button[aria-label^='选择影院：']").nth(1).click();
}

async function assertMobileMapSelectionScrollsToSchedules(page) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const panel = page.locator("section").filter({ hasText: "当前影院" }).first();
  await panel.waitFor();
  await clickAnotherCinemaMarker(page);
  await page.waitForFunction(() => {
    const candidates = [...document.querySelectorAll("section")];
    const panel = candidates.find((item) => item.textContent?.includes("当前影院"));
    if (!panel) return false;
    const rect = panel.getBoundingClientRect();
    return rect.top >= 56 && rect.top < window.innerHeight * 0.48;
  }, null, { timeout: 2000 });
}

async function assertMapIntroCopy(page) {
  await page.getByText("点选影院，查看排片").waitFor();
  if ((await page.getByText("先看影院位置，再看场次").count()) > 0) {
    throw new Error("地图浮层仍在展示旧文案");
  }
  await page.getByText("仅供规划参考").first().waitFor();
}

async function assertCinemaFilterWorksOnList(page) {
  const cinemaSelect = page.getByLabel("按影院筛选");
  await cinemaSelect.waitFor();
  await cinemaSelect.selectOption({ label: "上海大光明电影院" });
  await page.waitForTimeout(300);
  const cards = page.locator("article");
  const cardCount = await cards.count();
  if (cardCount === 0) throw new Error("按影院筛选后不应为空");
  const mismatchedCount = await cards.evaluateAll((items) => items.filter((item) => !item.textContent?.includes("上海大光明电影院")).length);
  if (mismatchedCount > 0) throw new Error(`按影院筛选后仍出现了其他影院的场次，数量：${mismatchedCount}`);
  await cinemaSelect.selectOption({ label: "全部影院" });
  await page.waitForTimeout(300);
}

async function readCinemaScheduleCount(page, cinemaName) {
  return page.evaluate(async (targetName) => {
    const [schedules, cinemas] = await Promise.all([
      fetch("/data/schedules.json").then((response) => response.json()),
      fetch("/data/cinemas.json").then((response) => response.json()),
    ]);
    const cinema = cinemas.find((item) => item.name === targetName);
    if (!cinema) return 0;
    return schedules.filter((schedule) => schedule.cinemaCode === cinema.cinemaCode).length;
  }, cinemaName);
}

async function assertMapSideSchedulesUseOwnScroller(page) {
  const cinemaName = "上海影城SHO";
  const expectedCount = await readCinemaScheduleCount(page, cinemaName);
  if (expectedCount <= 8) throw new Error(`测试影院排片数不足，无法验证右侧滚轮：${cinemaName}=${expectedCount}`);

  await page.getByLabel("按影院筛选").selectOption({ label: cinemaName });
  const panel = page.getByLabel("当前影院片单");
  const scheduleList = page.getByLabel("当前影院排片列表");
  await page.waitForFunction(
    ({ targetName, count }) => {
      const panelNode = document.querySelector("[aria-label='当前影院片单']");
      const listNode = document.querySelector("[aria-label='当前影院排片列表']");
      return panelNode?.textContent?.includes(targetName)
        && panelNode?.textContent?.includes(`${count} 场`)
        && listNode?.querySelectorAll("article").length === count;
    },
    { targetName: cinemaName, count: expectedCount },
  );

  const listMetrics = await scheduleList.evaluate((node) => ({
    clientHeight: node.clientHeight,
    scrollHeight: node.scrollHeight,
    overflowY: getComputedStyle(node).overflowY,
  }));
  if (listMetrics.scrollHeight <= listMetrics.clientHeight || !/auto|scroll/.test(listMetrics.overflowY)) {
    throw new Error(`当前影院排片列表应由独立滚轮控制：${JSON.stringify(listMetrics)}`);
  }

  const pageMetrics = await page.evaluate(() => ({
    viewportHeight: window.innerHeight,
    documentHeight: document.documentElement.scrollHeight,
  }));
  if (pageMetrics.documentHeight > pageMetrics.viewportHeight + 520) {
    throw new Error(`地图页不应因为右侧排片列表产生大范围整页滚动：${JSON.stringify(pageMetrics)}`);
  }
}

async function runDesktop(page) {
  await page.addInitScript(
    ({ key, scheduleUids }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          updatedAt: new Date().toISOString(),
          scheduleUids,
          preferredCommuteMode: "TRANSIT_SUBWAY",
        }),
      );
    },
    { key: watchlistStorageKey, scheduleUids: conflictScheduleUids },
  );

  await page.goto(baseUrl);
  await page.waitForLoadState("networkidle");
  await page.getByText("上影节观影地图").first().waitFor();
  await assertNoRuntimeRemarks(page);
  await assertFilterSelectsCanSwitchWithoutClearing(page);
  await assertMapIntroCopy(page);
  const amapLayer = page.getByLabel("高德地图影院点位图");
  if ((await amapLayer.count()) > 0) {
    await amapLayer.waitFor();
    await page.locator(".amap-container").first().waitFor();
    await page.getByText("高德地图", { exact: true }).waitFor();
    const initialViewport = await readAmapViewport(page);
    if (!initialViewport || Math.abs(initialViewport.zoom - expectedAmapDefaultZoom) > 0.2) {
      throw new Error(`高德地图默认缩放应接近 ${expectedAmapDefaultZoom} 级，实际为 ${JSON.stringify(initialViewport)}`);
    }
  } else {
    await page.getByAltText("上海影院分布地图底图").waitFor();
  }
  await page.getByLabel("放大地图").click();
  if ((await amapLayer.count()) > 0) {
    if ((await page.getByText(/高德缩放/).count()) > 0) {
      throw new Error("高德地图缩放控件不应显示具体缩放级别");
    }
    await page.locator(".amap-container").first().waitFor();
  } else {
    await page.getByText("地图缩放 125%").waitFor();
  }
  await page.getByLabel("缩小地图").click();
  if ((await amapLayer.count()) > 0) {
    if ((await page.getByText(/高德缩放/).count()) > 0) {
      throw new Error("高德地图缩放控件不应显示具体缩放级别");
    }
    await page.locator(".amap-container").first().waitFor();
  } else {
    await page.getByText("地图缩放 100%").waitFor();
  }
  if ((await amapLayer.count()) > 0) {
    await page.waitForTimeout(500);
    const beforeMarkerSelect = await readAmapViewport(page);
    await page.locator(".amap-cinema-marker:not(.amap-cinema-marker--selected)").first().click();
    await page.waitForTimeout(500);
    const afterMarkerSelect = await readAmapViewport(page);
    assertStableAmapViewport(beforeMarkerSelect, afterMarkerSelect);
  }
  await assertMapSideSchedulesUseOwnScroller(page);
  await page.screenshot({ path: "screenshot-desktop.png", fullPage: true });

  await page.getByRole("button", { name: "片单" }).first().click();
  await page.getByText("完整片单").waitFor();
  await assertCinemaFilterWorksOnList(page);
  await page.getByPlaceholder("搜索影片、导演、影院、制片地区").fill("适合我的酒店");
  await page.waitForTimeout(500);
  const targetCard = page.locator("article").filter({ hasText: "适合我的酒店" }).first();
  if ((await targetCard.count()) === 0) {
    const bodyText = await page.locator("body").innerText();
    throw new Error(`搜索后没有找到目标影片。页面文本片段：${bodyText.slice(0, 800)}`);
  }
  await targetCard.waitFor();
  await targetCard.getByRole("button", { name: "想看" }).click();

  await page.getByRole("button", { name: "想看" }).first().click();
  await page.getByText("我的想看").waitFor();
  await page.getByText("通勤时间仅供参考").waitFor();
  await page.getByText("适合我的酒店").first().waitFor();
  await page.getByText("时间冲突").first().waitFor();
  await page.locator("article").filter({ hasText: "新世纪福音战士" }).filter({ hasText: "时间冲突" }).first().waitFor();
  await page.locator("article").filter({ hasText: "捏造" }).filter({ hasText: "时间冲突" }).first().waitFor();
  await page.getByText("与下一场重叠 100 分钟").waitFor();
  await page.screenshot({ path: "screenshot-watchlist.png", fullPage: true });
  await page.getByRole("button", { name: "驾车" }).click();
  await page.getByText("缓存时间可能与实际路况、散场速度和安检排队不同").waitFor();
  await page.getByRole("button", { name: "导出日历" }).waitFor();

  await page.getByRole("button", { name: "小红书" }).click();
  await page.getByAltText("小红书联系方式").waitFor();
  await page.getByLabel("关闭").click();
}

async function runMobile(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
  await page.goto(baseUrl);
  await page.waitForLoadState("networkidle");
  await page.getByText("上影节观影地图").first().waitFor();
  await assertNoRuntimeRemarks(page);
  await assertNoHorizontalOverflow(page, "地图页");
  await assertMobileMapSelectionScrollsToSchedules(page);
  await page.screenshot({ path: "screenshot-mobile-map.png", fullPage: false });

  await page.locator("nav").last().getByRole("button", { name: "片单" }).click();
  await page.getByText("完整片单").waitFor();
  await assertNearPageTop(page, "片单页");
  await assertNoHorizontalOverflow(page, "片单页");
  await page.screenshot({ path: "screenshot-mobile-list.png", fullPage: false });

  await page.locator("nav").last().getByRole("button", { name: "想看" }).click();
  await page.getByText("我的想看").waitFor();
  await assertNearPageTop(page, "想看页");
  await assertNoHorizontalOverflow(page, "想看页");
  await page.screenshot({ path: "screenshot-mobile-watchlist.png", fullPage: false });
  await page.close();
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
const ignoredConsoleErrors = [
  /FlyDataAuthTask error: USERKEY_PLAT_NOMATCH/,
  /Unimplemented type: 3/,
];
page.on("console", (message) => {
  if (message.type() === "error" && !ignoredConsoleErrors.some((pattern) => pattern.test(message.text()))) {
    errors.push(message.text());
  }
});
page.on("pageerror", (error) => {
  if (!ignoredConsoleErrors.some((pattern) => pattern.test(error.message))) {
    errors.push(error.message);
  }
});

try {
  await runDesktop(page);
  await runMobile(browser);
} finally {
  await browser.close();
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}

console.log(JSON.stringify({ ok: true, checked: ["map", "list", "watchlist", "footer", "mobile-responsive"] }, null, 2));
