# 上影节 Excel 片单地图可视化工具：Codex 开发约束文档

> 目标：把“上影节 Excel 片单 + 上海影院地图 + 想看清单 + 时间/通勤冲突检测”做成一个可部署的 Web 工具。本文档用于直接交给 Codex 约束开发范围、技术选型、数据结构、接口、验收标准与禁止事项。
>
> 本版新增强制要求：高德 API 安全使用规范、前台/后台调用边界、后台预计算策略、地铁/公共交通与骑行通勤模式、Excel 最终版替换发布流程、GitHub Pages 静态发布方案、底部小红书/公众号入口。

---

## 0. Codex 执行总原则

1. **优先实现可用 MVP，不做泛化过度设计。** 先保证 Excel 导入、地图筛选、列表标记、想看管理、冲突提示、影院间通勤预计算闭环可用。
2. **中国用户场景优先。** 地图默认使用高德地图；不要默认使用 Google Maps、Mapbox 等在中国大陆访问不稳定或成本不确定的服务。
3. **后台上传 Excel 后应能直接发布或替换发布。** 最终片单拿到后，管理员只需在后台上传 Excel，系统完成解析、校验、入库、激活版本和前台展示更新。
4. **影院基础数据和排片数据解耦。** 影院列表可以先维护并提前完成影院间通勤时间预计算；最终片单更新时，除非影院变化，否则无需重新计算全部通勤矩阵。
5. **最终产品前台只允许直接调用高德地图展示能力。** 用户访问 `/map` 时可以加载高德 JS API 显示地图、影院点位和弹窗；前台浏览器代码不得直接请求 `restapi.amap.com` 或任何高德 Web 服务接口。
6. **所有高德 Web 服务 API 只允许在服务端、后台任务或管理后台中调用。** 地理编码、距离测量、驾车路径规划、骑行路径规划、公交/地铁路径规划均由服务端调用，并将结果写入数据库缓存。
7. **前台行程页不得实时补调高德 Web 服务。** `/watchlist` 只读取本系统 API 返回的缓存通勤矩阵；如果缓存缺失，显示“暂无该方式通勤数据”，不得由浏览器端临时请求高德接口。
8. **不要把高德 Web 服务 Key 暴露到前端。** 路线规划、距离测量、地理编码等 Web 服务请求必须从服务端发起。前端只可使用高德 JS API 所需的前端 Key，并按安全密钥机制处理。
9. **通勤模式必须覆盖地铁/公共交通与骑行。** MVP 至少支持 `DRIVING`、`TRANSIT_SUBWAY`、`BICYCLING` 三种模式；`WALKING` 可作为近距离或同商圈增强模式。前台必须允许用户切换通勤方式。
10. **所有时间处理必须稳定。** 上海国际电影节默认时区为 `Asia/Shanghai`。数据库保存 ISO 时间或 UTC 时间时，前后端展示必须统一转换为北京时间。
11. **所有用户可见文案使用中文。** 管理后台和前台页面均使用中文标签、中文错误提示。
12. **不要承诺实时导航。** 本工具只做排片管理、时间冲突提示和通勤时间估算；不得实现或文案暗示“实时导航”“保证赶上”。
13. **默认发布模式采用 GitHub Pages 静态站点。** 为满足网友直接访问，MVP 应优先实现为可静态导出的前台站点；后台上传 Excel 功能在 GitHub Pages 模式下应替换为“本地/CI 构建期导入 Excel → 生成静态 JSON → 发布”的流程。
14. **底部必须保留作者入口。** 所有前台页面底部展示“小红书”和“公众号”入口，链接内容通过站点配置文件维护，不写死在组件中。

---

## 1. 方案审阅结论与修正点

上一版方案方向正确，但不够适合直接给 Codex 开发，主要问题如下：

### 1.1 需要固定技术栈

原方案列出 React/Vue、Node/Python、PostgreSQL/MySQL 等多个选项。对 Codex 来说会造成实现路径发散。本项目默认采用：

- **框架**：Next.js + TypeScript
- **数据库 ORM**：Prisma
- **本地/MVP 数据库**：SQLite
- **生产数据库兼容**：PostgreSQL，通过 `DATABASE_URL` 切换
- **Excel 解析**：`xlsx` 或 `exceljs`，优先选一个并封装为服务端 import module
- **地图**：高德地图 JS API，建议用 `@amap/amap-jsapi-loader`
- **UI**：可用 Tailwind CSS + shadcn/ui，或现有项目中的组件体系；不要混用多个 UI 库

如现有仓库已有明确技术栈，Codex 可以沿用现有栈，但不得改变本文档定义的功能边界、数据模型和验收标准。

### 1.2 Excel 上传需要版本化，而不是直接覆盖

必须实现“上传 → 校验 → 生成草稿版本 → 预览导入摘要 → 发布激活”的流程。管理员可选择：

- 直接发布：上传后校验通过即激活；
- 草稿发布：先预览，确认后再激活。

任何一次新 Excel 发布都应该生成新的 `DatasetVersion`，而不是不可追踪地覆盖旧数据。

### 1.3 想看清单不能依赖数据库自增 ID

如果最终 Excel 替换后数据库自增 ID 变化，用户本地已标记的想看记录会失效。因此前端想看清单必须使用稳定的 `scheduleUid`，而不是数据库自增 `schedule.id`。

`scheduleUid` 必须由排片关键字段确定性生成，例如：

```ts
scheduleUid = sha1([
  normalize(filmTitleCn || filmTitleOriginal),
  normalize(cinemaName),
  startAtISOInAsiaShanghai,
  normalize(hall || ''),
  normalize(version || '')
].join('|'))
```

若新片单替换后某个 `scheduleUid` 不再存在，想看页面应显示“该场次可能已取消或变更”，不要静默删除。

### 1.4 通勤时间应预计算并缓存

不应在每个用户打开行程管理页面时实时调用高德接口。应在后台对影院间通勤时间进行预计算，写入 `CommuteMatrix`。前台只读取缓存。

### 1.5 高德 API 使用边界需要写进开发约束

本项目必须把高德 API 使用规则写成硬约束，而不是开发者自行判断。

#### 1.5.1 API 分工

本项目必须明确区分“用户前台直接调用”和“后台/服务端调用”。

| 使用阶段 | 允许调用高德能力 | 是否由浏览器直接调用 | 说明 |
|---|---|---:|---|
| 用户前台地图页 | 高德 JS API 地图展示能力 | 是 | 仅用于底图、影院点位、弹窗、缩放、筛选联动。 |
| 用户前台排片/想看页 | 无高德 Web 服务调用 | 否 | 只调用本系统后端 API，读取排片和缓存通勤数据。 |
| 管理后台导入影院 | 地理编码、POI 查询 | 否 | 只在服务端执行；影院坐标确认后持久化。 |
| 后台通勤预计算 | 距离测量、驾车路径、骑行路径、公交/地铁路径 | 否 | 结果写入 `CommuteMatrix`，前台只读缓存。 |
| 可选“站内地图查看” | 高德 JS API 地图展示能力 + 缓存路线摘要或服务端返回的路线详情 | JS API 可由浏览器加载；Web 服务不得由浏览器直接调用 | MVP 不实现详细路线；若后续实现，必须在站内地图组件内展示，不提供外部地图入口，不在浏览器暴露 Web 服务 Key。 |

硬约束：

- **前端地图展示**：使用高德 JS API，仅负责站内底图、影院点位、弹窗和地图交互；涉及地图查看的页面不提供外部地图入口。
- **服务端 Web 服务**：地理编码、距离测量、路径规划、公共交通/地铁路线、骑行路线均由服务端调用。
- **前台通勤判断**：必须读取数据库缓存的 `CommuteMatrix`，不在用户浏览页面时直接调用高德 Web 服务。
- **后台预计算**：影院列表确定后，由后台任务批量计算影院间通勤矩阵。
- **缺失数据降级**：如果 `CommuteMatrix` 中没有对应通勤方式的数据，前台显示 `MISSING_COMMUTE` 或“暂无该方式通勤数据”，不得由浏览器端补调高德 Web 服务。

#### 1.5.2 Key 与安全密钥

- JS API Key 与 Web 服务 API Key 必须分开。
- `AMAP_WEB_SERVICE_KEY` 只能存在于服务端环境变量中。
- 生产环境不得在浏览器 bundle、HTML、public config 或日志中暴露 `AMAP_WEB_SERVICE_KEY`、`AMAP_SECURITY_JS_CODE`。
- 若使用高德 JS API 安全密钥，生产环境应通过代理服务加载，避免明文暴露安全密钥。
- 必须提供 `.env.example`，但不得提交真实 Key。

#### 1.5.3 通勤模式定义

本项目统一使用以下枚举：

```ts
type CommuteMode =
  | 'DRIVING'          // 驾车，后台批量预计算优先
  | 'TRANSIT_SUBWAY'   // 地铁/公共交通，以上海地铁为主，但技术上使用高德公交综合路线
  | 'BICYCLING'        // 骑行
  | 'WALKING'          // 步行，可选增强
  | 'STRAIGHT_LINE';   // 直线距离，仅用于粗筛，不用于赶场风险最终判断
```

注意：

- 高德“公交路径规划”是公共交通综合方案，包含公交、地铁、火车等；本项目 UI 可显示“地铁/公共交通”。
- 若产品文案必须写“地铁”，实现上必须尽量优先选择包含地铁段的路线；如果返回方案不含地铁段，则显示“公共交通方案”或“暂无纯地铁方案”，不要误导用户。
- 骑行通勤使用高德骑行路线规划，不得用直线距离替代。
- `STRAIGHT_LINE` 仅用于地图附近筛选或 fallback，不参与通勤是否足够的正式判断。

#### 1.5.4 距离测量与路径规划的边界

- 高德距离测量 `/v3/distance` 适合批量计算多个 `origins` 到一个 `destination`，可用于驾车矩阵预计算。
- 高德路径规划接口适合计算单个起终点的详细路线，适用于后台预计算地铁/公共交通、骑行路线，或由服务端为站内地图详情提供数据；浏览器不得因用户点击而直连高德 Web 服务。
- 同一对影院、同一通勤模式的结果必须缓存；不得在每次页面刷新时重复调用高德。
- 由于道路、算法和路况变化，同一对起终点在不同时间返回结果可能不同。所有展示文案必须使用“预计”“建议预留”，不得写“准确耗时”。

---

## 2. MVP 范围

### 2.1 必须实现

1. 管理后台上传 Excel 片单。
2. 服务端解析 Excel，校验必需字段，生成或替换当前排片数据版本。
3. 支持维护影院基础信息，包括影院名称、地址、行政区、经纬度、别名。
4. 支持在最终片单前先导入影院列表，并提前计算影院间通勤时间。
5. 前台地图页面：展示影院点位，支持筛选，点击影院查看该影院排片并标记想看。
6. 前台列表页面：支持按影片、影院、日期、行政区筛选排片，并快速标记想看。
7. 前台想看页面：展示用户想看清单，检测时间重叠和通勤不足。
8. 想看页必须支持切换通勤方式：驾车、地铁/公共交通、骑行；步行可作为增强。
9. 想看清单保存在浏览器 `localStorage`，以 `scheduleUid` 为主键。
10. 通勤矩阵从数据库读取，后台可按出行方式重新生成。
11. 提供 `.ics` 日历导出或至少提供可复制的行程文本导出；若时间不足，优先实现 `.ics`。

### 2.2 暂不实现

1. 不实现购票、抢票、支付、票务库存。
2. 不实现用户登录和云端同步，除非已有认证系统。
3. MVP 不实现实时逐步导航、不前台实时调用高德 Web 服务；站内地图只展示影院点位、信息窗与缓存通勤摘要，不提供外部地图入口。
4. 不实现影评、评分、社区互动。
5. 不爬取官方站点；数据来源仅为管理员上传的 Excel 或手工维护的影院数据。
6. 不把高德 Web 服务 Key 放在前端。

---

## 3. 页面与路由要求

默认使用 Next.js App Router。路径可按现有项目调整，但必须保留同等功能。

### 3.1 `/map` 地图页

功能：

- 加载高德地图。
- 显示当前激活数据版本中的所有影院。
- 左侧或顶部筛选区域：
  - 日期
  - 影片名关键词
  - 影院名关键词
  - 行政区
  - 仅显示有排片影院
  - 仅显示有想看场次影院
  - 可选：按当前选定通勤方式显示与用户已选影院的可达性
- 地图标记：
  - 普通影院
  - 当前筛选命中影院
  - 含想看场次影院
- 点击影院后打开抽屉/弹窗：
  - 影院名称、地址、行政区
  - 当前日期排片列表
  - 每个场次显示：影片名、开始时间、结束时间、影厅、版本/语言、片长、想看按钮

验收：

- 100 个以内影院点位加载不卡顿。
- 筛选条件变化后地图点位与列表同步更新。
- 点击“想看”后，地图页、列表页、想看页状态一致。

### 3.2 `/films` 或 `/schedules` 排片列表页

功能：

- 表格或卡片展示所有排片。
- 支持筛选：影片名、影院、日期、行政区、时间段。
- 支持排序：开始时间、影院名、影片名。
- 每条记录可标记/取消想看。
- 已标记记录视觉上区分。

验收：

- 可在 3 秒内完成常规关键词过滤。
- 不因大量排片导致页面明显卡顿；必要时使用分页或虚拟列表。

### 3.3 `/watchlist` 想看与行程管理页

功能：

- 从 `localStorage` 读取 `scheduleUid` 列表。
- 根据当前激活数据版本回填场次信息。
- 按日期和开始时间排序。
- 展示每个想看场次：影片、影院、时间、片长、版本/语言。
- 提供通勤方式选择器：
  - `DRIVING`：驾车；
  - `TRANSIT_SUBWAY`：地铁/公共交通；
  - `BICYCLING`：骑行；
  - `WALKING`：步行，可选增强。
- 对相邻场次计算：
  - 是否时间重叠；
  - 是否存在影院变化；
  - 当前通勤方式下两影院之间的预计通勤时间；
  - 前一场结束时间 + 通勤时间 + 安全缓冲是否晚于下一场开始时间。
- 冲突类型至少包括：
  - `TIME_OVERLAP`：时间直接重叠；
  - `TRANSFER_RISK`：时间不重叠但通勤不足；
  - `MISSING_COMMUTE`：缺少当前通勤方式的通勤数据；
  - `SCHEDULE_REMOVED`：场次在新版本中不存在；
  - `TRANSIT_NO_SUBWAY`：用户选择地铁优先，但返回的公共交通路线不含地铁段。
- 支持删除某个想看场次。
- 支持导出日历或导出文本。

默认缓冲规则：

```ts
const EXIT_BUFFER_MIN = 10;       // 散场离场缓冲
const ENTRY_BUFFER_MIN = 10;      // 下一场入场缓冲
const SAME_CINEMA_BUFFER_MIN = 10; // 同影院换场缓冲
const DEFAULT_COMMUTE_MODE = 'TRANSIT_SUBWAY'; // 上海用户默认优先地铁/公共交通
```

用户选择的通勤方式保存到 localStorage。切换通勤方式后，所有相邻场次风险提示必须重新计算。

冲突判断：

```ts
// 直接时间重叠
hasTimeOverlap = a.startAt < b.endAt && b.startAt < a.endAt;

// 不同影院通勤风险
requiredGapMin = EXIT_BUFFER_MIN + commuteDurationMin + ENTRY_BUFFER_MIN;
availableGapMin = minutesBetween(a.endAt, b.startAt);
hasTransferRisk = !hasTimeOverlap && a.cinemaId !== b.cinemaId && availableGapMin < requiredGapMin;

// 同影院换场风险
sameCinemaRisk = !hasTimeOverlap && a.cinemaId === b.cinemaId && availableGapMin < SAME_CINEMA_BUFFER_MIN;
```

验收：

- 构造两个时间重叠的场次时，必须显示冲突。
- 构造两个不同影院且间隔小于通勤时间 + 缓冲的场次时，必须显示赶场风险。
- 同影院连续场次间隔小于 10 分钟时，必须提示风险。
- 如果新 Excel 替换后原 `scheduleUid` 不存在，想看页必须提示该场次已变更/取消。

### 3.4 `/admin` 管理后台

MVP 可用简单密码保护，不要求完整账号系统。密码从环境变量读取。

功能：

- 查看当前激活数据版本。
- 上传 Excel 片单。
- 解析并显示导入摘要：
  - 影片数
  - 影院数
  - 排片数
  - 无法匹配影院数
  - 缺失字段行数
  - 时间解析失败行数
- 校验通过后可发布为当前版本。
- 支持导入或编辑影院基础列表。
- 支持按通勤方式重新计算通勤矩阵：驾车、地铁/公共交通、骑行，步行可选。
- 显示通勤矩阵计算进度、覆盖率、失败条目和失败模式。

验收：

- 上传格式错误的 Excel 时，不写入激活版本，并显示错误详情。
- 发布新版本必须是事务性操作：发布失败不得破坏当前已激活版本。
- 影院不变时，替换片单不应强制重新计算所有通勤矩阵。
- 对同一影院列表，重算 `TRANSIT_SUBWAY` 或 `BICYCLING` 不应破坏已有 `DRIVING` 数据。

---

## 4. 数据库模型要求

使用 Prisma。以下为逻辑模型，字段名可按 Prisma 规范调整，但语义不可减少。

### 4.1 `Cinema`

```prisma
model Cinema {
  id          String   @id @default(cuid())
  cinemaCode  String   @unique
  name        String
  aliases     String?  // JSON string array or normalized alias text
  address     String?
  district    String?
  lat         Float
  lng         Float
  amapPoiId   String?
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}
```

要求：

- `cinemaCode` 稳定，不依赖数据库自增 ID。
- 影院名归一化用于 Excel 匹配。
- `lat/lng` 必填；无法定位的影院不得发布到前台地图。

### 4.2 `Film`

```prisma
model Film {
  id             String   @id @default(cuid())
  filmUid         String   @unique
  titleCn         String
  titleOriginal   String?
  titleEn         String?
  director        String?
  durationMin     Int
  countryOrRegion String?
  year            String?
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
}
```

要求：

- `filmUid` 使用片名 + 年份/导演等信息生成稳定 ID。若 Excel 无年份/导演，则以片名归一化生成。
- `durationMin` 必须是正整数。

### 4.3 `DatasetVersion`

```prisma
model DatasetVersion {
  id          String   @id @default(cuid())
  versionName  String
  sourceFile   String?
  checksum     String?
  status       String   // DRAFT | ACTIVE | ARCHIVED | FAILED
  rowCount     Int      @default(0)
  errorSummary String?
  createdAt    DateTime @default(now())
  activatedAt  DateTime?
}
```

要求：

- 同一时刻只能有一个 `ACTIVE` 版本。
- 发布新版本时，旧版本标为 `ARCHIVED`。

### 4.4 `Schedule`

```prisma
model Schedule {
  id          String   @id @default(cuid())
  scheduleUid String   @unique
  datasetId   String
  filmId      String
  cinemaId    String
  startAt     DateTime
  endAt       DateTime
  dateText    String
  hall        String?
  language    String?
  version     String?
  section     String?  // 影展单元，可选
  remark      String?
  createdAt   DateTime @default(now())
}
```

要求：

- `scheduleUid` 必须稳定生成，前端想看清单仅使用该字段。
- `endAt = startAt + durationMin`。若 Excel 有明确结束时间，以 Excel 结束时间优先，但仍需校验与片长差异并记录 warning。
- 只展示 `ACTIVE` 数据版本下的排片。

### 4.5 `CommuteMatrix`

```prisma
model CommuteMatrix {
  id              String   @id @default(cuid())
  originCinemaId  String
  destCinemaId    String
  mode            String   // DRIVING | TRANSIT_SUBWAY | BICYCLING | WALKING | STRAIGHT_LINE
  distanceM       Int?
  durationS       Int?
  bufferedDurationS Int?
  provider        String   // AMAP_DISTANCE_V3 | AMAP_TRANSIT_V3 | AMAP_BICYCLING_V4 | AMAP_WALKING_V3 | MANUAL | FALLBACK
  routeSummary    String?  // JSON string: subwayLines, transferCount, walkingDistanceM, containsSubway, rawRouteName 等
  calculatedAt    DateTime @default(now())
  rawStatus       String?
  rawInfo         String?

  @@unique([originCinemaId, destCinemaId, mode])
}
```

要求：

- MVP 必须实现 `DRIVING`、`TRANSIT_SUBWAY`、`BICYCLING`。
- `WALKING` 可选，但数据模型必须支持。
- `originCinemaId === destCinemaId` 时，`distanceM = 0`，`durationS = 0`。
- `bufferedDurationS` 用于行程风险判断，默认等于 `durationS + modeBufferS`。
- API 失败时也要记录失败状态，方便后台重试。
- `routeSummary` 用于地铁/公共交通和骑行摘要展示，不得存储敏感个人信息。

---

## 5. Excel 导入契约

### 5.1 支持的上传文件

- `.xlsx` 优先。
- 可选支持 `.xls`。
- 文件大小 MVP 建议限制在 20 MB 以内。

### 5.2 默认读取规则

1. 优先读取名为 `schedules`、`排片`、`片单` 的工作表。
2. 若没有匹配工作表，读取第一个工作表。
3. 第一行默认作为表头。
4. 忽略完全空行。
5. 不要求 Excel 有固定列顺序，但必须能通过表头别名映射到标准字段。

### 5.3 字段映射

实现 `src/lib/import/columnAliases.ts`，维护中文表头别名。

必需字段：

| 标准字段 | 常见 Excel 表头别名 | 说明 |
|---|---|---|
| `filmTitleCn` | 影片名、中文片名、片名、电影名 | 至少有一个片名字段 |
| `cinemaName` | 影院、影院名称、放映影院、影城 | 用于匹配 `Cinema` |
| `showDate` | 日期、放映日期、场次日期 | 可与时间在同一列 |
| `startTime` | 时间、开始时间、放映时间、开场时间 | 可与日期在同一列 |
| `durationMin` | 片长、时长、分钟、影片时长 | 正整数，单位分钟 |

可选字段：

| 标准字段 | 常见 Excel 表头别名 |
|---|---|
| `filmTitleOriginal` | 原名、外文名、英文名 |
| `director` | 导演 |
| `countryOrRegion` | 国家/地区、地区、制片国家 |
| `year` | 年份、出品年份 |
| `hall` | 影厅、厅 |
| `language` | 语言、对白 |
| `version` | 版本、制式、字幕 |
| `section` | 单元、展映单元 |
| `remark` | 备注 |
| `cinemaAddress` | 影院地址、地址 |
| `lat` | 纬度、lat |
| `lng` | 经度、lng、lon |

### 5.4 影院匹配规则

按以下顺序匹配：

1. Excel 中存在 `cinemaCode`，直接匹配。
2. 影院名称归一化后匹配 `Cinema.name`。
3. 影院名称归一化后匹配 `Cinema.aliases`。
4. 如果没有匹配，但 Excel 提供地址和经纬度，允许创建新影院草稿。
5. 如果没有匹配且缺少定位信息，则该行导入失败，不允许发布。

归一化规则至少包括：

- 去除空格、全角空格。
- 中文括号统一。
- 去除常见后缀差异，例如“影城”“影院”“电影院”不一定删除，但要支持别名匹配。

### 5.5 时间解析规则

必须支持：

- 日期列 + 时间列分开：`2026-06-14` + `19:30`
- 日期时间同列：`2026-06-14 19:30`
- 中文格式：`6月14日` + `19:30`，年份默认使用当前电影节年份配置 `FESTIVAL_YEAR`
- Excel 日期序列值

导入时必须把 `startAt` 解析为 `Asia/Shanghai` 时间。解析失败行进入错误列表，不允许发布。

---

## 6. 高德地图与通勤计算约束

### 6.0 最终产品高德调用边界

本项目的最终产品必须按以下边界实现：

```text
用户前台：
1. 允许加载高德 JS API，用于地图展示、影院点位、弹窗和交互。
2. 允许调用本系统后端 API，例如 /api/public/bootstrap、/api/public/schedules、/api/public/commute。
3. 不允许在浏览器端直接请求高德 Web 服务 API，包括 restapi.amap.com 下的地理编码、距离测量、路线规划、公交/地铁、骑行接口。
4. 不允许在浏览器端保存或输出 AMAP_WEB_SERVICE_KEY。
5. 不允许在通勤数据缺失时由前端临时补调高德 Web 服务。

服务端/后台：
1. 允许调用高德地理编码或 POI 搜索，用于初始化和校验影院坐标。
2. 允许调用高德距离测量，用于批量预计算驾车通勤矩阵。
3. 允许调用高德公交/公共交通路径规划，用于预计算地铁/公共交通通勤矩阵。
4. 允许调用高德骑行路径规划，用于预计算骑行通勤矩阵。
5. 调用结果必须写入本地数据库，供前台读取。
6. 真实调用必须支持 mock、速率限制、重试、失败记录和断点续算。
```

MVP 不实现前台实时路线详情。若后续增加“查看详细路线”，必须在站内地图组件内展示；路线详情只能来自预计算缓存或服务端代理请求，前端不得直连高德 Web 服务，也不得提供外部地图入口。

### 6.1 Key、环境变量与安全边界

`.env.example` 必须包含：

```env
DATABASE_URL="file:./dev.db"
ADMIN_PASSWORD="change-me"
FESTIVAL_YEAR="2026"

# 前端地图展示用，可能会进入浏览器。必须绑定域名白名单。
NEXT_PUBLIC_AMAP_JS_KEY=""
NEXT_PUBLIC_AMAP_SECURITY_SERVICE_HOST="" # 推荐生产环境使用代理服务，如 /_AMapService

# 服务端 Web 服务 API Key，严禁暴露到前端
AMAP_WEB_SERVICE_KEY=""
AMAP_WEB_SERVICE_BASE_URL="https://restapi.amap.com"

# 是否启用真实高德调用。测试环境默认 false。
AMAP_API_MOCK="true"

# 后台预计算模式，逗号分隔
AMAP_PRECOMPUTE_MODES="DRIVING,TRANSIT_SUBWAY,BICYCLING"

# 调用速率限制，避免触发 QPS 限额
AMAP_REQUEST_INTERVAL_MS="300"
AMAP_MAX_RETRY="3"

# 地铁优先策略：true 时，TRANSIT_SUBWAY 结果若不含地铁段则标记为 TRANSIT_NO_SUBWAY
REQUIRE_SUBWAY_SEGMENT="false"
```

要求：

- `AMAP_WEB_SERVICE_KEY` 只允许在 server-side module 中读取。
- 不允许在 React Client Component、浏览器 bundle、HTML、public config 或日志中输出 `AMAP_WEB_SERVICE_KEY`。
- 不允许在前端明文输出 `AMAP_SECURITY_JS_CODE`。
- 若生产环境配置安全密钥代理，则前端通过 `serviceHost` 方式加载高德 JS API。
- `.env.example` 只能提供变量名和空值，不得包含真实 Key。
- 单元测试、组件测试、CI 默认使用 mock，不得真实消耗高德额度。

### 6.2 地图展示

- 前端使用高德 JS API 显示上海地图。
- 默认中心点为上海市中心，可配置。
- 影院点位使用 `Cinema.lng/lat`。
- 坐标默认使用 GCJ-02。若导入数据为 WGS84，必须转换后保存或标记坐标系。
- 不得隐藏、遮挡、删除高德地图 Logo、版权标识、审图号等官方地图组件。
- 不得将高德地图数据导出为可复用地图数据集。

### 6.3 通勤模式与 API 对应关系

| 前台模式 | 内部枚举 | 高德接口 | 是否建议预计算 | 用途 |
|---|---|---|---|---|
| 驾车 | `DRIVING` | `/v3/distance`，`type=1`；详情可用驾车路径规划 | 是 | 快速批量计算影院间通勤 |
| 地铁/公共交通 | `TRANSIT_SUBWAY` | `/v3/direction/transit/integrated` 或路径规划 2.0 公交路线 | 是，但按队列逐对计算 | 上海观影主要通勤方式 |
| 骑行 | `BICYCLING` | `/v4/direction/bicycling` 或路径规划 2.0 骑行路线 | 是，但按队列逐对计算 | 中短距离赶场 |
| 步行 | `WALKING` | `/v3/direction/walking` 或 `/v3/distance type=3` 近距离估算 | 可选 | 同商圈/近距离场景 |
| 直线 | `STRAIGHT_LINE` | `/v3/distance type=0` 或本地 haversine | 可选 | 粗筛，不用于正式风险判断 |

开发约束：

- `DRIVING` 可使用 `/v3/distance` 批量多起点到单终点。
- `TRANSIT_SUBWAY` 不使用 `/v3/distance` 作为正式结果，必须使用公共交通/公交路线规划类接口。
- `BICYCLING` 不得使用直线距离替代，必须使用骑行路线接口。
- 所有高德 Web 服务请求均从服务端发起。
- 所有结果都写入 `CommuteMatrix`，前台只读取缓存。

### 6.4 影院间通勤预计算

实现后台任务：`POST /api/admin/commute/rebuild`。

请求体：

```ts
type RebuildCommuteRequest = {
  modes?: CommuteMode[]; // 默认读取 AMAP_PRECOMPUTE_MODES
  cinemaIds?: string[];  // 可选，只重算部分影院
  force?: boolean;       // false 时跳过已有成功记录
};
```

通用逻辑：

1. 读取所有 `isActive=true` 且有经纬度的影院。
2. 根据 `modes` 建立计算队列。
3. 若 `force=false` 且对应 `originCinemaId + destCinemaId + mode` 已存在成功结果，则跳过。
4. 每次请求前等待 `AMAP_REQUEST_INTERVAL_MS`。
5. 请求失败时重试，最多 `AMAP_MAX_RETRY` 次。
6. 失败后写入 `rawStatus/rawInfo`，不要中断整个任务。
7. 任务支持断点续算与“只重试失败项”。

#### 6.4.1 驾车预计算

- 对每个目的地影院 `dest`，把其他影院作为 `origins`。
- 使用高德距离测量 `/v3/distance`，每批最多 100 个 origins。
- 使用 `type=1` 计算驾车导航距离。
- 写入 `mode='DRIVING'`，`provider='AMAP_DISTANCE_V3'`。

伪代码：

```ts
for (const dest of cinemas) {
  const origins = cinemas.filter(c => c.id !== dest.id);
  for (const batch of chunk(origins, 100)) {
    const results = await amapDistance({ origins: batch, destination: dest, type: 1 });
    await upsertCommuteResults(results, 'DRIVING');
  }
  await upsertSameCinemaZero(dest, 'DRIVING');
}
```

#### 6.4.2 地铁/公共交通预计算

- 使用高德公交/公共交通路线规划接口。
- 上海场景默认 `city=上海`，如接口需要 `cityd`，也设置为上海。
- 对每对影院逐对计算，不使用 `/v3/distance` 代替。
- 结果写入 `mode='TRANSIT_SUBWAY'`，`provider='AMAP_TRANSIT_V3'`。
- `routeSummary` 至少包含：
  - `containsSubway: boolean`
  - `transferCount?: number`
  - `walkingDistanceM?: number`
  - `subwayLines?: string[]`
  - `durationS`
  - `distanceM`
- 若 `REQUIRE_SUBWAY_SEGMENT=true` 且方案不含地铁段，则：
  - 不得当作可用地铁路线；
  - 写入 `rawStatus='NO_SUBWAY_SEGMENT'`；
  - 前台显示“暂无纯地铁方案，可查看公共交通方案”。

#### 6.4.3 骑行预计算

- 使用高德骑行路线接口。
- 对每对影院逐对计算。
- 结果写入 `mode='BICYCLING'`，`provider='AMAP_BICYCLING_V4'`。
- `routeSummary` 可包含 `distanceM`、`durationS`、`polylineAvailable`，但前台 MVP 不必绘制完整路线。
- 骑行结果用于赶场风险判断时，仍需加入缓冲时间。

#### 6.4.4 步行预计算，可选

- 用于同商圈或近距离影院。
- 若不实现完整步行矩阵，前台仍需优雅处理 `WALKING` 缺失数据。
- 如果使用 `/v3/distance type=3`，必须注意其适用范围限制；超出范围时标记失败，不得 fallback 成直线距离用于风险判断。

### 6.5 前台通勤展示

- 不在前台实时请求高德 Web 服务。
- 前台只读取本系统 API 返回的 `CommuteMatrix` 缓存结果。
- 浏览器代码不得包含 `fetch('https://restapi.amap.com/...')`、`axios('https://restapi.amap.com/...')` 或任何等价直连调用。
- 文案使用：
  - “预计驾车 X 分钟 / Y 公里”
  - “预计地铁/公共交通 X 分钟”
  - “预计骑行 X 分钟 / Y 公里”
- 不得写成“实时导航”“保证可达”。
- 如果缺少当前模式数据，展示“暂无该方式通勤数据”，并在冲突判断中给出 `MISSING_COMMUTE`。
- 缺失通勤数据时，不得在前端自动补调高德接口；只能提示管理员后台重算通勤矩阵。
- 如果用户选择地铁优先但只存在不含地铁段的公共交通方案，应显示 `TRANSIT_NO_SUBWAY` 风险或提示。

### 6.6 缓冲时间

不同通勤方式默认缓冲：

```ts
const COMMUTE_MODE_BUFFER_MIN = {
  DRIVING: 15,          // 停车、进出商场、等电梯
  TRANSIT_SUBWAY: 20,   // 进出站、换乘、等车、步行
  BICYCLING: 10,        // 停车、锁车、进出影城
  WALKING: 8,
  STRAIGHT_LINE: 0,
};
```

`bufferedDurationS = durationS + COMMUTE_MODE_BUFFER_MIN[mode] * 60`。

行程风险判断必须使用 `bufferedDurationS`，展示时可以同时显示“高德预计时间”和“建议预留时间”。

---

## 7. API 设计

### 7.1 Public API

#### `GET /api/public/bootstrap`

返回前台初始化数据：

```ts
type BootstrapResponse = {
  activeDatasetVersion: {
    id: string;
    versionName: string;
    activatedAt: string;
  } | null;
  cinemas: CinemaDTO[];
  filters: {
    dates: string[];
    districts: string[];
  };
};
```

#### `GET /api/public/schedules`

Query：

- `date?: string`
- `cinemaId?: string`
- `district?: string`
- `keyword?: string`
- `filmId?: string`
- `limit?: number`
- `offset?: number`

返回：排片列表和分页信息。

#### `GET /api/public/schedules/by-uids?uids=...`

用于想看清单回填。不存在的 UID 要返回 missing list。

#### `GET /api/public/commute?originCinemaId=...&destCinemaId=...&mode=TRANSIT_SUBWAY`

返回缓存中的通勤数据。该接口是前台唯一允许获取通勤信息的入口。

硬约束：

- 该接口只查询 `CommuteMatrix`，不得在请求过程中实时调用高德 Web 服务。
- 如果缓存不存在，返回 `status: 'MISSING'`。
- 如果后台计算失败，返回 `status: 'FAILED'` 并可附带安全的错误摘要。
- 如果地铁优先但无地铁段，返回 `status: 'NO_SUBWAY_SEGMENT'`。
- 不得因为前台请求触发后台重算；重算只能由管理后台或 CLI/worker 任务触发。

Query 约束：

```ts
mode?: 'DRIVING' | 'TRANSIT_SUBWAY' | 'BICYCLING' | 'WALKING';
```

响应至少包含：

```ts
type CommuteResponse = {
  originCinemaId: string;
  destCinemaId: string;
  mode: CommuteMode;
  distanceM?: number;
  durationS?: number;
  bufferedDurationS?: number;
  routeSummary?: unknown;
  provider?: string;
  calculatedAt?: string;
  status: 'OK' | 'MISSING' | 'FAILED' | 'NO_SUBWAY_SEGMENT';
};
```

### 7.2 Admin API

#### `POST /api/admin/import/excel`

- multipart 上传 Excel。
- 返回解析结果、错误、warning、草稿版本 ID。
- 不自动激活，除非 query 或 body 中设置 `autoPublish=true`。

#### `POST /api/admin/import/:datasetId/publish`

激活某个草稿版本。

#### `GET /api/admin/datasets`

查看历史版本。

#### `POST /api/admin/cinemas/import`

导入影院基础列表，支持 JSON/CSV/Excel 至少一种。

#### `POST /api/admin/commute/rebuild`

按模式重算通勤矩阵。必须支持请求体指定模式：

```ts
{
  modes?: ('DRIVING' | 'TRANSIT_SUBWAY' | 'BICYCLING' | 'WALKING')[];
  cinemaIds?: string[];
  force?: boolean;
}
```

默认重算 `DRIVING`、`TRANSIT_SUBWAY`、`BICYCLING`。

#### `GET /api/admin/commute/status`

查看通勤矩阵覆盖率和失败项。返回结果必须按 `mode` 分组，例如驾车覆盖率、地铁/公共交通覆盖率、骑行覆盖率。

---

## 8. 前端状态与本地存储

### 8.1 localStorage Key

```ts
const WATCHLIST_STORAGE_KEY = 'siff-map-watchlist-v1';
```

结构：

```ts
type WatchlistStorage = {
  version: 1;
  updatedAt: string;
  scheduleUids: string[];
  preferredCommuteMode?: 'DRIVING' | 'TRANSIT_SUBWAY' | 'BICYCLING' | 'WALKING';
};
```

要求：

- 添加时去重。
- 删除时只删除对应 UID。
- 如果解析失败，自动重置为空并保留错误日志到 console。
- 默认 `preferredCommuteMode='TRANSIT_SUBWAY'`，用户可在想看页切换为驾车或骑行。
- 切换通勤方式不得改变 `scheduleUids`，只改变冲突计算方式。

### 8.2 跨页面同步

- 地图页、列表页、想看页共用同一个 watchlist hook，例如 `useWatchlist()`。
- 同一浏览器多个标签页修改时，监听 `storage` 事件同步状态。

---

## 9. 样式与交互要求

1. UI 要适合桌面端优先，同时兼容移动端。
2. 地图页移动端可切换“地图/列表”视图，不强求同时显示。
3. 冲突提示颜色：
   - 时间重叠：红色/危险状态；
   - 通勤风险：橙色/警告状态；
   - 数据缺失：灰色/信息状态；
   - 地铁优先但无地铁段：蓝色/提示状态。
4. 所有按钮必须有明确中文文案：
   - “想看”
   - “已想看”
   - “取消想看”
   - “导出日历”
   - “重新计算通勤时间”
   - “通勤方式：地铁/公共交通”
   - “通勤方式：骑行”
   - “通勤方式：驾车”
5. 片单页标签必须来自 Excel 或静态 JSON 中有明确来源的字段，不得凭空增加“热门”“抢票风险”“评分”“胶片”等无数据来源标签。
6. 当前 Excel 标签体系按以下字段展示：
   - `section` / “单元”：展示为“单元 · <单元名>”；
   - `countryOrRegion` / “制片国/地区”：展示制片地区；
   - `durationMin` / “时长”：展示片长；
   - `hall` / “影厅”：可从影厅名称中提取 `IMAX`、`CINITY`、`LUXE`、`Onyx`、`REALD CINEMA`、`4K`、`杜比`、`巨幕`等放映格式标签；
   - `meeting` / “见面会”：Excel 中 `见面会=★` 时展示“见面会”标签。
7. 不做观影优先级设计。前台不得展示“必看”“备选”等优先级标签，也不得在数据模型中要求用户为想看场次设置优先级；“想看”仅表示用户收藏/加入行程的动作或页面名称。
8. 空状态必须有说明，例如“当前筛选条件下暂无排片”。

---

## 10. 测试要求

至少实现以下测试或可运行验证脚本：

### 10.1 单元测试

- Excel 字段映射与缺字段校验。
- 时间解析：日期时间分列、同列、中文日期、Excel 日期序列。
- `scheduleUid` 稳定生成。
- 冲突检测：
  - 直接重叠；
  - 同影院间隔不足；
  - 不同影院通勤不足；
  - 不同通勤方式下风险不同（驾车/地铁/骑行）；
  - 缺失通勤数据；
  - 地铁优先但返回路线不含地铁段；
  - 场次不存在。

### 10.2 集成测试或 Mock 测试

- 上传样例 Excel → 生成草稿 → 发布 → 前台 API 可查询。
- 重算通勤矩阵时，mock 高德 API 返回并写入数据库。
- 分别 mock `DRIVING`、`TRANSIT_SUBWAY`、`BICYCLING` 的成功和失败结果。
- 新版本替换后，相同 `scheduleUid` 的想看记录仍能回填。

### 10.3 手工验收清单

- 后台上传样例 Excel 成功。
- 后台上传缺字段 Excel 失败且不影响当前版本。
- 地图显示影院点位。
- 点击影院可查看排片。
- 列表页可搜索影片并标记想看。
- 想看页能显示冲突和通勤风险。
- 重算通勤矩阵后，想看页可切换并显示预计驾车、地铁/公共交通、骑行时间。
- 选择地铁/公共交通时，若缓存缺失，想看页显示“暂无该方式通勤数据”。

---

## 11. 建议项目结构

```txt
.
├── app/
│   ├── map/
│   ├── schedules/
│   ├── watchlist/
│   ├── admin/
│   └── api/
│       ├── public/
│       └── admin/
├── components/
│   ├── map/
│   ├── schedules/
│   ├── watchlist/
│   └── admin/
├── lib/
│   ├── amap/
│   │   ├── client-loader.ts
│   │   ├── distance.server.ts
│   │   ├── transit.server.ts
│   │   ├── bicycling.server.ts
│   │   ├── walking.server.ts
│   │   ├── commute-precompute.server.ts
│   │   └── geocode.server.ts
│   ├── import/
│   │   ├── excel-parser.server.ts
│   │   ├── columnAliases.ts
│   │   ├── normalize.ts
│   │   └── validators.ts
│   ├── schedule/
│   │   ├── uid.ts
│   │   └── time.ts
│   ├── commute/
│   │   └── conflict.ts
│   └── watchlist/
│       └── useWatchlist.ts
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
├── data/
│   ├── cinemas.seed.json
│   └── sample-schedules.xlsx
├── tests/
│   ├── import/
│   ├── commute/
│   └── schedule/
├── .env.example
└── README.md
```

---

## 12. 开发顺序

Codex 应按以下顺序开发，不要跳步：

1. 初始化项目、依赖、Prisma schema、`.env.example`。
2. 实现影院 seed 导入与基础 API。
3. 实现 Excel 解析、字段映射、校验、`scheduleUid`。
4. 实现数据版本发布机制。
5. 实现 public schedules API。
6. 实现前端列表页和想看 localStorage hook。
7. 实现冲突检测逻辑和想看页。
8. 实现高德地图页。
9. 实现高德 Web 服务封装：
   - `distance.server.ts`：驾车距离测量；
   - `transit.server.ts`：地铁/公共交通；
   - `bicycling.server.ts`：骑行；
   - `commute-precompute.server.ts`：统一预计算队列。
10. 实现通勤矩阵重算，至少覆盖 `DRIVING`、`TRANSIT_SUBWAY`、`BICYCLING`。
11. 把多模式通勤矩阵接入想看页，支持切换通勤方式。
12. 增加导出日历/文本。
13. 补测试、README 和手工验收说明。

---



### 12.1 发布前开发要求

在进入 GitHub Pages 发布前，必须完成：

1. 静态数据构建脚本：`import:excel`、`validate:data`、必要时 `precompute:commute`。
2. 前端数据读取切换为静态 JSON。
3. 前端所有页面确认不依赖 API Route。
4. `localStorage` 想看清单在静态环境下可正常工作。
5. 高德 JS API 在 GitHub Pages 域名下可正常加载。
6. Footer 小红书/公众号入口可通过配置文件控制。
7. GitHub Pages 静态发布验证通过。

## 13. 发布与托管方案要求

### 13.1 发布模式结论

本项目默认采用 **GitHub Pages 静态发布模式**，以满足网友通过公开 URL 直接访问的需求。

GitHub Pages 是静态站点托管服务，适合发布 HTML/CSS/JavaScript 静态资源；官方文档明确说明 GitHub Pages takes HTML, CSS, and JavaScript files from a repository and publishes a website，并且不支持 PHP、Ruby、Python 等服务端语言。因此，GitHub Pages 可以承载本项目的“公开前台页面”，但不能原生承载在线后台上传 Excel、数据库写入、服务端高德 Web 服务调用等动态能力。

因此本项目必须区分两种部署模式：

| 模式 | 是否作为 MVP 默认 | 能力范围 | 适用场景 |
|---|---:|---|---|
| `static-github-pages` | 是 | 前台地图、排片浏览、想看标记、本地行程管理、读取静态 JSON 通勤矩阵 | 面向网友直接访问，成本最低，部署简单 |
| `server-admin` | 否，后续增强 | 在线后台上传 Excel、数据库、服务端高德 API、登录权限 | 后续需要非开发者在线维护数据时再启用 |

MVP 必须优先保证 `static-github-pages` 模式可用。不得为了在线后台上传 Excel 而强制引入服务器部署，除非用户明确改为动态后端方案。

### 13.2 GitHub Pages 静态模式的架构约束

在 `static-github-pages` 模式下，系统架构应调整为：

```text
开发/维护侧：
1. Codex 或开发者把最终 Excel 放入仓库指定目录，例如 /data-source/festival.xlsx。
2. 运行构建脚本：
   - 解析 Excel；
   - 校验字段；
   - 匹配影院；
   - 读取或生成影院坐标；
   - 读取或生成通勤矩阵；
   - 输出 /public/data/*.json。
3. Next.js 静态导出或 Vite 构建生成静态文件。
4. GitHub Actions 将静态产物发布到 GitHub Pages。

网友访问侧：
1. 打开 GitHub Pages URL。
2. 前端加载高德 JS API 展示地图。
3. 前端读取 /data/*.json 获取影院、影片、排片、通勤矩阵。
4. 用户想看清单写入浏览器 localStorage。
5. 不发生服务端写入，不请求高德 Web 服务。
```

GitHub Pages 模式下不得依赖：

- Next.js API Route；
- Prisma Runtime Database；
- SQLite 在线写入；
- 服务端 session；
- 在线后台上传 Excel；
- 浏览器直连高德 Web 服务；
- 需要服务器运行的 Node.js 进程。

若使用 Next.js，必须支持静态导出。Next.js 官方文档说明 static export 可以部署在任何能提供 HTML/CSS/JS 静态资源的 Web 服务器上，`next build` 可生成 `out` 静态目录。因此 Codex 应将 Next.js 配置为可静态导出，或改用 Vite/React 静态构建方案。

### 13.3 Excel 更新与发布流程

GitHub Pages 模式下，不实现网页后台上传 Excel。Excel 更新流程改为：

```text
1. 将最终 Excel 放到 /data-source/festival.xlsx。
2. 运行 npm run import:excel。
3. 脚本生成：
   - /public/data/cinemas.json
   - /public/data/films.json
   - /public/data/schedules.json
   - /public/data/commute-matrix.json
   - /public/data/dataset-meta.json
4. 运行 npm run validate:data。
5. 运行 npm run build。
6. GitHub Actions 自动发布到 GitHub Pages。
```

必须提供以下脚本：

```json
{
  "scripts": {
    "import:excel": "tsx scripts/import-excel.ts",
    "precompute:commute": "tsx scripts/precompute-commute.ts",
    "validate:data": "tsx scripts/validate-data.ts",
    "build": "next build",
    "export:static": "next build",
    "deploy:pages": "由 GitHub Actions 执行"
  }
}
```

如果选择 Next.js `output: 'export'`，`build` 后应生成可发布的静态目录。若使用 Vite，则构建产物为 `dist/`。

### 13.4 通勤矩阵在静态模式下的处理

静态模式下，通勤矩阵必须在发布前生成，不在网友访问时计算。

```text
必须：
- 预先生成 DRIVING、TRANSIT_SUBWAY、BICYCLING 三种模式的数据。
- 将结果写入 /public/data/commute-matrix.json。
- 前台只读取该 JSON。
- 缺失模式或缺失影院对时，显示“暂无该方式通勤数据”。

禁止：
- 用户访问页面时实时请求高德 Web 服务；
- 前端用高德 Web 服务 Key 补算；
- 前端把缺失数据写回远端数据库。
```

如果暂时无法批量生成地铁/骑行数据，允许先发布但必须标记为 `MISSING`，前端显示“暂无该方式通勤数据”，不得展示虚假的估算。

### 13.5 GitHub Actions 发布要求

必须提供 `.github/workflows/pages.yml`，流程包括：

```yaml
name: Deploy static site to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run import:excel
        env:
          AMAP_WEB_SERVICE_KEY: ${{ secrets.AMAP_WEB_SERVICE_KEY }}
          AMAP_API_MOCK: ${{ vars.AMAP_API_MOCK || 'true' }}
      - run: npm run validate:data
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: ./out

  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    needs: build
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

实际实现时，如果 `AMAP_API_MOCK=true`，构建不得真实调用高德 API。真实预计算建议本地执行或手动触发，避免每次 push 都消耗高德额度。

### 13.6 GitHub Pages 限制与规避

GitHub Pages 官方限制包括：发布站点大小不超过 1 GB、部署超过 10 分钟会超时、每月软带宽限制 100 GB、默认每小时软构建限制 10 次。Codex 必须保证：

- 静态 JSON 不包含过大的冗余字段；
- 不把原始 Excel、高清海报、大型图片文件放入公开发布目录；
- `commute-matrix.json` 做结构压缩，避免重复影院名称；
- 构建过程控制在 10 分钟内；
- 不将 GitHub Pages 用作高频 API 服务。

### 13.7 自定义域名

MVP 可直接使用：

```text
https://<github_username>.github.io/<repo_name>/
```

后续可配置自定义域名。GitHub Pages 支持在仓库 Pages 设置中配置自定义域名，并在 DNS 服务商处设置 CNAME、A、ALIAS 或 ANAME 记录。自定义域名不是 MVP 必需项。

### 13.8 底部作者入口与外部链接

所有前台页面必须有统一 Footer，用于展示作者入口和数据说明。Footer 至少包含：

- “小红书”
- “微信公众号”
- “数据来源/更新日期”
- “非官方工具说明”

#### 13.8.1 配置文件

必须通过配置文件维护，不得硬编码在组件里。

建议创建：

```ts
// src/config/site.ts
export const siteConfig = {
  name: '上影节观影地图',
  authorName: '这里填写作者名或账号名',
  xiaohongshuUrl: '',
  wechatOfficialAccountName: '',
  wechatArticleUrl: '',
  wechatQrImagePath: '/images/wechat-qr.png',
  disclaimer: '本工具为个人整理的非官方观影辅助工具，排片信息请以上海国际电影节官方发布为准。'
}
```

#### 13.8.2 小红书入口

小红书入口优先使用可公开访问的个人主页链接或笔记链接。

展示规则：

- 若配置了 `xiaohongshuUrl`，Footer 显示可点击链接；
- 若未配置，隐藏链接或显示“待补充”；
- 外链必须使用 `target="_blank"` 和 `rel="noopener noreferrer"`。

#### 13.8.3 公众号入口

微信公众号不一定有稳定的“公众号主页 URL”。因此 Footer 应支持两种方式：

1. 配置 `wechatArticleUrl`：点击后跳转到某篇公众号文章或合集链接；
2. 配置 `wechatQrImagePath`：点击“微信公众号”后弹出二维码图片，提示“扫码关注公众号”。

如果两者都存在，优先展示二维码弹窗，并在弹窗内提供“查看公众号文章”链接。

不得强依赖微信环境内能力；普通浏览器访问 GitHub Pages 时也必须能看到二维码或链接。

#### 13.8.4 Footer 文案建议

```text
© 2026 上影节观影地图｜数据更新时间：YYYY-MM-DD
小红书：<链接>｜微信公众号：<二维码/文章链接>
本工具为个人整理的非官方观影辅助工具，排片、购票与活动信息请以上海国际电影节官方发布为准。
```

### 13.9 发布模式对原数据模型的影响

如果采用 GitHub Pages 静态模式：

- `Cinema`、`Film`、`Schedule`、`CommuteMatrix` 不一定需要在线数据库表；
- 仍需保留相同字段结构，但以 JSON 文件形式发布；
- `watchlist` 只存 localStorage；
- `DatasetVersion` 变为 `dataset-meta.json`；
- `Admin API` 可降级为 CLI 脚本；
- 原 `/api/public/*` 可降级为静态 JSON 加载函数。

Codex 必须在代码中抽象数据访问层，例如：

```ts
interface DataProvider {
  getCinemas(): Promise<Cinema[]>
  getFilms(): Promise<Film[]>
  getSchedules(): Promise<Schedule[]>
  getCommuteMatrix(): Promise<CommuteMatrix[]>
}
```

MVP 的实现使用 `StaticJsonDataProvider`，未来需要服务器后台时再实现 `ApiDataProvider`。

---

## 14. README 必须包含

Codex 完成后，项目 README 至少写明：

1. 如何安装依赖。
2. 如何配置 `.env`。
3. 如何初始化数据库。
4. 如何导入影院列表。
5. 如何上传 Excel 片单。
6. 如何发布新版本。
7. 如何按模式重算影院间通勤时间（驾车、地铁/公共交通、骑行）。
8. 高德 API Key、JS API 安全密钥和服务端代理的配置方式。
9. 如何本地运行。
10. 如何构建和部署。
11. 高德 Key 的安全注意事项。

---

## 15. 质量约束

1. TypeScript 开启 strict mode。
2. 后端输入必须使用 Zod 或等价方式校验。
3. 所有服务端 API 返回统一错误结构：

```ts
type ApiError = {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};
```

4. 不得吞掉导入错误。错误需要展示到后台页面。
5. 高德 API 调用失败时必须可重试，并记录失败模式与原始状态。
6. 高德 API 真实调用不得出现在单元测试或 CI 默认流程中。
7. 所有时间展示必须使用北京时间。
8. 不允许把 `AMAP_WEB_SERVICE_KEY` 打包进前端。
9. 不允许依赖外部不可控 Excel 格式；必须通过字段别名和错误提示处理。
10. 代码中涉及地图服务的地方必须集中封装，避免散落调用。
11. 任何 mock、临时数据、示例数据必须标注清楚，不能混入生产激活数据。
12. 地铁/公共交通与骑行的通勤计算不得降级为直线距离；除非明确显示为“缺少路线数据，仅展示直线参考”，且不得用于冲突判断。

---


### 15.1 高德调用安全扫描要求

交付前必须检查：

- 前端 Client Component、浏览器 bundle、`public/`、页面 HTML 中不得出现 `AMAP_WEB_SERVICE_KEY`。
- 前端业务代码中不得出现 `restapi.amap.com`、`/v3/distance`、`/v3/direction`、`/v4/direction/bicycling` 等高德 Web 服务直连地址。
- 允许服务端 module、admin API、worker、CLI 脚本中出现高德 Web 服务调用。
- 单元测试和 CI 默认使用 mock 数据，不得真实消耗高德 API 额度。
- 后台真实调用必须有速率限制、重试、失败日志和断点续算能力。

## 16. 外部文档参考

- 高德路径规划 Web 服务 API：`https://lbs.amap.com/api/webservice/guide/api/direction`
- 高德路径规划 2.0 Web 服务 API：`https://lbs.amap.com/api/webservice/guide/api/newroute`
- 高德距离测量 API：`https://amap.apifox.cn/api-14578373`
- 高德公交/公共交通路径规划 API：`https://amap.apifox.cn/api-54533885`
- 高德骑行路径规划 API：`https://amap.apifox.cn/api-14569242`
- 高德 JS API 安全密钥使用：`https://lbs.amap.com/api/jsapi-v2/guide/abc/prepare`

这些参考只用于实现接口行为和安全配置。若官方文档更新，以官方文档为准，但不得突破本文档定义的安全边界。

---

## 17. 最终交付物

Codex 完成开发后，至少应交付：

1. 可运行的 Web 项目。
2. Prisma schema 与迁移。
3. 样例影院数据和样例片单。
4. 后台上传 Excel 与发布功能。
5. 地图页、排片列表页、想看管理页。
6. 影院间多模式通勤矩阵重算功能，至少覆盖驾车、地铁/公共交通、骑行。
7. 单元测试或验证脚本。
8. README 使用说明。
