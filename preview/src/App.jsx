import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bike,
  CalendarDays,
  Car,
  Check,
  Clock,
  Copy,
  Download,
  Film,
  Footprints,
  Heart,
  Info,
  ListFilter,
  Map,
  MapPin,
  Minus,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Train,
  Trash2,
  X,
} from "lucide-react";
import { assetUrl, siteConfig } from "./config/site.js";
import { createAmapMarkerContent, getAmapRuntimeConfig, loadAmap } from "./lib/amap.js";
import {
  COMMUTE_MODES,
  DEFAULT_COMMUTE_MODE,
  buildVisibleCinemas,
  detectWatchlistIssues,
  findCommute,
  formatClock,
  formatFestivalDate,
  formatShanghaiDate,
  issuesByScheduleUid,
  minutesBetween,
} from "./lib/core.js";
import { loadStaticDataset } from "./lib/dataProvider.js";
import { useWatchlist } from "./lib/useWatchlist.js";

function clsx(...items) {
  return items.filter(Boolean).join(" ");
}

const tabs = [
  { key: "map", label: "地图", icon: Map },
  { key: "list", label: "片单", icon: Film },
  { key: "watchlist", label: "想看", icon: Heart },
];

const modeItems = [
  { key: COMMUTE_MODES.TRANSIT_SUBWAY, label: "地铁/公共交通", icon: Train },
  { key: COMMUTE_MODES.DRIVING, label: "驾车", icon: Car },
  { key: COMMUTE_MODES.BICYCLING, label: "骑行", icon: Bike },
  { key: COMMUTE_MODES.WALKING, label: "步行", icon: Footprints },
];

const AMAP_DEFAULT_CENTER = [121.4737, 31.2304];
const AMAP_DEFAULT_ZOOM = 13.1;
const AMAP_MIN_ZOOM = 9;
const AMAP_MAX_ZOOM = 18;

function getAmapCinemaCenter(cinema) {
  if (Number.isFinite(cinema?.lng) && Number.isFinite(cinema?.lat)) {
    return [cinema.lng, cinema.lat];
  }
  return AMAP_DEFAULT_CENTER;
}

function useDataset() {
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  useEffect(() => {
    let alive = true;
    loadStaticDataset()
      .then((data) => {
        if (alive) setState({ status: "ready", data, error: null });
      })
      .catch((error) => {
        if (alive) setState({ status: "error", data: null, error });
      });
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

function Header({ activeTab, setActiveTab, meta }) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#284c45] bg-[#0f3531]/95 text-white shadow-[0_10px_30px_rgba(10,44,40,0.18)] backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#c63d2b] text-white shadow-[4px_4px_0_#071f1d]">
            <Film className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-[#f2cf65]">排片 · 地图 · 想看清单</p>
            <h1 className="truncate text-lg font-semibold sm:text-xl">{siteConfig.name}</h1>
          </div>
        </div>
        <div className="hidden text-right text-xs text-[#b9d5cf] lg:block">
          <p>{meta?.scheduleCount || 0} 场排片</p>
          <p>{meta?.filmCount || 0} 部影片</p>
        </div>
        <nav className="hidden rounded-lg border border-[#376a61] bg-[#0a2926] p-1 md:flex">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={clsx(
                  "inline-flex min-h-10 items-center gap-2 rounded-md px-4 text-sm font-medium transition",
                  active ? "bg-[#f2cf65] text-[#211612] shadow-sm" : "text-[#c7dfda] hover:text-white",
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
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-[#d8c8aa] bg-white/95 px-3 py-2 shadow-[0_-8px_30px_rgba(36,25,20,0.12)] backdrop-blur md:hidden">
      <div className="mx-auto grid max-w-md grid-cols-3 gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={clsx("flex min-h-14 flex-col items-center justify-center rounded-md text-xs font-medium transition", active ? "bg-[#9a3128] text-white" : "text-[#62564b]")}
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

function ModeToggle({ mode, setMode }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#d8c8aa] bg-[#eee5d2] p-1 sm:flex">
      {modeItems.map((item) => {
        const Icon = item.icon;
        const active = mode === item.key;
        return (
          <button
            key={item.key}
            onClick={() => setMode(item.key)}
            className={clsx(
              "inline-flex min-h-10 items-center justify-center gap-1 rounded-md px-2 text-xs font-medium transition sm:gap-2 sm:px-3 sm:text-sm",
              active ? "bg-[#123c3a] text-white shadow-sm" : "text-[#665b4d] hover:text-[#241914]",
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

function Filters({ filters, setFilters, dateOptions, districtOptions, cinemaOptions = [] }) {
  return (
    <section className="rounded-lg border border-[#d8c8aa] bg-white p-4 shadow-[0_10px_24px_rgba(50,38,26,0.06)]">
      <label className="relative block">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9a3128]" />
        <input
          value={filters.query}
          onChange={(event) => setFilters((current) => ({ ...current, query: event.target.value }))}
          placeholder="搜索影片、导演、影院、制片地区"
          className="h-12 w-full rounded-md border border-[#c9b894] bg-[#fffdf7] pl-11 pr-4 text-base text-[#261b16] outline-none transition placeholder:text-[#a9997d] focus:border-[#9a3128] focus:ring-4 focus:ring-[#9a3128]/10 lg:text-sm"
        />
      </label>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <select aria-label="按日期筛选" className="h-11 rounded-md border border-[#c9b894] bg-[#fffdf7] px-3 text-sm" value={filters.date} onChange={(event) => setFilters((current) => ({ ...current, date: event.target.value }))}>
          <option>全部日期</option>
          {dateOptions.map((date) => <option key={date}>{date}</option>)}
        </select>
        <select aria-label="按区域筛选" className="h-11 rounded-md border border-[#c9b894] bg-[#fffdf7] px-3 text-sm" value={filters.district} onChange={(event) => setFilters((current) => ({ ...current, district: event.target.value }))}>
          <option>全部区域</option>
          {districtOptions.map((district) => <option key={district}>{district}</option>)}
        </select>
        <select aria-label="按影院筛选" className="h-11 rounded-md border border-[#c9b894] bg-[#fffdf7] px-3 text-sm" value={filters.cinemaCode || "all"} onChange={(event) => setFilters((current) => ({ ...current, cinemaCode: event.target.value }))}>
          <option value="all">全部影院</option>
          {cinemaOptions.map((cinema) => <option key={cinema.cinemaCode} value={cinema.cinemaCode}>{cinema.name}</option>)}
        </select>
        <select aria-label="按时段筛选" className="h-11 rounded-md border border-[#c9b894] bg-[#fffdf7] px-3 text-sm" value={filters.timeRange} onChange={(event) => setFilters((current) => ({ ...current, timeRange: event.target.value }))}>
          <option value="all">全部时段</option>
          <option value="morning">上午</option>
          <option value="afternoon">下午</option>
          <option value="evening">晚上</option>
        </select>
        <label className="flex h-11 items-center gap-2 rounded-md border border-[#c9b894] bg-[#fffdf7] px-3 text-sm text-[#4f4030]">
          <input type="checkbox" checked={filters.onlyWatchlist} onChange={(event) => setFilters((current) => ({ ...current, onlyWatchlist: event.target.checked }))} />
          仅看想看
        </label>
      </div>
    </section>
  );
}

function scheduleMatches(schedule, filters, uidSet) {
  const query = filters.query.trim().toLowerCase();
  const text = `${schedule.titleCn}${schedule.titleOriginal}${schedule.director}${schedule.countryOrRegion}${schedule.cinemaName}${schedule.hall}${schedule.section}`.toLowerCase();
  if (query && !text.includes(query)) return false;
  if (filters.date !== "全部日期" && schedule.dateText !== filters.date) return false;
  if (filters.district !== "全部区域" && schedule.district !== filters.district) return false;
  if (filters.cinemaCode && filters.cinemaCode !== "all" && schedule.cinemaCode !== filters.cinemaCode) return false;
  if (filters.onlyWatchlist && !uidSet.has(schedule.scheduleUid)) return false;
  if (filters.timeRange !== "all") {
    const hour = Number(formatClock(schedule.startAt).slice(0, 2));
    if (filters.timeRange === "morning" && hour >= 12) return false;
    if (filters.timeRange === "afternoon" && (hour < 12 || hour >= 18)) return false;
    if (filters.timeRange === "evening" && hour < 18) return false;
  }
  return true;
}

function ScheduleTags({ schedule }) {
  const tags = [
    schedule.section && `单元 · ${schedule.section}`,
    schedule.countryOrRegion,
    `${schedule.durationMin}分钟`,
    ...schedule.formatTags,
    schedule.meeting ? "见面会" : "",
  ].filter(Boolean);
  return (
    <div className="flex flex-wrap gap-2">
      {tags.slice(0, 6).map((tag) => (
        <span key={tag} className="rounded-full border border-[#d8c8aa] bg-[#fff8e6] px-2.5 py-1 text-xs font-medium text-[#5f4a2f]">{tag}</span>
      ))}
    </div>
  );
}

function WatchButton({ scheduleUid, uidSet, toggle }) {
  const saved = uidSet.has(scheduleUid);
  return (
    <button
      onClick={() => toggle(scheduleUid)}
      className={clsx("inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition", saved ? "bg-[#123c3a] text-white" : "bg-[#9a3128] text-white hover:bg-[#81261f]")}
    >
      {saved ? <Check className="h-4 w-4" /> : <Heart className="h-4 w-4" />}
      {saved ? "已想看" : "想看"}
    </button>
  );
}

function projectCinemas(cinemas) {
  const withCoords = cinemas.filter((cinema) => Number.isFinite(cinema.lng) && Number.isFinite(cinema.lat));
  const minLng = Math.min(...withCoords.map((cinema) => cinema.lng));
  const maxLng = Math.max(...withCoords.map((cinema) => cinema.lng));
  const minLat = Math.min(...withCoords.map((cinema) => cinema.lat));
  const maxLat = Math.max(...withCoords.map((cinema) => cinema.lat));
  return cinemas.map((cinema, index) => {
    if (!Number.isFinite(cinema.lng) || !Number.isFinite(cinema.lat)) {
      return { ...cinema, x: 12 + (index % 8) * 10, y: 18 + Math.floor(index / 8) * 12 };
    }
    return {
      ...cinema,
      x: 8 + ((cinema.lng - minLng) / Math.max(0.01, maxLng - minLng)) * 84,
      y: 92 - (8 + ((cinema.lat - minLat) / Math.max(0.01, maxLat - minLat)) * 84),
    };
  });
}

function MapPage({ cinemas, schedules, filters, setFilters, dateOptions, districtOptions, cinemaOptions, selectedCinemaCode, setSelectedCinemaCode, uidSet, toggle, setActiveTab }) {
  const [mapZoom, setMapZoom] = useState(1);
  const amapConfig = useMemo(() => getAmapRuntimeConfig(), []);
  const amapContainerRef = useRef(null);
  const amapRef = useRef(null);
  const amapInstanceRef = useRef(null);
  const amapMarkersRef = useRef([]);
  const amapInitialViewAppliedRef = useRef(false);
  const selectedCinemaPanelRef = useRef(null);
  const previousSelectedCinemaCodeRef = useRef("");
  const [amapState, setAmapState] = useState({ status: amapConfig.enabled ? "loading" : "disabled", message: "" });
  const [amapZoom, setAmapZoom] = useState(AMAP_DEFAULT_ZOOM);
  const visibleCinemas = useMemo(() => {
    const filteredScheduleCodes = new Set(schedules.map((schedule) => schedule.cinemaCode));
    return projectCinemas(cinemas.filter((cinema) => filteredScheduleCodes.has(cinema.cinemaCode)));
  }, [cinemas, schedules]);
  const selectedCinema = cinemas.find((cinema) => cinema.cinemaCode === selectedCinemaCode) || visibleCinemas[0] || cinemas[0];
  const selectedSchedules = schedules.filter((schedule) => schedule.cinemaCode === selectedCinema?.cinemaCode);
  const mapZoomPercent = Math.round(mapZoom * 100);
  const changeMapZoom = (delta) => setMapZoom((current) => Math.min(2, Math.max(0.75, Math.round((current + delta) * 100) / 100)));
  const showAmap = amapConfig.enabled && amapState.status !== "error";
  const showStaticMap = !showAmap;
  const mapProviderLabel = showAmap ? "高德地图" : "本地地图";

  useEffect(() => {
    const currentCinemaCode = selectedCinema?.cinemaCode;
    if (!currentCinemaCode) return;
    if (!previousSelectedCinemaCodeRef.current) {
      previousSelectedCinemaCodeRef.current = currentCinemaCode;
      return;
    }
    if (previousSelectedCinemaCodeRef.current === currentCinemaCode) return;
    previousSelectedCinemaCodeRef.current = currentCinemaCode;
    if (filters.date !== "全部日期") return;

    const panel = selectedCinemaPanelRef.current;
    if (!panel) return;
    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    window.requestAnimationFrame(() => {
      panel.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
    });
  }, [filters.date, selectedCinema?.cinemaCode]);

  useEffect(() => {
    if (!amapConfig.enabled || !amapContainerRef.current) return undefined;
    let disposed = false;

    loadAmap(amapConfig)
      .then((AMap) => {
        if (disposed || !amapContainerRef.current) return;
        amapRef.current = AMap;
        const map = new AMap.Map(amapContainerRef.current, {
          center: AMAP_DEFAULT_CENTER,
          zoom: AMAP_DEFAULT_ZOOM,
          resizeEnable: true,
          viewMode: "2D",
        });
        amapInstanceRef.current = map;
        map.addControl(new AMap.Scale());
        map.addControl(new AMap.ToolBar());
        map.on("zoomchange", () => setAmapZoom(Number(map.getZoom().toFixed(1))));
        setAmapZoom(Number(map.getZoom().toFixed(1)));
        setAmapState({ status: "ready", message: "" });
      })
      .catch((error) => {
        if (!disposed) setAmapState({ status: "error", message: error?.message || "高德地图加载失败" });
      });

    return () => {
      disposed = true;
      amapMarkersRef.current.forEach((marker) => marker?.remove?.());
      amapMarkersRef.current = [];
      amapInitialViewAppliedRef.current = false;
      amapInstanceRef.current?.destroy?.();
      amapInstanceRef.current = null;
    };
  }, [amapConfig]);

  useEffect(() => {
    const AMap = amapRef.current;
    const map = amapInstanceRef.current;
    if (!AMap || !map || amapState.status !== "ready") return;

    amapMarkersRef.current.forEach((marker) => marker?.remove?.());
    const markers = visibleCinemas
      .filter((cinema) => Number.isFinite(cinema.lng) && Number.isFinite(cinema.lat))
      .map((cinema, index) => {
        const selected = cinema.cinemaCode === selectedCinema?.cinemaCode;
        const hasSaved = schedules.some((schedule) => schedule.cinemaCode === cinema.cinemaCode && uidSet.has(schedule.scheduleUid));
        const marker = new AMap.Marker({
          position: [cinema.lng, cinema.lat],
          title: cinema.name,
          anchor: "center",
          content: createAmapMarkerContent({ index: index + 1, selected, hasSaved }),
        });
        marker.on("click", () => setSelectedCinemaCode(cinema.cinemaCode));
        return marker;
      });
    if (markers.length) {
      map.add(markers);
      if (!amapInitialViewAppliedRef.current) {
        map.setZoomAndCenter(AMAP_DEFAULT_ZOOM, getAmapCinemaCenter(selectedCinema), false);
        setAmapZoom(AMAP_DEFAULT_ZOOM);
        amapInitialViewAppliedRef.current = true;
      }
    }
    amapMarkersRef.current = markers;
  }, [amapState.status, schedules, selectedCinema?.cinemaCode, setSelectedCinemaCode, uidSet, visibleCinemas]);

  const changeAmapZoom = (delta) => {
    const map = amapInstanceRef.current;
    if (!map) return;
    map.setZoom(Math.min(AMAP_MAX_ZOOM, Math.max(AMAP_MIN_ZOOM, Number(map.getZoom()) + delta)));
  };

  const resetAmapView = () => {
    const map = amapInstanceRef.current;
    if (!map) return;
    map.setZoomAndCenter(AMAP_DEFAULT_ZOOM, getAmapCinemaCenter(selectedCinema), false);
    setAmapZoom(AMAP_DEFAULT_ZOOM);
  };

  return (
    <div className="mx-auto grid max-w-7xl gap-5 px-4 py-4 sm:px-6 lg:h-[calc(100vh-92px)] lg:min-h-[620px] lg:grid-cols-[minmax(0,1fr)_420px] lg:overflow-hidden lg:px-8">
      <section className="space-y-4 lg:flex lg:min-h-0 lg:flex-col">
        <Filters filters={filters} setFilters={setFilters} dateOptions={dateOptions} districtOptions={districtOptions} cinemaOptions={cinemaOptions} />
        <div className="relative min-h-[560px] overflow-hidden rounded-lg border border-[#214d47] bg-[#d7e2d5] shadow-[0_18px_40px_rgba(18,60,58,0.22)] lg:min-h-0 lg:flex-1">
          {showAmap && <div ref={amapContainerRef} className="absolute inset-0 bg-[#d7e2d5]" aria-label="高德地图影院点位图" />}
          {showStaticMap && (
            <div className="absolute inset-0 overflow-auto bg-[#d7e2d5]" aria-label="上海影院地图缩放查看区">
              <div
                className="relative min-h-full min-w-full transition-[width,height] duration-300 ease-out"
                style={{ width: `${mapZoomPercent}%`, height: `${mapZoomPercent}%` }}
              >
                <img
                  className="absolute inset-0 h-full w-full select-none object-cover"
                  src={assetUrl("images/shanghai-map.svg")}
                  alt="上海影院分布地图底图"
                  draggable="false"
                />
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_52%_42%,rgba(255,255,255,0.26),transparent_38%),linear-gradient(180deg,rgba(255,255,255,0.18),rgba(18,60,58,0.08))]" />
                <div className="absolute inset-0" aria-label="影院点位图层">
                  {visibleCinemas.map((cinema, index) => {
                    const selected = cinema.cinemaCode === selectedCinema?.cinemaCode;
                    const hasSaved = schedules.some((schedule) => schedule.cinemaCode === cinema.cinemaCode && uidSet.has(schedule.scheduleUid));
                    return (
                      <button
                        key={cinema.cinemaCode}
                        onClick={() => setSelectedCinemaCode(cinema.cinemaCode)}
                        className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
                        style={{ left: `${cinema.x}%`, top: `${cinema.y}%` }}
                        aria-label={`选择影院：${cinema.name}`}
                      >
                        <div className={clsx("rounded-full bg-white p-2 shadow-lg ring-1 transition", selected ? "scale-110 ring-[#f2cf65]" : "ring-[#e7d7b8]")} title={cinema.name}>
                          <div className={clsx("flex h-11 w-11 items-center justify-center rounded-full text-sm font-semibold text-white", hasSaved ? "bg-[#c63d2b]" : selected ? "bg-[#1d6f63]" : "bg-[#2d6b80]")}>{index + 1}</div>
                        </div>
                        {(selected || hasSaved) && (
                          <div className={clsx("mt-2 w-32 rounded-md border bg-white/95 px-3 py-2 text-left shadow-lg", selected ? "border-[#c63d2b]" : "border-[#e7d7b8]")}>
                            <p className="truncate text-xs font-semibold text-[#241914]">{cinema.name}</p>
                            <p className="mt-0.5 text-xs text-[#6d5c48]">{cinema.scheduleCount || 0} 场</p>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
          {amapState.status === "loading" && (
            <div className="absolute inset-x-4 top-28 z-30 mx-auto max-w-xs rounded-lg border border-[#d8c8aa] bg-white/95 px-4 py-3 text-sm text-[#4f4030] shadow-lg">
              正在加载高德地图...
            </div>
          )}
          {amapState.status === "error" && (
            <div className="absolute inset-x-4 top-28 z-30 mx-auto max-w-sm rounded-lg border border-[#d9927f] bg-[#ffe5dc]/95 px-4 py-3 text-sm text-[#8d2f25] shadow-lg">
              高德地图加载失败，已切换到本地底图。{amapState.message ? `原因：${amapState.message}` : ""}
            </div>
          )}
          <div className="absolute left-5 top-5 z-30 max-w-[calc(100%-2.5rem)] rounded-lg border border-[#e7d7b8] bg-white/95 p-3 shadow-[6px_6px_0_rgba(13,39,38,0.35)] sm:max-w-xs">
            <p className="text-xs font-medium text-[#9a3128]">{mapProviderLabel}</p>
            <h2 className="mt-1 text-lg font-semibold text-[#241914]">点选影院，查看信息</h2>
            <p className="mt-1 text-sm leading-6 text-[#6d5c48]">{showAmap ? "地图用于定位影院；通勤时间来自预计算缓存，受路况、散场与排队影响，仅供规划参考。" : "本地底图用于定位影院；通勤时间来自预计算缓存，仅供规划参考。"}</p>
          </div>
          <div className="absolute bottom-4 right-4 z-30 flex max-w-[calc(100%-2rem)] items-center overflow-hidden rounded-lg border border-[#d8c8aa] bg-white/95 shadow-[0_12px_26px_rgba(36,25,20,0.18)]">
            <button onClick={() => showAmap ? changeAmapZoom(-1) : changeMapZoom(-0.25)} className="inline-flex h-11 w-11 items-center justify-center text-[#4f4030] transition hover:bg-[#f4efe5] disabled:opacity-40" aria-label="缩小地图" disabled={showAmap ? amapZoom <= AMAP_MIN_ZOOM : mapZoom <= 0.75}>
              <Minus className="h-4 w-4" />
            </button>
            {!showAmap && <span className="border-x border-[#e2d1ae] px-3 text-sm font-medium text-[#241914]" aria-live="polite">地图缩放 {mapZoomPercent}%</span>}
            <button onClick={() => showAmap ? changeAmapZoom(1) : changeMapZoom(0.25)} className={clsx("inline-flex h-11 w-11 items-center justify-center text-[#4f4030] transition hover:bg-[#f4efe5] disabled:opacity-40", showAmap && "border-l border-[#e2d1ae]")} aria-label="放大地图" disabled={showAmap ? amapZoom >= AMAP_MAX_ZOOM : mapZoom >= 2}>
              <Plus className="h-4 w-4" />
            </button>
            <button onClick={() => showAmap ? resetAmapView() : setMapZoom(1)} className="hidden h-11 w-11 items-center justify-center border-l border-[#e2d1ae] text-[#4f4030] transition hover:bg-[#f4efe5] sm:inline-flex" aria-label="重置地图缩放">
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
      <aside className="space-y-4 lg:min-h-0">
        <section ref={selectedCinemaPanelRef} aria-label="当前影院信息与片单" className="scroll-mt-24 rounded-lg border border-[#d8c8aa] bg-white p-5 shadow-[0_10px_24px_rgba(50,38,26,0.06)] lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:overflow-hidden">
          <div className="flex shrink-0 items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#9a3128]">当前影院</p>
              <h2 className="mt-1 text-xl font-semibold text-[#241914]">{selectedCinema?.name}</h2>
              <p className="mt-1 text-sm text-[#6d5c48]">{selectedCinema?.district} · {selectedCinema?.address}</p>
            </div>
            <span className="rounded-full bg-[#f2dd9b] px-3 py-1 text-xs font-medium text-[#5d4518]">{selectedSchedules.length} 场</span>
          </div>
          <div aria-label="当前影院排片列表" className="mt-5 space-y-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-2">
            {selectedSchedules.map((schedule) => (
              <article key={schedule.scheduleUid} className="rounded-lg border border-[#e2d1ae] bg-[#fffdf7] p-4">
                <p className="font-semibold text-[#241914]">{schedule.titleCn}</p>
                <p className="mt-1 text-sm text-[#6d5c48]">{formatFestivalDate(schedule.startAt)} {formatClock(schedule.startAt)}-{formatClock(schedule.endAt)} · {schedule.hall}</p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <WatchButton scheduleUid={schedule.scheduleUid} uidSet={uidSet} toggle={toggle} />
                  <button onClick={() => setActiveTab("list")} className="inline-flex min-h-10 items-center gap-2 rounded-md border border-[#c9b894] px-3 text-sm text-[#4f4030]">
                    <ListFilter className="h-4 w-4" />
                    片单
                  </button>
                </div>
              </article>
            ))}
            {!selectedSchedules.length && <p className="rounded-lg border border-dashed border-[#d8c8aa] p-4 text-sm text-[#6d5c48]">当前没有可展示的排片数据；影院地图信息仍可查看。</p>}
          </div>
        </section>
      </aside>
    </div>
  );
}

function ListPage({ schedules, filters, setFilters, dateOptions, districtOptions, cinemaOptions, uidSet, toggle }) {
  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-4 sm:px-6 lg:px-8">
      <div className="rounded-lg border border-[#d8c8aa] bg-white p-5 shadow-[0_10px_24px_rgba(50,38,26,0.06)]">
        <h2 className="text-xl font-semibold text-[#241914]">完整片单</h2>
        <p className="mt-1 text-sm text-[#6d5c48]">排片数据可用时可按影片、影院、日期、区域和时段筛选；当前没有排片时会显示空状态。</p>
      </div>
      <Filters filters={filters} setFilters={setFilters} dateOptions={dateOptions} districtOptions={districtOptions} cinemaOptions={cinemaOptions} />
      <div className="flex items-center justify-between px-1 text-sm text-[#6d5c48]">
        <span>共 {schedules.length} 个场次</span>
        <span>想看状态会同步到地图页和想看页</span>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {schedules.map((schedule) => (
          <article key={schedule.scheduleUid} className={clsx("min-w-0 overflow-hidden rounded-lg border bg-white p-4 shadow-[0_10px_24px_rgba(50,38,26,0.06)] transition", uidSet.has(schedule.scheduleUid) ? "border-[#9a3128] ring-2 ring-[#9a3128]/10" : "border-[#d8c8aa]")}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="break-all text-lg font-semibold leading-tight text-[#241914]" style={{ overflowWrap: "anywhere" }}>{schedule.titleCn}</h3>
                <p className="mt-1 truncate text-sm text-[#6d5c48]">{schedule.titleOriginal || "未提供英文片名"} · {schedule.director || "导演未填"}</p>
              </div>
              <span className="shrink-0 rounded-full bg-[#f2dd9b] px-2.5 py-1 text-xs font-medium text-[#5d4518]">{schedule.dateText}</span>
            </div>
            <div className="mt-4 grid gap-2 text-sm text-[#4f4030]">
              <div className="flex items-center gap-2"><Clock className="h-4 w-4 text-[#9a3128]" />{formatClock(schedule.startAt)}-{formatClock(schedule.endAt)} · {schedule.durationMin} 分钟</div>
              <div className="flex items-center gap-2"><MapPin className="h-4 w-4 text-[#1d6f63]" />{schedule.cinemaName} · {schedule.hall}</div>
            </div>
            <div className="mt-4"><ScheduleTags schedule={schedule} /></div>
            <div className="mt-4 border-t border-[#eadfc9] pt-3"><WatchButton scheduleUid={schedule.scheduleUid} uidSet={uidSet} toggle={toggle} /></div>
          </article>
        ))}
      </div>
      {!schedules.length && <p className="rounded-lg border border-dashed border-[#d8c8aa] bg-white p-8 text-center text-sm text-[#6d5c48]">当前没有可展示的排片数据。</p>}
    </div>
  );
}

function generateIcs(schedules) {
  const toIcsTime = (iso) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const events = schedules.map((schedule) => [
    "BEGIN:VEVENT",
    `UID:${schedule.scheduleUid}@siff-map`,
    `DTSTAMP:${toIcsTime(new Date().toISOString())}`,
    `DTSTART:${toIcsTime(schedule.startAt)}`,
    `DTEND:${toIcsTime(schedule.endAt)}`,
    `SUMMARY:${schedule.titleCn}`,
    `LOCATION:${schedule.cinemaName} ${schedule.hall}`,
    `DESCRIPTION:${schedule.section || ""} ${schedule.countryOrRegion || ""}`.trim(),
    "END:VEVENT",
  ].join("\r\n"));
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SIFF Map//CN", ...events, "END:VCALENDAR"].join("\r\n");
}

function downloadText(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function issueTone(type) {
  if (type === "TIME_OVERLAP") return "border-[#d9927f] bg-[#ffe5dc] text-[#8d2f25]";
  if (type === "TRANSFER_RISK" || type === "SAME_CINEMA_RISK") return "border-[#daa252] bg-[#fff1cf] text-[#7a4c13]";
  if (type === "TRANSIT_NO_SUBWAY") return "border-[#9ec2d1] bg-[#e9f5f8] text-[#245b70]";
  return "border-[#d5d1c8] bg-[#f5f2eb] text-[#5f5a52]";
}

function issueLabel(type) {
  const labels = {
    TIME_OVERLAP: "时间冲突",
    TRANSFER_RISK: "赶场风险",
    SAME_CINEMA_RISK: "换场过紧",
    MISSING_COMMUTE: "缺少通勤",
    TRANSIT_NO_SUBWAY: "非地铁方案",
    SCHEDULE_REMOVED: "场次变更",
  };
  return labels[type] || type;
}

function issueCardTone(issues) {
  if (issues.some((issue) => issue.type === "TIME_OVERLAP")) return "border-[#d9927f] ring-2 ring-[#d9927f]/25";
  if (issues.some((issue) => issue.type === "TRANSFER_RISK" || issue.type === "SAME_CINEMA_RISK")) return "border-[#daa252] ring-2 ring-[#daa252]/20";
  return "border-[#d8c8aa] ring-1 ring-[#d8c8aa]/70";
}

function formatGapText(gapMin) {
  if (gapMin < 0) return `与下一场重叠 ${Math.abs(gapMin)} 分钟`;
  return `下一场间隔 ${gapMin} 分钟`;
}

function CommuteReferenceNote({ allSchedules }) {
  return (
    <section className="rounded-lg border border-[#86b8a8] bg-[#e6f4ee] p-5 text-[#174f47] shadow-[0_10px_24px_rgba(50,38,26,0.06)]">
      <Info className="h-5 w-5" />
      <h3 className="mt-2 font-semibold">通勤时间仅供参考</h3>
      <p className="mt-2 text-sm leading-6">通勤数据来自发布前预计算缓存，缓存时间可能与实际路况、散场速度和安检排队不同。请至少预留 20 分钟进出影院和取票缓冲。</p>
      <p className="mt-2 text-sm leading-6">若某个通勤方式缺失，页面只提示缺失，不会在浏览器里实时请求高德路线服务。</p>
      <p className="mt-2 text-xs text-[#427465]">总排片 {allSchedules.length} 场。</p>
    </section>
  );
}

function WatchlistPage({ watchlist, schedulesByUid, allSchedules, commuteMatrix, cinemasByCode }) {
  const selectedSchedules = watchlist.scheduleUids.map((uid) => schedulesByUid[uid]).filter(Boolean).sort((a, b) => new Date(a.startAt) - new Date(b.startAt));
  const issues = detectWatchlistIssues({
    scheduleUids: watchlist.scheduleUids,
    schedulesByUid,
    commuteMatrix,
    mode: watchlist.preferredCommuteMode,
  });
  const issueMap = issuesByScheduleUid(issues);
  const selectedCinemaCount = new Set(selectedSchedules.map((schedule) => schedule.cinemaCode)).size;
  const textExport = selectedSchedules.map((schedule) => `${formatFestivalDate(schedule.startAt)} ${formatClock(schedule.startAt)}-${formatClock(schedule.endAt)} ${schedule.titleCn}｜${schedule.cinemaName} ${schedule.hall}`).join("\n");

  return (
    <div className="mx-auto grid max-w-7xl gap-5 px-4 py-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_390px] lg:px-8">
      <section className="space-y-4">
        <div className="rounded-lg border border-[#d8c8aa] bg-white p-5 shadow-[0_10px_24px_rgba(50,38,26,0.06)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-[#241914]">我的想看</h2>
              <p className="mt-1 text-sm text-[#6d5c48]">仅保存在当前浏览器本地，不需要登录，也不会同步到其他设备。切换通勤方式后会按缓存数据重新估算赶场风险，结果仅供规划参考。</p>
            </div>
            <ModeToggle mode={watchlist.preferredCommuteMode} setMode={watchlist.setPreferredCommuteMode} />
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-[#e2d1ae] bg-[#f8f4ea] p-4"><p className="text-xs text-[#6d5c48]">已加入</p><p className="mt-1 text-2xl font-semibold">{selectedSchedules.length}</p></div>
            <div className="rounded-lg border border-[#e6b7a8] bg-[#ffe5dc] p-4"><p className="text-xs text-[#7f4b41]">风险提示</p><p className="mt-1 text-2xl font-semibold text-[#8d2f25]">{issues.length}</p></div>
            <div className="rounded-lg border border-[#b8d5c9] bg-[#e6f4ee] p-4"><p className="text-xs text-[#426b5c]">影院数量</p><p className="mt-1 text-2xl font-semibold text-[#174f47]">{selectedCinemaCount}</p></div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button disabled={!selectedSchedules.length} onClick={() => downloadText("siff-watchlist.ics", generateIcs(selectedSchedules), "text/calendar;charset=utf-8")} className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#123c3a] px-4 text-sm font-medium text-white disabled:opacity-50"><Download className="h-4 w-4" />导出日历</button>
            <button disabled={!selectedSchedules.length} onClick={() => navigator.clipboard?.writeText(textExport)} className="inline-flex min-h-10 items-center gap-2 rounded-md border border-[#c9b894] bg-[#fffdf7] px-4 text-sm font-medium text-[#4f4030] disabled:opacity-50"><Copy className="h-4 w-4" />复制行程</button>
          </div>
        </div>
        <div className="space-y-4">
          {selectedSchedules.map((schedule, index) => {
            const next = selectedSchedules[index + 1];
            const commute = next ? findCommute(commuteMatrix, schedule.cinemaCode, next.cinemaCode, watchlist.preferredCommuteMode) : null;
            const scheduleIssues = issueMap[schedule.scheduleUid] || [];
            return (
              <article key={schedule.scheduleUid} className={clsx("rounded-lg border bg-white p-4 shadow-[0_10px_24px_rgba(50,38,26,0.06)]", scheduleIssues.length ? issueCardTone(scheduleIssues) : "border-[#d8c8aa]")}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[#9a3128]">第 {index + 1} 场</p>
                    <h3 className="mt-1 break-all text-lg font-semibold text-[#241914]" style={{ overflowWrap: "anywhere" }}>{schedule.titleCn}</h3>
                    <p className="mt-1 text-sm text-[#6d5c48]">{formatFestivalDate(schedule.startAt)} {formatClock(schedule.startAt)}-{formatClock(schedule.endAt)} · {schedule.cinemaName}</p>
                  </div>
                  <button onClick={() => watchlist.remove(schedule.scheduleUid)} className="rounded-md border border-[#d8c8aa] p-2 text-[#6d5c48] hover:text-[#9a3128]" aria-label="取消想看"><Trash2 className="h-4 w-4" /></button>
                </div>
                <div className="mt-3"><ScheduleTags schedule={schedule} /></div>
                {scheduleIssues.length > 0 && (
                  <div className="mt-3 rounded-md border border-[#eadfc9] bg-[#fffaf0] p-3" aria-label={`${schedule.titleCn} 冲突提醒`}>
                    <div className="flex flex-wrap gap-2">
                      {scheduleIssues.map((issue, issueIndex) => (
                        <span key={`${issue.type}-${issueIndex}`} className={clsx("rounded-full border px-2.5 py-1 text-xs font-semibold", issueTone(issue.type))}>{issueLabel(issue.type)}</span>
                      ))}
                    </div>
                    <div className="mt-2 space-y-1 text-sm text-[#5f554b]">
                      {scheduleIssues.slice(0, 3).map((issue, issueIndex) => (
                        <p key={`${issue.type}-message-${issueIndex}`}>
                          {issue.message}
                          {Number.isFinite(issue.availableGapMin) ? `：可用 ${issue.availableGapMin} 分钟，需要 ${issue.requiredGapMin} 分钟` : ""}
                        </p>
                      ))}
                    </div>
                  </div>
                )}
                {next && (
                  <p className="mt-3 rounded-md bg-[#f7f4ef] px-3 py-2 text-sm text-[#5f554b]">
                    {formatGapText(minutesBetween(schedule.endAt, next.startAt))}
                    {commute ? `｜参考通勤 ${Math.ceil(commute.durationS / 60)} 分钟` : "｜暂无该方式通勤数据"}
                    {cinemasByCode[next.cinemaCode]?.name ? `｜前往 ${cinemasByCode[next.cinemaCode].name}` : ""}
                  </p>
                )}
              </article>
            );
          })}
          {!selectedSchedules.length && <p className="rounded-lg border border-dashed border-[#d8c8aa] bg-white p-8 text-center text-sm text-[#6d5c48]">还没有加入想看的场次。去片单页点击“想看”开始安排行程。</p>}
        </div>
      </section>
      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <section className="rounded-lg border border-[#d8c8aa] bg-white p-5 shadow-[0_10px_24px_rgba(50,38,26,0.06)]">
          <div className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-[#9a3128]" /><h3 className="font-semibold text-[#241914]">冲突与赶场提示</h3></div>
          <div className="mt-4 space-y-2">
            {issues.map((issue, index) => (
              <div key={`${issue.type}-${index}`} className={clsx("rounded-lg border p-3 text-sm", issueTone(issue.type))}>
                <p className="font-medium">{issueLabel(issue.type)}</p>
                <p className="mt-1">{issue.message}</p>
                {Number.isFinite(issue.availableGapMin) && <p className="mt-1">可用 {issue.availableGapMin} 分钟，需要 {issue.requiredGapMin} 分钟。</p>}
              </div>
            ))}
            {!issues.length && <p className="rounded-lg border border-[#b8d5c9] bg-[#e6f4ee] p-3 text-sm text-[#174f47]">当前想看清单未发现明显时间或通勤风险。</p>}
          </div>
        </section>
        <CommuteReferenceNote allSchedules={allSchedules} />
      </aside>
    </div>
  );
}

function Footer({ meta }) {
  const [modal, setModal] = useState(null);
  const imagePath = modal === "xiaohongshu" ? siteConfig.xiaohongshuImagePath : siteConfig.wechatQrImagePath;
  return (
    <footer className="border-t border-[#d8c8aa] bg-[#123c3a] pb-24 text-white md:pb-0">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 text-sm sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div>
          <p className="font-medium text-[#f2cf65]">{siteConfig.name}｜数据更新时间：{meta?.generatedAt ? formatShanghaiDate(meta.generatedAt) : siteConfig.updatedFallback}</p>
          <p className="mt-1 max-w-3xl text-[#c8ddd8]">{siteConfig.disclaimer}</p>
          <a href={siteConfig.homepageUrl} className="mt-2 inline-flex min-h-11 items-center text-[#f2cf65] underline underline-offset-4 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f2cf65]">← 返回个人主页</a>
        </div>
        <div className="flex flex-wrap gap-3">
          <button onClick={() => setModal("xiaohongshu")} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[#e4c66c] px-4 py-2 font-medium transition hover:bg-[#e4c66c] hover:text-[#241914]"><QrCode className="h-4 w-4" />小红书</button>
          <button onClick={() => setModal("wechat")} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[#e4c66c] px-4 py-2 font-medium transition hover:bg-[#e4c66c] hover:text-[#241914]"><QrCode className="h-4 w-4" />微信公众号</button>
        </div>
      </div>
      {modal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4">
          <div className="relative w-full max-w-sm rounded-lg bg-white p-5 text-[#241914] shadow-2xl">
            <button onClick={() => setModal(null)} className="absolute right-3 top-3 rounded-md p-2 text-[#6d5c48] hover:bg-[#f4efe5]" aria-label="关闭"><X className="h-4 w-4" /></button>
            <h3 className="text-lg font-semibold">{modal === "xiaohongshu" ? "小红书" : "微信公众号"}</h3>
            <p className="mt-1 text-sm text-[#6d5c48]">扫码或长按图片查看联系方式。</p>
            <img className="mt-4 max-h-[70vh] w-full rounded-md border border-[#d8c8aa] object-contain" src={assetUrl(imagePath)} alt={modal === "xiaohongshu" ? "小红书联系方式" : "公众号二维码"} />
          </div>
        </div>
      )}
    </footer>
  );
}

export default function App() {
  const dataset = useDataset();
  const watchlist = useWatchlist();
  const [activeTab, setActiveTab] = useState("map");
  const [selectedCinemaCode, setSelectedCinemaCode] = useState("");
  const [filters, setFilters] = useState({ query: "", date: "全部日期", district: "全部区域", cinemaCode: "all", timeRange: "all", onlyWatchlist: false });

  useEffect(() => {
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: "auto" }));
  }, [activeTab]);

  const data = dataset.data;
  const schedulesByUid = useMemo(() => Object.fromEntries((data?.schedules || []).map((schedule) => [schedule.scheduleUid, schedule])), [data]);
  const cinemasByCode = useMemo(() => Object.fromEntries((data?.cinemas || []).map((cinema) => [cinema.cinemaCode, cinema])), [data]);
  const dateOptions = useMemo(() => [...new Set((data?.schedules || []).map((schedule) => schedule.dateText).filter(Boolean))], [data]);
  const districtOptions = useMemo(() => [...new Set((data?.cinemas || []).map((cinema) => cinema.district).filter(Boolean))], [data]);
  const cinemaOptions = useMemo(() => {
    const scheduledCinemaCodes = new Set((data?.schedules || []).map((schedule) => schedule.cinemaCode));
    return (data?.cinemas || [])
      .filter((cinema) => scheduledCinemaCodes.has(cinema.cinemaCode))
      .map((cinema) => ({ cinemaCode: cinema.cinemaCode, name: cinema.name }))
      .sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));
  }, [data]);
  const filteredSchedules = useMemo(() => (data?.schedules || []).filter((schedule) => scheduleMatches(schedule, filters, watchlist.uidSet)), [data, filters, watchlist.uidSet]);
  const visibleCinemas = useMemo(() => {
    return buildVisibleCinemas(data?.cinemas || [], filteredSchedules);
  }, [data, filteredSchedules]);

  useEffect(() => {
    if (!selectedCinemaCode && visibleCinemas[0]) setSelectedCinemaCode(visibleCinemas[0].cinemaCode);
  }, [selectedCinemaCode, visibleCinemas]);

  if (dataset.status === "loading") {
    return <main className="flex min-h-screen items-center justify-center bg-[#edf1ed] text-[#123c3a]">正在加载上影节地图数据...</main>;
  }

  if (dataset.status === "error") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#edf1ed] p-4 text-[#241914]">
        <section className="max-w-lg rounded-lg border border-[#d8c8aa] bg-white p-6 shadow-xl">
          <h1 className="text-xl font-semibold">数据暂时无法加载</h1>
          <p className="mt-3 text-sm leading-6 text-[#6d5c48]">当前页面没有读取到完整的静态数据，请稍后刷新页面或返回项目主页查看说明。</p>
          <p className="mt-2 text-xs text-[#9a3128]">{dataset.error?.message}</p>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#edf1ed] text-[#241914]" style={{ backgroundImage: "linear-gradient(90deg, rgb(18 60 58 / 0.035) 1px, transparent 1px), linear-gradient(0deg, rgb(18 60 58 / 0.035) 1px, transparent 1px)", backgroundSize: "28px 28px" }}>
      <Header activeTab={activeTab} setActiveTab={setActiveTab} meta={data.meta} />
      {activeTab === "map" && (
        <MapPage
          cinemas={visibleCinemas}
          schedules={filteredSchedules}
          filters={filters}
          setFilters={setFilters}
          dateOptions={dateOptions}
          districtOptions={districtOptions}
          cinemaOptions={cinemaOptions}
          selectedCinemaCode={selectedCinemaCode}
          setSelectedCinemaCode={setSelectedCinemaCode}
          uidSet={watchlist.uidSet}
          toggle={watchlist.toggle}
          setActiveTab={setActiveTab}
        />
      )}
      {activeTab === "list" && <ListPage schedules={filteredSchedules} filters={filters} setFilters={setFilters} dateOptions={dateOptions} districtOptions={districtOptions} cinemaOptions={cinemaOptions} uidSet={watchlist.uidSet} toggle={watchlist.toggle} />}
      {activeTab === "watchlist" && <WatchlistPage watchlist={watchlist} schedulesByUid={schedulesByUid} allSchedules={data.schedules} commuteMatrix={data.commuteMatrix || []} cinemasByCode={cinemasByCode} />}
      <Footer meta={data.meta} />
      <BottomTabs activeTab={activeTab} setActiveTab={setActiveTab} />
    </main>
  );
}
