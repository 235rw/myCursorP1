# AI Interview Copilot — 实施计划（Implementation Plan）

**版本**：v1.0.2（产品行为拍板）  
**日期**：2026-05-20  
**依据**：[design-document.md](./design-document.md)、[tech-stack.md](./tech-stack.md)  
**受众**：执行开发的 AI / 工程师  
**约束**：本文档 **不包含任何代码**；每步须独立完成并可验证。  
**文档路径**：`memory-bank/implementation-plan.md`  

---

## 0. 使用说明

### 0.0 路径约定

- 本文件及 [design-document.md](./design-document.md)、[tech-stack.md](./tech-stack.md) 位于 **`memory-bank/`**。
- 实施步骤中的 **`apps/`、`packages/`、`data/`** 等路径均相对于**仓库根目录**（非 `memory-bank` 子目录）。
- 执行进度勾选与记录写入 **`memory-bank/progress.md`**；运行时架构笔记写入 **`memory-bank/architecture.md`**。

### 0.1 执行规则

1. **严格按步骤顺序执行**，完成后勾选「验证」再进入下一步。
2. **禁止引入 v1 范围外功能**（语音、简历、JWT、图表、学习路径、PDF 导出、会话恢复等，见 design §1.4 / §13）。
3. **REST 仅通过 axios 业务层**；**SSE 仅通过 EventSource 封装**（见 tech-stack §4.2–4.3）。
4. 业务 API 路径以 design §8 为准，前缀为 `/api/v1`；**健康检查除外**（见 §0.4）。
5. 环境变量不得提交仓库；提供 `.env.example` 即可。
6. **产品行为以 §0.4 拍板为准**；与 design 表述冲突时，以本实施计划为准。

### 0.2 验证方式约定

| 标记 | 含义 |
|------|------|
| **命令** | 在终端执行并检查退出码与输出 |
| **HTTP** | 用 curl、Postman、REST Client 或等效工具 |
| **浏览器** | 在 Chrome/Edge 手动操作并观察 UI/Network |
| **日志** | 查看终端结构化 JSON 日志 |
| **DB** | 用 SQLite 客户端或命令行查询 `app.db` |
| **CI** | GitHub Actions 运行结果 |

### 0.3 完成定义（DoD）

- 全部步骤验证通过
- `pnpm lint` 与 `pnpm typecheck` 无错误
- 访客可完成 **5 题完整面试 → 复盘页 → 首页见历史记录**
- 生产环境前后端可访问（Day 7）

### 0.4 产品行为拍板（冻结，2026-05-20）

以下 5 条为最小拍板集的最终答案，实施时必须遵守。

| # | 议题 | 拍板 |
|---|------|------|
| 1 | 第 1 条追问来源 | **A**：第 1 条仅用评分接口返回的 `followup`；用户答完或跳过后，第 2 条才调用 `followup/stream`（SSE） |
| 2 | 「跳过追问」 | 不答**当前**追问；允许跳过第 1 条；若尚有第 2 条可追问则进入第 2 条，否则进入「下一题」流程 |
| 2 | 「下一题」 | 调用 `GET .../questions/next/stream` 生成下一道**主题**；第 5 题主题流程结束后，**同一按钮**改为触发 `POST .../complete`（文案如「结束面试」） |
| 3 | `complete` 前置条件 | **B**：允许提前结束；`total_score` = 已有已评分题目的 **算术平均**（至少 1 题已评分） |
| 4 | health 路径 | **`GET /health`**（仓库根路径，**不在** `/api/v1` 下） |
| 5 | 访客入口 | 打开站点 **自动** `POST /users/guest`；`/login` **纯可选**（仅改昵称/level）；首页「开始面试」**直达** `/setup` |

#### 0.4.1 单题追问状态机（冻结）

```text
[主题 SSE] → 主回答提交 → 评分(含 followup 文本)
  → 展示追问①（来自评分，写入 followup_records index=1，不调 followup/stream）
  → 用户：回答追问① | 跳过追问①
       若跳过或已答追问① 且尚未有追问② → [追问② SSE] → 追问②
  → 用户：回答追问② | 跳过追问②
  → 用户点击「下一题」：
       若当前题号 < 5 → questions/next/stream
       若当前题号 = 5 → POST complete（允许未满 5 题主题时也结束，见拍板 #3）
```

**约束**：
- `followup/stream` **仅用于**生成第 2 条追问（`followup_records.index = 2`）。
- 第 1 条追问文案来自 `ScoreResult.followup`，禁止为第 1 条单独调用 `followup/stream`。

---

## Phase 0 — 前置准备

### Step 0.1 — 确认本地工具链

**指令**：确认已安装 Node.js LTS（20 或 22）、pnpm 9.x、Git；在项目根目录打开终端。

**验证**：
- **命令**：执行 Node 与 pnpm 版本查询，两者均能输出版本号且退出码为 0。

---

### Step 0.2 — 准备密钥与配置模板

**指令**：在 `apps/api` 准备 `.env.example`，列出 `DEEPSEEK_API_KEY`、`DEEPSEEK_BASE_URL`、`DEEPSEEK_MODEL`、`DATABASE_PATH`、`CORS_ORIGIN`、`PORT`、`LOG_LEVEL`。本地复制为 `.env` 并填入真实 DeepSeek Key。在 `apps/web` 准备 `.env.example`，列出 `VITE_API_BASE_URL`（指向本地 API，如 `http://localhost:3000/api/v1`）。

**验证**：
- **命令**：确认 `.env` 已被 git 忽略（存在于 `.gitignore`）。
- **命令**：确认 `.env.example` 可被 git 跟踪且不含真实密钥。

---

## Day 1 — Monorepo 骨架与访客流

### Step 1.1 — 初始化 pnpm Monorepo

**指令**：在项目根创建 pnpm workspace；包含 `apps/web`、`apps/api`、`packages/shared`。根 `package.json` 配置 workspaces 与脚本：`dev`、`dev:web`、`dev:api`、`build`、`lint`、`typecheck`（对各子包递归或过滤执行）。

**验证**：
- **命令**：在根目录安装依赖，退出码 0。
- **命令**：根目录 `pnpm -r exec pwd`（或等效）能列出三个子包路径。

---

### Step 1.2 — 初始化 packages/shared

**指令**：创建共享包，导出：`InterviewMode` 枚举（`bagu` / `project` / `mixed`）、`UserLevel`（`junior` / `mid`）、常量 `INTERVIEW_QUESTION_COUNT = 5`、`ScoreResultSchema`（字段：score 0–100、analysis、suggestion、followup）、`ApiError` 形状（code、message、traceId 可选）、`CreateInterviewSchema`（mode）。web 与 api 均依赖此包。

**验证**：
- **命令**：在 `packages/shared` 执行 typecheck/build（若有），退出码 0。
- **命令**：从 `apps/api` 与 `apps/web` 分别能解析导入 `@ai-interview/shared`（或实际包名），typecheck 无「找不到模块」错误。

---

### Step 1.3 — 初始化 apps/api 最小服务

**指令**：搭建 Express + TypeScript 入口；监听 `PORT`；在 **根路径**（非 `/api/v1`）挂载 `GET /health` 返回简单 JSON（如 status ok）。业务路由挂在 `/api/v1` 下。配置 `tsx` 开发脚本与 `tsup` 生产构建脚本。

**验证**：
- **命令**：启动 API 开发服务后，`GET http://localhost:PORT/health` 返回 200 且 body 含 ok 语义字段。
- **HTTP**：`GET http://localhost:PORT/api/v1/health` 应为 404（除非刻意实现，禁止与拍板冲突）。
- **命令**：`pnpm --filter api build` 成功生成 dist 产物。

---

### Step 1.4 — API 日志与 trace 中间件（基础）

**指令**：按 tech-stack §4.5 接入 `pino` 根 logger、`pino-http` 请求日志、`trace` 中间件（从 `X-Trace-Id` 或 query `traceId` 读取，无则生成），挂载顺序：helmet → cors → pino-http → json parser → trace → 路由 → 全局 error handler。error handler 记录 stack 并返回含 `traceId` 的 JSON 错误体。

**验证**：
- **HTTP**：访问 `/health`，终端出现 request completed 类结构化日志，且含 `traceId` 或 reqId 字段。
- **HTTP**：故意访问不存在的路径，返回 JSON 错误且含 `traceId`；终端有 `[ERROR]` 层级日志。

---

### Step 1.5 — 初始化 apps/web

**指令**：用 Vite 创建 Vue 3 + TypeScript 项目；安装并配置 Vue Router、Pinia、Element Plus（含样式引入）。配置路径别名与 `@ai-interview/shared` 引用。开发代理或 `VITE_API_BASE_URL` 指向本地 API。

**验证**：
- **命令**：`pnpm --filter web dev` 启动后浏览器可打开默认页，无编译错误。
- **命令**：`pnpm --filter web build` 成功。

---

### Step 1.6 — 前端路由骨架

**指令**：创建五条路由及对应空页面组件（可含占位标题）：`/`（首页）、`/login`（访客入口）、`/setup`（面试配置）、`/interview`（面试）、`/result`（复盘）。配置根布局与导航最小链接（若需要）。

**验证**：
- **浏览器**：依次访问五条路径，URL 变化正确且对应页面标题/占位文案显示，无 404、无白屏。
- **浏览器**：刷新任意路由仍正常（若用 history 模式需 dev server 回退配置）。

---

### Step 1.7 — 前端 axios 标准层

**指令**：在 `apps/web/src/api/` 创建 axios 实例（`baseURL` 指向 `/api/v1`，timeout 30s）、请求/响应拦截器（同 tech-stack）。创建空壳 `user.api.ts`、`interview.api.ts`。**健康检查**须用完整 URL 或独立实例访问 `GET /health`（根路径），不得依赖 `baseURL` 拼接。

**验证**：
- **浏览器**：对 `http://localhost:PORT/health`（或 dev 代理等价路径）发起请求；Network 可见响应 200。
- **浏览器**：对任意 `/api/v1` 业务请求，可见 `X-User-Id`（有值时）与 `X-Trace-Id` 请求头。
- **浏览器**：停掉 API 后发起请求，页面出现错误提示且控制台有 `[API ERROR]` 结构输出。

---

### Step 1.8 — Pinia user store 与访客流

**指令**：应用启动时（如 `App.vue` 或路由守卫）：若 localStorage 无 `userId`，**立即**调用 `POST /api/v1/users/guest` 并持久化。`/login` **纯可选**：仅提供昵称与 `level`（`junior`/`mid`）表单，提交后 PATCH 用户；可不访问 `/login` 直接面试。首页「开始面试」跳转 **`/setup`**（不强制经 `/login`）。默认 `level` 为 `junior`。

**验证**：
- **浏览器**：首次打开任意页（如 `/`），自动 guest 请求成功，localStorage 有 `userId`。
- **浏览器**：不访问 `/login`，从首页点「开始面试」进入 `/setup`。
- **浏览器**：访问 `/login` 修改昵称后 PATCH 成功，再回首页可见昵称（若 UI 展示）。
- **HTTP**：用 curl 带 `X-User-Id` 调 PATCH，返回更新后的用户字段。
- **DB**：（若 Step 2.1 已完成）users 表有对应记录；否则本项在 Step 2.3 后补测。

---

## Day 2 — 数据库与用户/面试 CRUD

### Step 2.1 — Drizzle schema 与迁移

**指令**：在 `apps/api` 用 Drizzle 定义四表：`users`、`interviews`、`question_records`、`followup_records`，字段与 design §7.2 一致。配置 `drizzle-kit`；启动时若库不存在则迁移/建表；`data/` 目录 gitignore。

**验证**：
- **命令**：执行迁移命令，退出码 0，生成或使用 `app.db` 文件。
- **DB**：确认四张表存在且列名、类型与 design 一致（含 FK 关系）。

---

### Step 2.2 — 用户 API

**指令**：实现 `POST /api/v1/users/guest`（生成 UUID 用户，level 默认 junior，mode 固定 vue）、`PATCH /api/v1/users/:id`（校验 body：可选 name、level；Zod 校验）。写操作需校验 `X-User-Id` 与路径 id 一致（或 guest 仅允许改自己）。

**验证**：
- **HTTP**：POST guest 返回含 `id` 的 user 对象，状态 201 或 200。
- **HTTP**：PATCH 更新 name/level 后 GET（若有）或 DB 查询字段已更新。
- **HTTP**：无 `X-User-Id` 或 id 不匹配返回 401/403/400（与实现约定一致）。

---

### Step 2.3 — 面试 CRUD API（无 AI）

**指令**：实现 `POST /api/v1/interviews`（body `{ mode }`，mode 枚举校验，status `in_progress`）、`GET /api/v1/interviews`（按 `X-User-Id` 列表，含 id、mode、status、total_score、created_at）、`GET /api/v1/interviews/:id`（详情含嵌套题目与追问，无数据时为空数组）。禁止在本步调用 DeepSeek。

**验证**：
- **HTTP**：创建三场不同 mode 的面试，GET 列表长度为 3 且属于同一 userId。
- **HTTP**：GET 详情返回的 `mode` 与创建时一致，status 为 `in_progress`。
- **HTTP**：用另一 userId 访问他人 interview 返回 404 或 403。

---

### Step 2.4 — 前端 user.api 与 interview.api（CRUD 部分）

**指令**：在 `user.api.ts`、`interview.api.ts` 封装 guest、patch、createInterview、listInterviews、getInterview；页面不在组件内直接调用 axios 实例。

**验证**：
- **浏览器**：从 `/setup` 选择模式（八股/项目/混合）并「开始」，Network 仅见 interview.api 方法触发 POST，成功获得 interviewId 并跳转 `/interview`（interview 页可先占位）。

---

### Step 2.5 — /setup 页配置 UI

**指令**：`/setup` 展示固定文案「Vue 前端（中级）」；三个 mode 单选；确认按钮创建面试。Pinia interview store 保存当前 `interviewId`、`mode`、题号初值。

**验证**：
- **浏览器**：三种 mode 各创建一次，DB 或 GET 详情中 `mode` 字段分别为 bagu、project、mixed。
- **浏览器**：未选 mode 时确认按钮禁用或提示。

---

## Day 3 — 主问题 SSE、作答、同步评分（单题跑通）

### Step 3.1 — DeepSeek 服务封装（非流式）

**指令**：在 `services/deepseek` 实现同步 chat 调用：读取环境变量、超时 60s、失败重试 1 次。实现 `logLLM`：记录 traceId、action、model、prompt/response preview（各截断约 500 字）、latencyMs、success。不在日志中输出 API Key 或完整用户隐私内容。

**验证**：
- **命令**：用临时脚本或测试路由触发一次最短 prompt，终端出现 `[LLM]` 且 `success: true`。
- **命令**：故意错误 Key，出现重试后 `success: false` 的 error 日志。

---

### Step 3.2 — Prompt 模板（出题 + 评分）

**指令**：在 `services/prompt` 创建：系统 Prompt（中文、Vue 面试官、题型比例 50/30/20）；出题 Prompt（注入 level、mode、题号、已出题目摘要）；评分 Prompt（要求仅 JSON，字段对齐 `ScoreResultSchema`）。

**验证**：
- **命令**：对评分 Prompt 的模型返回做 `ScoreResultSchema.safeParse`，合法 JSON 通过，缺字段或多余文本失败。

---

### Step 3.3 — SSE 主问题生成接口

**指令**：实现 `GET /api/v1/interviews/:id/questions/next/stream`：`Content-Type: text/event-stream`，设置 `Cache-Control: no-cache`、`Connection: keep-alive`、`X-Accel-Buffering: no`。事件：`chunk`（增量 text）、`done`（含 questionId、fullText）。流结束后在 DB 写入 `question_records`（index 递增、question_type 符合比例逻辑可先由 Prompt 声明或随机标签）。校验：面试属于当前用户、status 为 in_progress、题号 ≤ 5。

**验证**：
- **HTTP**：用 curl 或 SSE 客户端连接流，收到至少一个 `chunk` 后以 `done` 结束。
- **DB**：对应 interview 新增一条 question_record，`index` 正确。
- **HTTP**：第 6 次请求出题返回 400 或业务错误「已完成 5 题」。

---

### Step 3.4 — 同步评分接口

**指令**：实现 `POST /api/v1/interviews/:id/questions/:qid/answer`，body 含 `answer`（非空）。调用 DeepSeek 评分 + Zod 校验；失败重试 1 次仍失败返回 502。更新 question_record 的 answer_text、score、analysis、suggestion；响应体为 ScoreResult JSON（不走 SSE）。

**验证**：
- **HTTP**：提交回答后响应含 score（0–100 整数）、analysis、suggestion、followup 字符串。
- **DB**：对应记录字段已持久化。
- **HTTP**：对已完成面试或不存在 qid 提交返回 400/404。
- **日志**：每次评分有 `action: score` 的 LLM 日志且带 traceId。

---

### Step 3.5 — 前端 useSSE 与 interview 页（单题）

**指令**：实现 `composables/useSSE`：通过 Query 传递 traceId、userId；监听 chunk 拼接展示、done 回调。`/interview` 页布局：进度「第 n/5 题」、AI 问题区（流式）、Markdown 作答区（md-editor-v3 或等价）、提交按钮、评分展示区。进入页自动请求下一题 SSE；提交走 `interview.api` 评分接口。

**验证**：
- **浏览器**：进入 interview 后问题区逐字或逐段出现，完成后停止 loading。
- **浏览器**：提交回答后评分区展示分数与 analysis/suggestion，且无页面刷新。
- **浏览器**：Network 中 SSE 与 POST answer 均带 trace 相关参数/头；REST 不用于 SSE。

---

## Day 4 — 追问、skip/next、5 题状态机

### Step 4.1 — SSE 追问接口（仅第 2 条）

**指令**：实现 `GET /api/v1/interviews/:id/questions/:qid/followup/stream`：**仅用于**生成第 2 条追问。前置条件：该题主回答已提交且评分完成；第 1 条追问记录已存在（来自评分 `followup`）；第 2 条尚未生成。`done` 时创建 `followup_records`（**index = 2**）。禁止在本接口为 index=1 生成追问。

**验证**：
- **HTTP**：满足前置条件时请求流，收到 chunk + done，DB 中新增 index=2 记录。
- **HTTP**：主回答未提交时请求，返回 400。
- **DB**：同一题 followup_records 的 index 仅为 1 与 2，且 index=1 的文本与评分返回的 followup 一致。

---

### Step 4.2 — 追问回答与跳过

**指令**：评分成功后，用返回的 `followup` **同步**创建 `followup_records`（index=1），前端展示追问①。实现 `POST .../followup/:fid/answer`、`POST .../skip-followup`。**跳过追问**：不答当前条；跳过追问①后若尚无追问②，应允许触发追问② SSE；跳过追问②（或仅存在一条且已跳过）后，可进入「下一题」。**禁止**为追问①调用 `followup/stream`。

**验证**：
- **HTTP**：提交主回答后，不调用 followup/stream 即可在 DB 看到 index=1 的 followup_text。
- **HTTP**：跳过追问①后调用 followup/stream，生成 index=2。
- **HTTP**：追问回答后 DB 有 answer_text；跳过后当前条 answer_text 可为空。
- **浏览器**：可跳过追问①；跳过追问②后「下一题」可点击。

---

### Step 4.3 — 下一题状态机（后端）

**指令**：按 §0.4.1 固化状态迁移。`questions/next/stream` 仅在当前题追问阶段结束后可调用（已答或已跳过当前可跳过追问）。第 5 题主题完成后，`next/stream` 返回 400；应走 `complete`。允许存在 **少于 5 条** `question_records` 时调用 `complete`（拍板 #3）。

**验证**：
- **HTTP**：完整 5 题流程后第 6 次 `next/stream` 失败。
- **HTTP**：仅完成 2 题主题与评分后 `complete` 成功，`total_score` 为 2 题平均。
- **HTTP**：未提交主问时 `followup/stream` 返回 400。

---

### Step 4.4 — 前端追问区与按钮

**指令**：评分后展示追问①（评分 `followup`）；提供追问作答、「跳过追问」。追问①处理完后，按需 SSE 加载追问②。按钮逻辑（冻结）：
- **下一题**（题号 1–4，当前题追问阶段结束后）：`next/stream`
- **结束面试**（当前题追问阶段结束后可见；题号 5 时替代「下一题」）：`POST complete` → 跳转 `/result` 并携带 `interviewId`（query 或 store，记入 architecture.md）

**验证**：
- **浏览器**：追问①展示时 Network **无** followup/stream。
- **浏览器**：跳过追问①后出现追问②流式内容，或可直接点「下一题」。
- **浏览器**：仅完成 2 题后，在追问阶段结束点「结束面试」，complete 成功并进入 result。
- **浏览器**：满 5 题流程结束后，「结束面试」行为与上一项一致。

---

## Day 5 — 复盘、结果页、历史列表

### Step 5.1 — 完成面试与复盘生成

**指令**：实现 `POST /api/v1/interviews/:id/complete`：status → `completed`；**允许提前结束**（至少 1 题已有 score）。`total_score` = 已有 score 记录的 **算术平均**（非 5 题固定分母）。生成 `summary`（JSON）：总分、各题摘要（题面、回答摘要、得分）、聚合问题点（analysis/suggestion）。将规则记入 `architecture.md`。

**验证**：
- **HTTP**：complete 后 GET 详情 status 为 completed，total_score 等于手算平均值。
- **DB**：`summary` 非空且可解析。
- **HTTP**：重复 complete 返回 400 或幂等成功（二选一并测试）。

---

### Step 5.2 — /result 复盘页

**指令**：`/result` 根据 interviewId 展示总分、逐题卡片（题面、得分、薄弱点）、无图表。使用 markdown-it 渲染需要的只读片段（若有）。

**验证**：
- **浏览器**：完成面试后进入 `/result`，内容与 API 详情 summary 一致。
- **浏览器**：直接访问无 interviewId 时友好提示并引导回首页。

---

### Step 5.3 — 首页历史列表

**指令**：`/` 展示当前用户历史面试卡片：时间、mode 中文标签、total_score、status；点击进入 `/result` 或详情。空状态文案引导「开始面试」。

**验证**：
- **浏览器**：完成至少 2 场面试后首页列表 ≥ 2 条，分数与模式正确。
- **浏览器**：访客刷新后仍能通过 localStorage userId 看到历史（永久保存）。

---

## Day 6 — 健壮性、三种模式、工程收尾

### Step 6.1 — AI 与 API 错误体验

**指令**：前端对 502/408/504/5xx 有明确文案；SSE 断开显示重试按钮；提交回答时按钮 loading 防重复提交。后端 502 体含 `traceId`。DeepSeek 解析 JSON 失败走重试后仍失败返回 502。

**验证**：
- **浏览器**：模拟断网或错误 Key，出现约定提示且可重试。
- **HTTP**：非法评分 JSON（可用 mock）最终 502，body 含 traceId。

---

### Step 6.2 — 三种面试模式联调

**指令**：分别用 bagu、project、mixed 各跑通完整 5 题；Prompt 中体现 mode 差异；question_type 字段合理（bagu/project/scenario）。

**验证**：
- **浏览器**：三场面试题面语义有明显模式差异（人工抽检即可）。
- **DB**：question_records 的 `question_type` 三种值均出现。

---

### Step 6.3 — CORS 与安全头

**指令**：cors 仅允许 `CORS_ORIGIN` 与本地开发源；helmet 启用；生产关闭多余 powered-by 信息。

**验证**：
- **浏览器**：从 web dev origin 调 API 无 CORS 错误。
- **HTTP**：响应头含 helmet 相关安全头（如 `X-Content-Type-Options`）。

---

### Step 6.4 — ESLint、Prettier、GitHub Actions

**指令**：根目录配置 ESLint flat + Prettier；CI workflow 在 push/PR 时执行 `pnpm install`、`pnpm lint`、`pnpm typecheck`。

**验证**：
- **命令**：本地 `pnpm lint`、`pnpm typecheck` 退出码 0。
- **CI**：推送后 Actions 绿灯（或本地 `act` 若可用）。

---

### Step 6.5 — 可选速率限制

**指令**：（可选）对 `POST /users/guest` 或 AI 路由加 express-rate-limit，防止短时间大量刷接口。

**验证**：
- **HTTP**：短时间超限请求返回 429（若本步实现）；未实现则跳过。

---

## Day 7 — 部署与文档

### Step 7.1 — 生产构建验证

**指令**：本地分别执行 web、api 生产构建；api 使用 dist 启动；web 使用 preview 或静态服务；`VITE_API_BASE_URL` 指向生产 API 地址进行冒烟。

**验证**：
- **命令**：`pnpm -r build` 全部成功。
- **浏览器**：preview 环境下能创建访客并完成 1 题（可 mock AI 若省成本，但推荐真实 Key 测一道）。

---

### Step 7.2 — 部署后端到 Render

**指令**：创建 Render Web Service，根目录 `apps/api`；配置环境变量；挂载 Persistent Disk 到 `data/`，`DATABASE_PATH` 指向磁盘路径；启动命令运行 dist。确认 SSE 响应头在生产可用。

**验证**：
- **HTTP**：生产 `/health` 200。
- **HTTP**：生产环境跑一次 SSE 出题，流式正常结束。
- **DB**：磁盘上 `app.db` 在重启后仍存在（创建用户后重启服务再查）。

---

### Step 7.3 — 部署前端到 Vercel

**指令**：Vercel 项目指向 `apps/web`；配置 `VITE_API_BASE_URL` 为 Render API 的 `/api/v1`；构建命令与输出目录符合 Vite 默认。

**验证**：
- **浏览器**：公网 URL 打开首页无报错。
- **浏览器**：公网完成访客创建 → 配置 → 进入 interview（至少健康检查与 guest 成功）。

---

### Step 7.4 — 更新 CORS 与端到端验收

**指令**：将 Render 上 `CORS_ORIGIN` 设为 Vercel 域名；全链路再测：访客 → setup → 5 题 → result → 首页历史。

**验证**：
- **浏览器**：生产环境完整走通 5 题面试，result 页分数正确，首页可见记录。
- **日志**：Render 日志中可凭 traceId 找到对应 request 与 LLM 条目。

---

### Step 7.5 — README 与仓库卫生

**指令**：编写 README：项目简介、架构图文字说明、本地启动步骤、环境变量表、生产 URL、已知限制（Render 休眠、无语音等）。确认 `data/*.db`、`.env` 未入库。

**验证**：
- **命令**：新克隆仓库者按 README 步骤可在 30 分钟内跑起 dev（假设已有 Key）。
- **命令**：`git status` 无 `.env` 与 `app.db` 待提交。

---

## 附录 A — 全链路冒烟检查表（最终验收）

在 **生产或本地 dev** 执行一次，全部勾选即 v1 交付：

| # | 检查项 | 通过 |
|---|--------|------|
| 1 | 访客进入，无邮箱注册，localStorage 有 userId | ☐ |
| 2 | setup 选 mixed，创建 interview 成功 | ☐ |
| 3 | 第 1 题 SSE 流式显示主问题 | ☐ |
| 4 | Markdown/代码块回答提交成功 | ☐ |
| 5 | 同步返回 score + analysis + suggestion + followup | ☐ |
| 6 | 完成 1~2 个追问或 skip | ☐ |
| 7 | 重复至第 5 题，进度显示 5/5 | ☐ |
| 8 | complete 后 total_score = 已有题算术平均（可不足 5 题） | ☐ |
| 9 | /result 展示总分与逐题摘要 | ☐ |
| 10 | 首页历史列表含本场记录 | ☐ |
| 11 | axios 请求带 X-Trace-Id，后端日志可搜 | ☐ |
| 12 | 无 DeepSeek Key 出现在前端 Network/源码 | ☐ |

---

## 附录 B — 明确不在本计划内的工作

以下若出现在指令中视为 **范围蔓延**，应拒绝执行：

- 语音、简历上传/解析、学习路径、图表、PDF 导出  
- 邮箱注册、JWT、OAuth、会话恢复  
- 英文语言切换、题库表、用户自备 API Key  
- 微服务拆分、Redis、Postgres、Kubernetes  

---

## 附录 C — 文档修订

| 版本 | 日期 | 说明 |
|------|------|------|
| v1.0 | 2026-05-20 | 初版：对齐 design v1.0 + tech-stack v1.1，无代码分步指令 |
| v1.0.1 | 2026-05-20 | 文档迁入 `memory-bank/`；补充路径约定 |
| v1.0.2 | 2026-05-20 | 最小拍板集 5 条 + §0.4.1 追问状态机；同步 Day 1/4/5 步骤 |
