import React, { useMemo, useState } from "react";
import {
  Bike,
  BookmarkPlus,
  CalendarDays,
  Check,
  ChevronRight,
  Clock,
  ExternalLink,
  Film,
  Footprints,
  Heart,
  Info,
  ListFilter,
  Map,
  MapPin,
  Search,
  Train,
  X,
} from "lucide-react";

const films = [
  {
    id: 1,
    title: "月光里的男孩",
    originalTitle: "TASHI",
    director: "达杰丁增",
    countryOrRegion: "中国",
    date: "6月15日",
    weekday: "周六",
    time: "18:00",
    endTime: "19:44",
    duration: 104,
    section: "华语新风",
    cinemaId: "sho",
    cinema: "上海影城SHO",
    hall: "9号厅REALD CINEMA",
    district: "长宁",
    address: "长宁区新华路160号",
    meeting: true,
    formatTags: ["REALD CINEMA"],
    saved: true,
    commuteFromPrevious: null,
  },
  {
    id: 2,
    title: "她心的渴望",
    originalTitle: "A WANT IN HER",
    director: "米里德·卡滕",
    countryOrRegion: "爱尔兰,英国,荷兰",
    date: "6月15日",
    weekday: "周六",
    time: "18:30",
    endTime: "19:51",
    duration: 81,
    section: "SIFF纪录",
    cinemaId: "luxe",
    cinema: "SFC上影影城（丁香路LUXE店）",
    hall: "5号LUXE巨幕厅",
    district: "浦东",
    address: "浦东新区丁香路858号3楼",
    meeting: false,
    formatTags: ["LUXE", "巨幕"],
    saved: true,
    commuteFromPrevious: {
      subway: 42,
      bike: 36,
      walk: 95,
    },
  },
  {
    id: 3,
    title: "爱玛 (2020)",
    originalTitle: "EMMA (2020)",
    director: "奥特姆·代·怀尔德",
    countryOrRegion: "英国,中国,美国",
    date: "6月15日",
    weekday: "周六",
    time: "15:30",
    endTime: "17:35",
    duration: 125,
    section: "特别策划",
    cinemaId: "palace",
    cinema: "上海百丽宫影城（万象城店）",
    hall: "CINITY LUXE巨幕厅",
    district: "闵行",
    address: "闵行区吴中路1599号L501商铺",
    meeting: false,
    formatTags: ["CINITY", "LUXE", "巨幕"],
    saved: false,
    commuteFromPrevious: {
      subway: 36,
      bike: 41,
      walk: 96,
    },
  },
  {
    id: 4,
    title: "诺斯费拉图 (IMAX/4K)",
    originalTitle: "NOSFERATU (IMAX/4K)",
    director: "罗伯特·艾格斯",
    countryOrRegion: "美国",
    date: "6月15日",
    weekday: "周六",
    time: "20:40",
    endTime: "22:54",
    duration: 134,
    section: "新视野",
    cinemaId: "imax",
    cinema: "SFC上影影城（港汇永华IMAX激光店）",
    hall: "IMAX激光厅",
    district: "徐汇",
    address: "徐汇区虹桥路1号6层616/6M01",
    meeting: false,
    formatTags: ["IMAX", "4K"],
    saved: false,
    commuteFromPrevious: null,
  },
];

const cinemas = [
  {
    id: "sho",
    name: "上海影城SHO",
    district: "长宁",
    address: "长宁区新华路160号",
    todayCount: 149,
    savedCount: 1,
    x: 24,
    y: 32,
  },
  {
    id: "luxe",
    name: "SFC上影影城（丁香路LUXE店）",
    district: "浦东",
    address: "浦东新区丁香路858号3楼",
    todayCount: 20,
    savedCount: 1,
    x: 61,
    y: 45,
  },
  {
    id: "palace",
    name: "上海百丽宫影城（万象城店）",
    district: "闵行",
    address: "闵行区吴中路1599号L501商铺",
    todayCount: 38,
    savedCount: 0,
    x: 43,
    y: 69,
  },
  {
    id: "imax",
    name: "SFC上影影城（港汇永华IMAX激光店）",
    district: "徐汇",
    address: "徐汇区虹桥路1号6层616/6M01",
    todayCount: 40,
    savedCount: 0,
    x: 76,
    y: 67,
  },
];

const navModes = [
  { key: "subway", label: "地铁/公共交通", icon: Train },
  { key: "bike", label: "骑行", icon: Bike },
  { key: "walk", label: "步行", icon: Footprints },
];

const tabs = [
  { key: "map", label: "地图", icon: Map },
  { key: "list", label: "片单", icon: Film },
  { key: "mine", label: "想看", icon: Heart },
];

const dateOptions = ["全部日期", "6月15日", "6月16日", "6月17日"];
const sectionOptions = ["全部单元", "华语新风", "SIFF纪录", "特别策划", "新视野", "世界万象", "金爵参赛片"];
const districtOptions = ["全部区域", "长宁", "浦东", "闵行", "徐汇", "黄浦", "静安"];

const siteConfig = {
  name: "上影节观影地图",
  updatedAt: "2026-06-15",
  xiaohongshuUrl: "#",
  wechatArticleUrl: "#",
  disclaimer: "本工具为个人整理的非官方观影辅助工具，排片、票务与活动信息请以上海国际电影节官方发布为准。",
};

function clsx(...items) {
  return items.filter(Boolean).join(" ");
}

function ScheduleTag({ type, label }) {
  const config = {
    unit: "border-[#86b8a8] bg-[#e6f4ee] text-[#174f47]",
    region: "border-[#d8c8aa] bg-[#fffdf7] text-[#4f4030]",
    duration: "border-[#e2d1ae] bg-[#f6ecd8] text-[#6d5c48]",
    format: "border-[#d9a844] bg-[#fff2c7] text-[#76511c]",
    meeting: "border-[#d9927f] bg-[#ffe5dc] text-[#8d2f25]",
  };

  return (
    <span className={clsx("inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-xs font-medium", config[type])}>
      {label}
    </span>
  );
}

function getScheduleTags(film) {
  return [
    { type: "unit", label: `单元 · ${film.section}` },
    { type: "region", label: film.countryOrRegion },
    { type: "duration", label: `${film.duration}分钟` },
    ...film.formatTags.map((tag) => ({ type: "format", label: tag })),
    ...(film.meeting ? [{ type: "meeting", label: "见面会" }] : []),
  ];
}

function CommuteChip({ film, mode }) {
  if (!film.commuteFromPrevious) {
    return <span className="text-xs text-[#8e7d64]">首场无需通勤</span>;
  }

  const minutes = film.commuteFromPrevious[mode];
  const safe = minutes <= 35;

  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium",
        safe ? "border-[#86b8a8] bg-[#e6f4ee] text-[#1b6253]" : "border-[#daa252] bg-[#fff1cf] text-[#81511d]"
      )}
    >
      预计换场 {minutes} 分钟{safe ? " · 建议预留" : " · 时间偏紧"}
    </span>
  );
}

function AppHeader({ activeTab, setActiveTab }) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#254f49] bg-[#123c3a]/95 text-[#fff8ed] shadow-[0_10px_30px_rgba(18,60,58,0.18)] backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#c43e2f] text-[#fff8ed] shadow-[4px_4px_0_#0d2726]">
            <Film className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-[#e4c66c]">排片 · 地图 · 想看清单</p>
            <h1 className="truncate text-lg font-semibold text-[#fff8ed] sm:text-xl">{siteConfig.name}</h1>
          </div>
        </div>

        <nav className="hidden rounded-lg border border-[#35645e] bg-[#0d2e2c] p-1 md:flex">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={clsx(
                  "inline-flex min-h-10 items-center gap-2 rounded-md px-4 text-sm font-medium transition",
                  active ? "bg-[#f2d16b] text-[#231814] shadow-sm" : "text-[#c8ddd8] hover:text-[#fff8ed]"
                )}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

function BottomTabs({ activeTab, setActiveTab }) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-[#d8c8aa] bg-[#fff8ed]/95 px-3 py-2 shadow-[0_-8px_30px_rgba(36,25,20,0.12)] backdrop-blur md:hidden">
      <div className="mx-auto grid max-w-md grid-cols-3 gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={clsx(
                "flex min-h-14 flex-col items-center justify-center rounded-md text-xs font-medium transition",
                active ? "bg-[#8f2d24] text-[#fff8ed]" : "text-[#6d5c48]"
              )}
            >
              <Icon className="mb-1 h-5 w-5" />
              {tab.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function SearchFilters({ query, setQuery, date, setDate, section, setSection, district, setDistrict, compact = false }) {
  return (
    <section className={clsx("rounded-lg border border-[#d8c8aa] bg-[#fff8ed] p-4 shadow-[0_10px_24px_rgba(50,38,26,0.06)]", compact && "lg:p-3")}>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8f2d24]" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索影片、导演、影院、制片地区"
          className="h-12 w-full rounded-md border border-[#c9b894] bg-[#fffdf7] pl-11 pr-4 text-base text-[#261b16] outline-none transition placeholder:text-[#a9997d] focus:border-[#8f2d24] focus:ring-4 focus:ring-[#8f2d24]/10 lg:text-sm"
        />
      </label>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <select
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className="h-11 rounded-md border border-[#c9b894] bg-[#fffdf7] px-3 text-sm text-[#261b16] outline-none focus:border-[#8f2d24] focus:ring-4 focus:ring-[#8f2d24]/10"
        >
          {dateOptions.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
        <select
          value={section}
          onChange={(event) => setSection(event.target.value)}
          className="h-11 rounded-md border border-[#c9b894] bg-[#fffdf7] px-3 text-sm text-[#261b16] outline-none focus:border-[#8f2d24] focus:ring-4 focus:ring-[#8f2d24]/10"
        >
          {sectionOptions.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
        <select
          value={district}
          onChange={(event) => setDistrict(event.target.value)}
          className="h-11 rounded-md border border-[#c9b894] bg-[#fffdf7] px-3 text-sm text-[#261b16] outline-none focus:border-[#8f2d24] focus:ring-4 focus:ring-[#8f2d24]/10"
        >
          {districtOptions.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </div>
    </section>
  );
}

function NavModeToggle({ mode, setMode }) {
  return (
    <div className="flex rounded-lg border border-[#d8c8aa] bg-[#eadfc9] p-1">
      {navModes.map((item) => {
        const Icon = item.icon;
        const active = item.key === mode;
        return (
          <button
            key={item.key}
            onClick={() => setMode(item.key)}
            className={clsx(
              "inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded-md px-2 text-xs font-medium transition sm:flex-none sm:gap-2 sm:px-3 sm:text-sm",
              active ? "bg-[#123c3a] text-[#fff8ed] shadow-sm" : "text-[#6d5c48] hover:text-[#241914]"
            )}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

function MapCanvas({ cinemas, selectedCinemaId, setSelectedCinemaId }) {
  return (
    <div className="relative min-h-[520px] overflow-hidden rounded-lg border border-[#214d47] bg-[#123c3a] shadow-[0_18px_40px_rgba(18,60,58,0.22)] lg:min-h-[640px]">
      <div className="absolute inset-0 opacity-70" style={{ backgroundImage: "linear-gradient(90deg, rgb(255 248 237 / 0.08) 1px, transparent 1px), linear-gradient(0deg, rgb(255 248 237 / 0.08) 1px, transparent 1px)", backgroundSize: "32px 32px" }} />
      <div className="absolute inset-0 opacity-60" style={{ backgroundImage: "radial-gradient(circle at 1px 1px, rgb(242 209 107 / 0.35) 1px, transparent 0)", backgroundSize: "20px 20px" }} />
      <div className="absolute left-5 top-5 z-10 rounded-lg border border-[#e7d7b8] bg-[#fff8ed]/95 p-3 shadow-[6px_6px_0_rgba(13,39,38,0.35)] backdrop-blur">
        <p className="text-xs font-medium text-[#8f2d24]">地图优先页</p>
        <h2 className="mt-1 text-lg font-semibold text-[#241914]">先看影院位置，再看场次</h2>
        <p className="mt-1 max-w-xs text-sm leading-6 text-[#6d5c48]">正式实现时这里在页面内加载高德地图 JS API，展示底图、影院点位与信息窗。</p>
      </div>

      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d="M 20 35 C 38 22, 51 37, 62 48 S 57 72, 45 70" fill="none" stroke="rgb(242 209 107)" strokeWidth="0.7" strokeDasharray="2 1" />
        <path d="M 24 32 C 28 45, 32 59, 43 69" fill="none" stroke="rgb(196 62 47)" strokeWidth="0.5" strokeDasharray="1.5 1.5" />
      </svg>

      {cinemas.map((cinema, index) => {
        const selected = cinema.id === selectedCinemaId;
        return (
          <button
            key={cinema.id}
            onClick={() => setSelectedCinemaId(cinema.id)}
            className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${cinema.x}%`, top: `${cinema.y}%` }}
          >
            <div className={clsx("rounded-full bg-[#fff8ed] p-2 shadow-lg ring-1 transition", selected ? "scale-110 ring-[#f2d16b]" : "ring-[#e7d7b8]")}> 
              <div className={clsx("flex h-11 w-11 items-center justify-center rounded-full text-sm font-semibold text-[#fff8ed]", selected ? "bg-[#c43e2f]" : "bg-[#1d6f63]")}>
                {index + 1}
              </div>
            </div>
            <div className={clsx("mt-2 min-w-32 rounded-md border bg-[#fff8ed]/95 px-3 py-2 text-left shadow-lg backdrop-blur", selected ? "border-[#c43e2f]" : "border-[#e7d7b8]")}>
              <p className="truncate text-xs font-semibold text-[#241914]">{cinema.name}</p>
              <p className="mt-0.5 text-xs text-[#6d5c48]">今日 {cinema.todayCount} 场</p>
            </div>
          </button>
        );
      })}

      <div className="absolute bottom-4 left-4 right-4 z-30 rounded-lg border border-[#e7d7b8] bg-[#fff8ed]/95 p-4 shadow-xl backdrop-blur md:left-auto md:w-[380px]">
        <p className="text-xs font-medium text-[#8f2d24]">站内地图</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#8f2d24] px-4 text-sm font-medium text-[#fff8ed]">
            <MapPin className="h-4 w-4" />
            定位影院
          </button>
          <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-[#c9b894] bg-[#fffdf7] px-4 text-sm font-medium text-[#4f4030]">
            <ListFilter className="h-4 w-4" />
            筛选场次
          </button>
        </div>
      </div>
    </div>
  );
}

function CinemaShowtimes({ cinema, films, mode, setMode, setActiveTab, setSelectedFilmId }) {
  return (
    <section className="rounded-lg border border-[#d8c8aa] bg-[#fff8ed] p-5 shadow-[0_10px_24px_rgba(50,38,26,0.06)]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#8f2d24]">当前影院</p>
          <h2 className="mt-1 text-xl font-semibold text-[#241914]">{cinema.name}</h2>
          <p className="mt-1 text-sm text-[#6d5c48]">{cinema.district} · {cinema.address}</p>
        </div>
        <span className="rounded-full bg-[#f2dd9b] px-3 py-1 text-xs font-medium text-[#5d4518]">{cinema.todayCount} 场</span>
      </div>

      <div className="mt-4 rounded-lg border border-[#e2d1ae] bg-[#f6ecd8] p-3">
        <NavModeToggle mode={mode} setMode={setMode} />
        <p className="mt-3 text-xs leading-5 text-[#6d5c48]">地图页只负责位置判断与影院场次概览；完整筛选和全部信息请进入“片单”页。</p>
      </div>

      <div className="mt-5 space-y-3">
        {films.slice(0, 3).map((film) => (
          <button
            key={film.id}
            onClick={() => {
              setSelectedFilmId(film.id);
              setActiveTab("list");
            }}
            className="w-full rounded-lg border border-[#e2d1ae] bg-[#fffdf7] p-4 text-left transition hover:border-[#c43e2f] hover:bg-[#fff5df]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold text-[#241914]">{film.title}</p>
                <p className="mt-1 text-sm text-[#6d5c48]">{film.time} - {film.endTime} · {film.hall}</p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#8f2d24]" />
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

function MapPage({ cinemas, selectedCinemaId, setSelectedCinemaId, cinemaFilms, mode, setMode, setActiveTab, setSelectedFilmId }) {
  const selectedCinema = cinemas.find((cinema) => cinema.id === selectedCinemaId) || cinemas[0];

  return (
    <div className="mx-auto grid max-w-7xl gap-5 px-4 py-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:px-8">
      <section className="space-y-4">
        <div className="rounded-lg border border-[#d8c8aa] bg-[#fff8ed] p-4 shadow-[0_10px_24px_rgba(50,38,26,0.06)]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#241914]">影院地图</h2>
              <p className="mt-1 text-sm text-[#6d5c48]">首页默认展示地图，帮助用户先判断在哪个影院看、如何安排场次。</p>
            </div>
            <NavModeToggle mode={mode} setMode={setMode} />
          </div>
        </div>
        <MapCanvas cinemas={cinemas} selectedCinemaId={selectedCinemaId} setSelectedCinemaId={setSelectedCinemaId} />
      </section>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <CinemaShowtimes
          cinema={selectedCinema}
          films={cinemaFilms}
          mode={mode}
          setMode={setMode}
          setActiveTab={setActiveTab}
          setSelectedFilmId={setSelectedFilmId}
        />
        <section className="rounded-lg border border-[#86b8a8] bg-[#e6f4ee] p-5 text-[#174f47] shadow-[0_10px_24px_rgba(50,38,26,0.06)]">
          <div className="flex gap-3">
            <Info className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold">页面内地图查看</h3>
              <p className="mt-1 text-sm leading-6 text-[#245f4a]">正式版在站内加载高德地图 JS API 展示底图、影院点位和信息窗。排片页与想看页只读取静态数据和缓存通勤矩阵，地图查看在当前页面内完成。</p>
            </div>
          </div>
        </section>
      </aside>
    </div>
  );
}

function FilmCard({ film, mode, selected, onSelect }) {
  const scheduleTags = getScheduleTags(film);

  return (
    <article className={clsx("rounded-lg border bg-[#fff8ed] p-4 shadow-[0_10px_24px_rgba(50,38,26,0.06)] transition", selected ? "border-[#8f2d24] ring-2 ring-[#8f2d24]/10" : "border-[#d8c8aa]")}> 
      <button onClick={() => onSelect(film.id)} className="w-full text-left">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold leading-tight text-[#241914]">{film.title}</h3>
              {film.meeting && <ScheduleTag type="meeting" label="见面会" />}
              {film.saved && <span className="inline-flex items-center gap-1 rounded-full bg-[#ffe5dc] px-2.5 py-1 text-xs font-medium text-[#8d2f25]"><Heart className="h-3.5 w-3.5 fill-current" />已加入</span>}
            </div>
            <p className="mt-1 truncate text-sm text-[#6d5c48]">{film.originalTitle} · {film.director}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1 rounded-full bg-[#f2dd9b] px-2.5 py-1 text-xs font-medium text-[#5d4518]">
            <CalendarDays className="h-3.5 w-3.5" />
            {film.date}
          </div>
        </div>

        <div className="mt-4 grid gap-2 text-sm text-[#4f4030] sm:grid-cols-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 shrink-0 text-[#8f2d24]" />
            <span>{film.date} {film.weekday} {film.time}-{film.endTime} · {film.duration} 分钟</span>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-[#1d6f63]" />
            <span className="truncate">{film.cinema} · {film.hall}</span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {scheduleTags.map((tag) => (
            <ScheduleTag key={`${tag.type}-${tag.label}`} type={tag.type} label={tag.label} />
          ))}
          <CommuteChip film={film} mode={mode} />
        </div>
      </button>

      <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#eadfc9] pt-3 sm:flex sm:flex-wrap">
        <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#8f2d24] px-4 text-sm font-medium text-[#fff8ed]">
          {film.saved ? <Check className="h-4 w-4" /> : <BookmarkPlus className="h-4 w-4" />}
          {film.saved ? "已加入想看" : "加入想看"}
        </button>
        <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-[#c9b894] bg-[#fffdf7] px-4 text-sm font-medium text-[#4f4030]">
          <MapPin className="h-4 w-4" />
          地图内查看
        </button>
      </div>
    </article>
  );
}

function ListPage({ query, setQuery, date, setDate, section, setSection, district, setDistrict, filteredFilms, mode, setMode, selectedFilmId, setSelectedFilmId }) {
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-4 sm:px-6 lg:px-8">
      <div className="rounded-lg border border-[#d8c8aa] bg-[#fff8ed] p-5 shadow-[0_10px_24px_rgba(50,38,26,0.06)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-[#241914]">完整片单</h2>
            <p className="mt-1 text-sm text-[#6d5c48]">标签来自 Excel 字段：单元、制片国/地区、时长、影厅和见面会。</p>
          </div>
          <NavModeToggle mode={mode} setMode={setMode} />
        </div>
      </div>

      <SearchFilters
        query={query}
        setQuery={setQuery}
        date={date}
        setDate={setDate}
        section={section}
        setSection={setSection}
        district={district}
        setDistrict={setDistrict}
      />

      <div className="flex items-center justify-between px-1 text-sm text-[#6d5c48]">
        <span>共 {filteredFilms.length} 个场次</span>
        <span>可继续增加：仅看见面会 / 仅看特殊影厅 / 按影院排序</span>
      </div>

      <div className="space-y-3">
        {filteredFilms.map((film) => (
          <FilmCard
            key={film.id}
            film={film}
            mode={mode}
            selected={selectedFilmId === film.id}
            onSelect={setSelectedFilmId}
          />
        ))}
      </div>
    </div>
  );
}

function TimelineItem({ film, index, mode, isLast }) {
  const compactTags = getScheduleTags(film).filter((tag) => tag.type !== "duration").slice(0, 4);

  return (
    <div className="relative pl-8">
      <div className="absolute left-0 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#8f2d24] text-xs font-semibold text-[#fff8ed]">{index + 1}</div>
      {!isLast && <div className="absolute left-3 top-8 h-[calc(100%+12px)] w-px bg-[#d8c8aa]" />}
      <article className="rounded-lg border border-[#d8c8aa] bg-[#fff8ed] p-4 shadow-[0_10px_24px_rgba(50,38,26,0.06)]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold text-[#241914]">{film.title}</p>
            <p className="mt-1 text-sm text-[#6d5c48]">{film.date} {film.time}-{film.endTime} · {film.cinema}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {compactTags.map((tag) => (
            <ScheduleTag key={`${film.id}-${tag.type}-${tag.label}`} type={tag.type} label={tag.label} />
          ))}
          <CommuteChip film={film} mode={mode} />
        </div>
      </article>
    </div>
  );
}

function MinePage({ savedFilms, mode, setMode }) {
  const conflictCount = 1;

  return (
    <div className="mx-auto grid max-w-7xl gap-5 px-4 py-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:px-8">
      <section className="space-y-4">
        <div className="rounded-lg border border-[#d8c8aa] bg-[#fff8ed] p-5 shadow-[0_10px_24px_rgba(50,38,26,0.06)]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-[#241914]">我的想看</h2>
              <p className="mt-1 text-sm text-[#6d5c48]">用户自己加入的片单，用于排日程、看冲突、检查赶场压力。</p>
            </div>
            <NavModeToggle mode={mode} setMode={setMode} />
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-[#e2d1ae] bg-[#f6ecd8] p-4">
              <p className="text-xs text-[#6d5c48]">已加入</p>
              <p className="mt-1 text-2xl font-semibold text-[#241914]">{savedFilms.length}</p>
            </div>
            <div className="rounded-lg border border-[#e6b7a8] bg-[#ffe5dc] p-4">
              <p className="text-xs text-[#7f4b41]">时间冲突</p>
              <p className="mt-1 text-2xl font-semibold text-[#8d2f25]">{conflictCount}</p>
            </div>
            <div className="rounded-lg border border-[#b8d5c9] bg-[#e6f4ee] p-4">
              <p className="text-xs text-[#426b5c]">影院数量</p>
              <p className="mt-1 text-2xl font-semibold text-[#174f47]">2</p>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-2 px-1">
            <CalendarDays className="h-5 w-5 text-[#8f2d24]" />
            <h3 className="font-semibold text-[#241914]">6月15日行程</h3>
          </div>
          {savedFilms.map((film, index) => (
            <TimelineItem key={film.id} film={film} index={index} mode={mode} isLast={index === savedFilms.length - 1} />
          ))}
        </div>
      </section>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <section className="rounded-lg border border-[#d9927f] bg-[#ffe5dc] p-5 text-[#8d2f25] shadow-[0_10px_24px_rgba(50,38,26,0.06)]">
          <div className="flex gap-3">
            <X className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold">需要用户决策</h3>
              <p className="mt-1 text-sm leading-6 text-[#7f4b41]">示例：14:10 场次和后续跨区通勤偏紧。正式版可给出“保留 / 替换 / 删除”建议。</p>
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-[#d8c8aa] bg-[#fff8ed] p-5 shadow-[0_10px_24px_rgba(50,38,26,0.06)]">
          <h3 className="font-semibold text-[#241914]">想看页应收集什么</h3>
          <div className="mt-4 space-y-3 text-sm text-[#4f4030]">
            <div className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 text-[#1d6f63]" />本地收藏：无需登录即可用</div>
            <div className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 text-[#1d6f63]" />导出日历：生成可下载的行程文件</div>
            <div className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 text-[#1d6f63]" />冲突反馈：帮助用户修改片单</div>
          </div>
        </section>
      </aside>
    </div>
  );
}

function Footer() {
  return (
    <footer className="border-t border-[#d8c8aa] bg-[#123c3a] pb-24 text-[#fff8ed] md:pb-0">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 text-sm sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div>
          <p className="font-medium text-[#f2d16b]">{siteConfig.name}｜数据更新时间：{siteConfig.updatedAt}</p>
          <p className="mt-1 max-w-3xl text-[#c8ddd8]">{siteConfig.disclaimer}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[#e4c66c] px-4 py-2 font-medium text-[#fff8ed] transition hover:bg-[#e4c66c] hover:text-[#241914]" href={siteConfig.xiaohongshuUrl} target="_blank" rel="noopener noreferrer">
            小红书
            <ExternalLink className="h-4 w-4" />
          </a>
          <a className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[#e4c66c] px-4 py-2 font-medium text-[#fff8ed] transition hover:bg-[#e4c66c] hover:text-[#241914]" href={siteConfig.wechatArticleUrl} target="_blank" rel="noopener noreferrer">
            微信公众号
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </div>
    </footer>
  );
}

export default function SiffScheduleFrontendPrototype() {
  const [activeTab, setActiveTab] = useState("map");
  const [query, setQuery] = useState("");
  const [date, setDate] = useState("全部日期");
  const [section, setSection] = useState("全部单元");
  const [district, setDistrict] = useState("全部区域");
  const [mode, setMode] = useState("subway");
  const [selectedCinemaId, setSelectedCinemaId] = useState("sho");
  const [selectedFilmId, setSelectedFilmId] = useState(1);

  const filteredFilms = useMemo(() => {
    return films.filter((film) => {
      const searchableText = `${film.title}${film.originalTitle}${film.director}${film.countryOrRegion}${film.cinema}${film.hall}${film.section}`;
      const matchQuery = !query || searchableText.toLowerCase().includes(query.toLowerCase());
      const matchDate = date === "全部日期" || film.date === date;
      const matchSection = section === "全部单元" || film.section === section;
      const matchDistrict = district === "全部区域" || film.district === district;
      return matchQuery && matchDate && matchSection && matchDistrict;
    });
  }, [query, date, section, district]);

  const cinemaFilms = useMemo(() => films.filter((film) => film.cinemaId === selectedCinemaId), [selectedCinemaId]);
  const savedFilms = useMemo(() => films.filter((film) => film.saved), []);

  return (
    <main className="min-h-screen bg-[#efe6d4] text-[#241914]" style={{ backgroundImage: "linear-gradient(90deg, rgb(18 60 58 / 0.035) 1px, transparent 1px), linear-gradient(0deg, rgb(18 60 58 / 0.035) 1px, transparent 1px)", backgroundSize: "28px 28px" }}>
      <AppHeader activeTab={activeTab} setActiveTab={setActiveTab} />

      {activeTab === "map" && (
        <MapPage
          cinemas={cinemas}
          selectedCinemaId={selectedCinemaId}
          setSelectedCinemaId={setSelectedCinemaId}
          cinemaFilms={cinemaFilms}
          mode={mode}
          setMode={setMode}
          setActiveTab={setActiveTab}
          setSelectedFilmId={setSelectedFilmId}
        />
      )}

      {activeTab === "list" && (
        <ListPage
          query={query}
          setQuery={setQuery}
          date={date}
          setDate={setDate}
          section={section}
          setSection={setSection}
          district={district}
          setDistrict={setDistrict}
          filteredFilms={filteredFilms}
          mode={mode}
          setMode={setMode}
          selectedFilmId={selectedFilmId}
          setSelectedFilmId={setSelectedFilmId}
        />
      )}

      {activeTab === "mine" && <MinePage savedFilms={savedFilms} mode={mode} setMode={setMode} />}

      <Footer />
      <BottomTabs activeTab={activeTab} setActiveTab={setActiveTab} />
    </main>
  );
}
