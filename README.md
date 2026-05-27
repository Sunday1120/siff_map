# 上影节观影地图

这是一个面向 GitHub Pages 静态发布的上影节观影辅助工具。前端读取构建期生成的静态 JSON，支持影院地图、排片筛选、想看清单、通勤风险提示、日历导出，以及小红书/公众号图片入口。

## 目录

- 前端项目：`preview/`
- 排片 Excel：`第27届上海国际电影节排片表.xlsx`
- 基础影院列表：`影院地址.jsonl`
- 高德 Web 服务 Key：`高德api.txt`（只供本地脚本读取，不会打包到前端）
- 联系方式图片：`小红书.jpg`、`公众号.png`

## 本地运行

请在 D 盘项目目录内安装和运行依赖，不要把依赖装到 C 盘。

```powershell
cd D:\coding\siff_map\preview
npm install
npm run import:excel
npm run precompute:commute
npm run validate:data
npm run dev
```

浏览器打开 Vite 输出的本地地址，通常是 `http://127.0.0.1:5173/`。

## 数据更新流程

```powershell
cd D:\coding\siff_map\preview
npm run import:excel
npm run precompute:commute
npm run validate:data
npm run build
```

`import:excel` 会生成：

- `preview/public/data/cinemas.json`
- `preview/public/data/films.json`
- `preview/public/data/schedules.json`
- `preview/public/data/commute-matrix.json`
- `preview/public/data/dataset-meta.json`
- `preview/public/data/import-report.json`

当前 Excel 导入结果为 1443 场排片、353 部影片、43 家有排片影院。`import-report.json` 中保留了 5 家从 Excel 地址推断的新影院和 5 条获奖影片占位场次的估算片长 warning。

## 高德 API 使用

默认 `npm run precompute:commute` 使用 mock，不消耗高德额度。真实请求只在本地或 CI 后台脚本中执行，前端不会直连 `restapi.amap.com`。

地图页支持调用高德地图 JSAPI 2.0 展示真实地图底图和影院点位。该能力只用于地图展示，不用于地理编码或路线规划。未配置前端 JSAPI Key 时，页面会自动降级为本地 SVG 地图底图。

本地启用高德地图展示时，在 `preview/.env.local` 写入：

```powershell
VITE_AMAP_JS_KEY=你的高德 Web 端 JSAPI Key
VITE_AMAP_SECURITY_CODE=你的高德 JSAPI 安全密钥
```

`VITE_AMAP_JS_KEY` 和 `VITE_AMAP_SECURITY_CODE` 会进入浏览器前端产物，请使用高德平台中面向 Web 端 JSAPI 的 Key，并配置域名白名单或对应安全方案。`高德api.txt` 中的 Web 服务 Key 仍只供本地脚本读取，不写入前端。

刷新真实影院坐标：

```powershell
npm run precompute:commute -- --real --geocode-only --refresh-geocode --throttle-ms 700
```

真实驾车通勤建议在工作日 10:00-16:00 之间执行，以便更接近工作时间道路情况：

```powershell
npm run precompute:commute -- --real --modes DRIVING --replace-mock --throttle-ms 1200
```

公共交通和骑行全量真实矩阵请求量较大，脚本默认会拦截大批量真实请求。建议分批执行，每批只替换一部分 mock 数据，并通过 `--throttle-ms` 控制请求间隔：

```powershell
npm run precompute:commute -- --real --modes TRANSIT_SUBWAY --replace-mock --max-pairs 300 --throttle-ms 1200
npm run precompute:commute -- --real --modes BICYCLING --replace-mock --max-pairs 300 --throttle-ms 1200
```

`--replace-mock` 只会请求仍为 mock 的影院组合，已有真实高德结果不会重复消耗额度。脚本会在每次请求或批量请求后写入 `commute-matrix.json`，即使遇到限额或网络错误，也能保留已经完成的部分。明确确认大批量时才使用 `--allow-large-run`。

如果本机通过代理访问外网，请保留 `HTTP_PROXY` / `HTTPS_PROXY` 环境变量。通勤脚本会显式使用这些代理变量访问高德 Web 服务，避免 Node 默认 `fetch` 不走系统代理导致连接到 TUN 地址超时。

## 测试

```powershell
cd D:\coding\siff_map\preview
npm test
npm run validate:data
npm run build
python C:\Users\zhout\.codex\skills\webapp-testing\scripts\with_server.py --server "npm run dev -- --port 5173" --port 5173 --timeout 60 -- cmd /c npm run e2e
```

端到端测试会覆盖地图、片单搜索、加入想看、想看页、联系方式弹窗和移动端片单页，并更新 `preview/screenshot-desktop.png` 与 `preview/screenshot-mobile.png`。

## 发布

仓库包含 `.github/workflows/pages.yml`。推送到 `main` 后，GitHub Actions 会安装依赖、导入 Excel、生成 mock 通勤矩阵、校验数据、构建 Vite 静态产物，并发布 `preview/dist`。
