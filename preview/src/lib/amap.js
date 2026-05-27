export const AMAP_JS_LOADER_URL = "https://webapi.amap.com/loader.js";
export const AMAP_JS_PLUGINS = Object.freeze(["AMap.Scale", "AMap.ToolBar"]);

let amapLoaderPromise = null;

function cleanEnvValue(value) {
  return String(value ?? "").trim();
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function getAmapRuntimeConfig(env = import.meta.env) {
  const key = cleanEnvValue(env?.VITE_AMAP_JS_KEY);
  if (!key) return { enabled: false };
  const securityJsCode = cleanEnvValue(env?.VITE_AMAP_SECURITY_CODE);
  return {
    enabled: true,
    key,
    securityJsCode,
    version: "2.0",
    plugins: AMAP_JS_PLUGINS,
  };
}

export function createAmapMarkerContent({ index, selected, hasSaved }) {
  const className = [
    "amap-cinema-marker",
    selected ? "amap-cinema-marker--selected" : "",
    hasSaved ? "amap-cinema-marker--saved" : "",
  ].filter(Boolean).join(" ");
  return `<div class="${className}">${escapeHtml(index)}</div>`;
}

function ensureAmapLoaderScript() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error("高德地图只能在浏览器环境加载"));
  }
  if (window.AMapLoader?.load) return Promise.resolve(window.AMapLoader);
  if (amapLoaderPromise) return amapLoaderPromise;

  amapLoaderPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = AMAP_JS_LOADER_URL;
    script.async = true;
    script.onload = () => {
      if (window.AMapLoader?.load) {
        resolve(window.AMapLoader);
      } else {
        reject(new Error("高德地图 Loader 加载完成但未暴露 AMapLoader"));
      }
    };
    script.onerror = () => reject(new Error("高德地图 Loader 加载失败"));
    document.head.appendChild(script);
  });

  return amapLoaderPromise;
}

export async function loadAmap(config) {
  if (!config?.enabled) throw new Error("未配置高德 JS API Key");
  if (config.securityJsCode) {
    window._AMapSecurityConfig = {
      ...(window._AMapSecurityConfig || {}),
      securityJsCode: config.securityJsCode,
    };
  }
  const loader = await ensureAmapLoaderScript();
  return loader.load({
    key: config.key,
    version: config.version,
    plugins: config.plugins,
  });
}
