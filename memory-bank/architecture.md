# Architecture（运行时架构笔记）

**项目**：AI Interview Copilot  
**说明**：实施过程中沉淀的技术决策；与 [implementation-plan.md](./implementation-plan.md) §0.4 保持一致。

---

## 1. API 路径约定

| 类型 | 路径 | 说明 |
|------|------|------|
| 健康检查 | `GET /health` | 根路径，**不属于** `/api/v1` |
| 业务 API | `/api/v1/*` | 见 design-document §8 |

前端 axios `baseURL` 仅指向 `/api/v1`；探测健康需单独请求 `/health`。

---

## 2. 访客与路由

- 应用启动：无 `userId` → 自动 `POST /api/v1/users/guest`
- `/login`：可选，仅 PATCH 昵称与 `level`
- 首页「开始面试」→ `/setup`（不经 `/login`）
- 复盘页：`/result?interviewId=<uuid>`（实施时确认）

---

## 3. 单题追问状态机（冻结）

1. `questions/next/stream` → 主题  
2. `POST .../answer` → 评分 JSON（含 `followup`）  
3. 追问①：文本来自评分，持久化 `followup_records.index = 1`，**不**调用 `followup/stream`  
4. 用户回答或跳过追问①  
5. 若需要追问②：`followup/stream` → `followup_records.index = 2`  
6. 用户回答或跳过追问②  
7. 「下一题」→ `next/stream`（题号 &lt; 5）  
8. 当前题追问阶段结束 → 题号 &lt; 5：「下一题」→ `next/stream`；题号 = 5 或用户点「结束面试」→ `complete`  

**跳过**：不答当前条；可跳过追问①；跳过①后进入追问② SSE 或下一题/结束。

**UI 按钮**：
- 题号 1–4：追问阶段结束后显示「下一题」
- 任意题号：追问阶段结束后显示「结束面试」（支持提前 complete）
- 题号 5：追问阶段结束后以「结束面试」为主（不显示「下一题」）

---

## 4. complete 与总分

- **允许提前结束**（≥1 题已评分）  
- `total_score` = 已有 `question_records.score` 的 **算术平均**  
- `summary`：JSON，字段在实施时于本文档 §5 补全

---

## 5. summary JSON schema（待实施时填写）

实施 Step 5.1 后在此记录最终字段名与示例。

---

## 6. Monorepo 目录与文件职责（随实施更新）

### 6.1 仓库根目录

| 路径 | 作用 |
|------|------|
| `package.json` | 根脚本：`dev` / `dev:web` / `dev:api` / `build` / `lint` / `typecheck`；不发布 npm |
| `pnpm-workspace.yaml` | 声明 `apps/*`、`packages/*` 为 pnpm workspace 成员 |
| `pnpm-lock.yaml` | 锁定全仓库依赖版本 |
| `.gitignore` | 忽略 `node_modules`、`.env`、`dist`、`*.db` 等 |
| `memory-bank/` | 产品与设计文档、进度、架构笔记（非运行时代码） |

### 6.2 memory-bank/

| 文件 | 作用 |
|------|------|
| `design-document.md` | 产品需求与 API/数据模型冻结说明 |
| `tech-stack.md` | 技术选型（Vue、Express、SQLite、axios、pino 等） |
| `implementation-plan.md` | 分步实施指令与验收标准 |
| `progress.md` | 每步完成情况，供后续开发者接续 |
| `architecture.md` | 本文件：架构决策 + 目录/文件职责 |

### 6.3 packages/shared（`@ai-interview/shared`）

**职责**：前后端共享的 **类型与 Zod Schema 单一数据源**，避免 API 契约漂移。

| 路径 | 作用 |
|------|------|
| `package.json` | 包名、`exports` 指向 `dist/`、`zod` 依赖 |
| `tsconfig.json` | 编译到 `dist/`，生成 `.d.ts` |
| `src/constants.ts` | `INTERVIEW_QUESTION_COUNT = 5` |
| `src/enums.ts` | `InterviewMode`、`UserLevel`、`QuestionType` 的 Zod 枚举与类型 |
| `src/schemas/score-result.ts` | `ScoreResultSchema`（评分 + 追问①文案 `followup`） |
| `src/schemas/interview.ts` | `CreateInterviewSchema`（创建面试 `{ mode }`） |
| `src/schemas/api-error.ts` | `ApiErrorSchema`（统一错误体） |
| `src/index.ts` | 对外 barrel 导出 |
| `dist/` | 构建产物（gitignore），供 Node 运行时 `import` |

**消费方式**：
- **api**：校验请求体、解析 AI 评分 JSON
- **web**：类型提示、可选的前端校验

开发期 `apps/*/tsconfig` 通过 `paths` 指向 `packages/shared/src`，`typecheck` 无需先 build；发布/运行前需 `pnpm --filter @ai-interview/shared build`。

### 6.4 apps/api（`@ai-interview/api`）— Step 1.1 占位，1.3 起实现

| 路径 | 作用 |
|------|------|
| `package.json` | 依赖 `workspace:*` 的 `@ai-interview/shared` |
| `tsconfig.json` | API 包 TypeScript 配置 + shared 路径映射 |
| `src/check-shared.ts` | Step 1.2 导入验证（无业务逻辑） |

后续将新增：`src/index.ts`（Express 入口）、`logger/`、`middleware/`、`routes/`、`services/`、`db/`。

### 6.5 apps/web（`@ai-interview/web`）— Step 1.1 占位，1.5 起实现

| 路径 | 作用 |
|------|------|
| `package.json` | 依赖 `@ai-interview/shared` |
| `tsconfig.json` | Web 包 TS 配置 + shared 路径映射 |
| `src/check-shared.ts` | Step 1.2 导入验证 |

后续将新增：Vite 配置、`src/api/`（axios）、`stores/`、`views/`、`composables/useSSE.ts` 等。

---

## 7. 修订记录

| 日期 | 说明 |
|------|------|
| 2026-05-20 | 初始：拍板集 5 条 + 追问状态机 |
| 2026-05-20 | §6：Step 1.1 Monorepo + Step 1.2 shared 包目录说明 |
