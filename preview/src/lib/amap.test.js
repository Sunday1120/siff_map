import { describe, expect, it } from "vitest";
import { AMAP_JS_PLUGINS, createAmapMarkerContent, getAmapRuntimeConfig } from "./amap.js";

describe("高德地图前端配置", () => {
  it("缺少前端 JS Key 时禁用高德地图并保留静态降级", () => {
    expect(getAmapRuntimeConfig({}).enabled).toBe(false);
    expect(getAmapRuntimeConfig({ VITE_AMAP_JS_KEY: "" }).enabled).toBe(false);
  });

  it("读取 Vite 环境变量作为高德 JSAPI 2.0 配置", () => {
    const config = getAmapRuntimeConfig({
      VITE_AMAP_JS_KEY: "public-js-key",
      VITE_AMAP_SECURITY_CODE: "security-code",
    });

    expect(config).toEqual({
      enabled: true,
      key: "public-js-key",
      securityJsCode: "security-code",
      version: "2.0",
      plugins: AMAP_JS_PLUGINS,
    });
  });

  it("生成可被高德 Marker 使用的影院点位 HTML", () => {
    const html = createAmapMarkerContent({ index: 3, selected: true, hasSaved: false });

    expect(html).toContain("amap-cinema-marker");
    expect(html).toContain("amap-cinema-marker--selected");
    expect(html).toContain(">3<");
  });
});
