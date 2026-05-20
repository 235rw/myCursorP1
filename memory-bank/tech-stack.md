# 技术栈推荐（Tech Stack）

**项目名称**：AI Interview Copilot  
**版本**：v1.1（工程化补强）  
**文档日期**：2026-05-20  
**依据**：[design-document.md](./design-document.md)（Design Freeze）  
**实施**：[implementation-plan.md](./implementation-plan.md)  
**文档路径**：`memory-bank/tech-stack.md`  

---

## 1. 选型原则

| 原则 | 说明 |
|------|------|
| **简单** | 组件少、概念少、7 天能写完；避免微服务、ORM 过重、自建鉴权 |
| **健壮** | 类型贯通、输入校验、AI 输出可解析、SSE/错误有统一处理 |
| **可观测** | 标准 HTTP 层 + 分层日志 + **traceId** 前后端贯穿 |
| **可讲** | 面试能说明：API 统一管理、LLM 调用可追溯、为何 SQLite |
| **对齐冻结** | 不替换已冻结主栈（Vue3 / Express / SQLite / DeepSeek / Element Plus） |

---

## 2. 架构评审结论（甲方 / 面试官视角）

### 2.1 已达标（v1.0 基础）

| 维度 | 评价 |
|------|------|
| **可交付工程** | Monorepo、分层、shared schema、SSE 链路明确 → 非 Demo |
| **系统思维** | Key 不暴露、Zod 校验 AI JSON、面试状态机、SQLite 持久化 → 轻后端产品系统 |
| **7 天可落地** | 栈克制，无 JWT/Redis/微服务 |

### 2.2 v1.1 补强项（本版补齐）

| 缺口 | 风险（评审会追问） | v1.1 方案 |
|------|-------------------|-----------|
| HTTP 层分散 | 「API 怎么统一管理？错误怎么处理？」 | **axios 标准分层**（仅 REST） |
| 日志偏轻 | 「线上 AI 失败怎么查？」 | **pino 三层日志** + traceId |

### 2.3 升级后的产品形态

```text
❌ 工程化前端项目 + 零散 fetch 调用

✅ AI Interview Engine
     + 标准 HTTP 抽象层（axios）
     + 可观测日志系统（Request / LLM / Error）
```

---

## 3. 总览（推荐栈 v1.1）

```text
┌─────────────────────────────────────────────────────────────┐
│  apps/web          Vue 3 + Vite + TS + Pinia + Vue Router   │
│                    Element Plus + md-editor-v3              │
│                    axios（REST）+ EventSource（SSE）         │
│                    api/ 分层：instance → interceptor → *.api │
├─────────────────────────────────────────────────────────────┤
│  apps/api          Express + TypeScript (tsx / tsup)        │
│                    Drizzle + better-sqlite3 + Zod           │
│                    pino + pino-http（Request Log）           │
│                    logger/llm + logger/error（LLM / Error）   │
│                    原生 fetch → DeepSeek + SSE 转发          │
├─────────────────────────────────────────────────────────────┤
│  packages/shared   类型 + Zod Schema + ApiError 结构         │
├─────────────────────────────────────────────────────────────┤
│  可观测            X-Trace-Id：web 生成 → api 全链路复用        │
│  工程              pnpm workspaces + ESLint + Prettier       │
│  部署              Vercel (web) + Render (api + SQLite)      │
└─────────────────────────────────────────────────────────────┘
```

---

## 4. 分层推荐明细

### 4.1 仓库与工程化

| 类别 | 推荐 | 版本建议 | 理由 |
|------|------|----------|------|
| 包管理 | **pnpm** | 9.x | Monorepo workspaces 成熟、安装快 |
| 仓库结构 | **pnpm workspaces** | — | 符合 design §9.2 |
| 语言 | **TypeScript** | 5.4+ | 前后端 + shared 一套类型 |
| 代码规范 | **ESLint** + **Prettier** | 9.x / 3.x | 统一风格 |
| CI | **GitHub Actions** | — | `lint` + `typecheck` |

---

### 4.2 前端（apps/web）

| 类别 | 推荐 | 理由 |
|------|------|------|
| 框架 | **Vue 3** + **Vite** | 设计冻结 |
| 路由 / 状态 | **Vue Router** 4 + **Pinia** | 5 路由 + 面试态 |
| UI | **Element Plus** | 设计冻结 |
| **REST HTTP** | **axios** | 行业标准抽象；interceptor 统一鉴权与错误 |
| **流式** | **原生 EventSource** | SSE 不走 axios；`composables/useSSE.ts` 单独封装 |
| Markdown | **md-editor-v3** + **markdown-it** | 作答 + 复盘展示 |
| 工具 | **@vueuse/core** | localStorage 等 |

#### 为何不混用 ofetch？

| 能力 | 选型 | 说明 |
|------|------|------|
| REST | axios | 统一 instance、拦截器、业务 `*.api.ts` |
| SSE | EventSource | 浏览器原生流式协议，axios 不适用 |

> **原则**：REST 与 SSE 分通道，但共用 **X-User-Id**、**X-Trace-Id** 约定。

---

### 4.3 前端 HTTP 标准落地（axios）

#### 目录结构

```text
apps/web/src/api/
├── axios.ts           # axios 实例
├── interceptor.ts     # 请求/响应拦截器
├── types.ts           # ApiError、通用响应类型
├── user.api.ts        # 访客 / 用户
└── interview.api.ts   # 面试 CRUD、评分提交
```

#### 安装

```bash
pnpm add axios --filter web
```

#### axios 实例

```ts
// api/axios.ts
import axios from "axios";

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: 30_000,
  headers: { "Content-Type": "application/json" },
});
```

#### 请求拦截器（鉴权 +  traceId）

```ts
// api/interceptor.ts
import type { AxiosError, InternalAxiosRequestConfig } from "axios";
import { ElMessage } from "element-plus";
import { http } from "./axios";

http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const userId = localStorage.getItem("userId");
  if (userId) config.headers["X-User-Id"] = userId;

  // 每次请求生成 traceId，便于与后端日志对齐
  config.headers["X-Trace-Id"] = crypto.randomUUID();
  return config;
});
```

#### 响应拦截器（错误分层）

```ts
http.interceptors.response.use(
  (res) => res.data, // 业务层直接拿 data
  (err: AxiosError<{ code?: string; message?: string }>) => {
    const status = err.response?.status;
    const body = err.response?.data;
    const message = body?.message ?? err.message ?? "网络异常";

    // 分层处理（可按 status 扩展）
    if (status === 408 || status === 504) {
      ElMessage.error("请求超时，请重试");
    } else if (status === 502) {
      ElMessage.error("AI 服务暂时不可用");
    } else if (status && status >= 500) {
      ElMessage.error("服务器错误");
    } else {
      ElMessage.warning(message);
    }

    console.error("[API ERROR]", {
      url: err.config?.url,
      status,
      traceId: err.config?.headers?.["X-Trace-Id"],
      body,
    });

    return Promise.reject(err);
  },
);
```

#### 业务 API 示例

```ts
// api/interview.api.ts
import { http } from "./axios";
import type { CreateInterviewInput, ScoreResult } from "@ai-interview/shared";

export const interviewApi = {
  create: (body: CreateInterviewInput) =>
    http.post<{ id: string }>("/interviews", body),

  submitAnswer: (interviewId: string, qid: string, answer: string) =>
    http.post<ScoreResult>(
      `/interviews/${interviewId}/questions/${qid}/answer`,
      { answer },
    ),

  list: () => http.get("/interviews"),
};
```

#### SSE 与 traceId 对齐

```ts
// composables/useSSE.ts
export function openInterviewSSE(url: string) {
  const traceId = crypto.randomUUID();
  const userId = localStorage.getItem("userId") ?? "";
  const qs = new URLSearchParams({ traceId, userId });
  return new EventSource(`${url}?${qs.toString()}`);
}
```

> 后端 SSE 路由同时支持 Header 或 Query 中的 `traceId`（Render 部分代理对 EventSource Header 支持有限，Query 更稳）。

#### 评审可讲要点

- 统一 API 层，业务页面不直接 `fetch`
- **X-User-Id** + **X-Trace-Id** 贯穿 REST/SSE
- 响应拦截器做 **错误分层** + UI 提示 + 控制台结构化输出

---

### 4.4 后端（apps/api）

| 类别 | 推荐 | 理由 |
|------|------|------|
| 框架 | **Express** 4.x | 设计冻结 |
| 执行 | 开发 **tsx**，生产 **tsup** | 快速迭代 + 可部署 bundle |
| 校验 | **Zod** | 入参 + AI 评分 JSON |
| 数据库 | **Drizzle** + **better-sqlite3** | 轻量 ORM + 单文件 DB |
| 安全 | **helmet** + **cors** | 基础加固 |
| 限流 | **express-rate-limit** | 可选，防刷 |

**Express 中间件顺序（冻结）**：

```text
helmet
  → cors
  → pino-http（Request Log）
  → express.json()
  → trace middleware（注入 req.traceId）
  → routes
  → error handler（Error Log）
```

---

### 4.5 日志系统（工程级 · 三层）

#### 依赖

```bash
pnpm add pino pino-http --filter api
pnpm add -D pino-pretty --filter api   # 仅 dev 美化输出
```

#### 日志分层

| 层级 | 类型 | 内容 | 实现 |
|------|------|------|------|
| ① | **Request Log** | method, url, userId, traceId, status, duration | `pino-http` |
| ② | **LLM Log** | prompt 摘要, response 摘要, model, latency, tokens(可选) | `logger/llm.ts` |
| ③ | **Error Log** | error, stack, traceId, context | `errorHandler` + `logger.error` |

#### 基础 logger

```ts
// src/logger/index.ts
import pino from "pino";

export const baseLogger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  ...(process.env.NODE_ENV === "development" && {
    transport: { target: "pino-pretty", options: { colorize: true } },
  }),
});
```

#### ① Request Log（pino-http）

```ts
// src/middleware/requestLogger.ts
import pinoHttp from "pino-http";
import { baseLogger } from "../logger";

export const requestLogger = pinoHttp({
  logger: baseLogger,
  genReqId: (req) =>
    (req.headers["x-trace-id"] as string) || crypto.randomUUID(),
  customProps: (req) => ({
    userId: req.headers["x-user-id"],
    traceId: req.id,
  }),
  serializers: {
    req: (req) => ({ method: req.method, url: req.url }),
    res: (res) => ({ statusCode: res.statusCode }),
  },
});
```

挂载：

```ts
app.use(requestLogger);
```

输出字段示例：

```json
{
  "level": 30,
  "msg": "request completed",
  "req": { "method": "POST", "url": "/api/v1/interviews/xxx/answer" },
  "res": { "statusCode": 200 },
  "userId": "uuid",
  "traceId": "uuid",
  "responseTime": 842
}
```

#### traceId 中间件（与前端对齐）

```ts
// src/middleware/trace.ts
import type { Request, Response, NextFunction } from "express";

declare global {
  namespace Express {
    interface Request {
      traceId: string;
    }
  }
}

export function traceMiddleware(req: Request, _res: Response, next: NextFunction) {
  req.traceId =
    (req.headers["x-trace-id"] as string) ||
    (req.query.traceId as string) ||
    crypto.randomUUID();
  next();
}
```

#### ② LLM Log（核心亮点）

```ts
// src/logger/llm.ts
import { baseLogger } from "./index";

const llmLogger = baseLogger.child({ layer: "llm" });

export function logLLM(payload: {
  traceId: string;
  interviewId?: string;
  action: "generate_question" | "score" | "followup";
  model: string;
  promptPreview: string;   // 截断前 500 字，避免日志爆炸
  responsePreview: string;
  latencyMs: number;
  tokens?: { prompt?: number; completion?: number };
  success: boolean;
}) {
  llmLogger.info(payload, "[LLM]");
}
```

在 `services/deepseek.ts` 调用前后：

```ts
const start = Date.now();
try {
  const result = await callDeepSeek(...);
  logLLM({
    traceId: req.traceId,
    action: "score",
    model: DEEPSEEK_MODEL,
    promptPreview: prompt.slice(0, 500),
    responsePreview: JSON.stringify(result).slice(0, 500),
    latencyMs: Date.now() - start,
    success: true,
  });
  return result;
} catch (e) {
  logLLM({ ..., success: false, latencyMs: Date.now() - start });
  throw e;
}
```

> **生产注意**：完整 prompt 含用户回答，日志仅存 **preview**；禁止把 API Key 写入日志。

#### ③ Error Log

```ts
// src/middleware/errorHandler.ts
import type { Request, Response, NextFunction } from "express";
import { baseLogger } from "../logger";

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  baseLogger.error(
    {
      layer: "error",
      traceId: req.traceId,
      userId: req.headers["x-user-id"],
      path: req.path,
      err: { message: err.message, stack: err.stack },
    },
    "[ERROR]",
  );

  res.status(500).json({
    code: "INTERNAL_ERROR",
    message: "服务器错误",
    traceId: req.traceId,
  });
}
```

#### 日志级别约定

| level | 场景 |
|-------|------|
| `info` | 正常请求完成、LLM 成功 |
| `warn` | Zod 校验失败、AI JSON 解析重试 |
| `error` | 未捕获异常、DeepSeek 重试后仍失败 |

#### v1 不做的日志能力（v1.1 backlog）

- ELK / Loki 集中采集
- 前端埋点平台
- 完整 prompt 落库（合规与体积）

---

### 4.6 数据库

| 类别 | 推荐 |
|------|------|
| 引擎 | **SQLite** |
| 驱动 | **better-sqlite3** |
| ORM | **Drizzle ORM** + **drizzle-kit** |
| 路径 | `DATABASE_PATH=./data/app.db`（Render Persistent Disk） |

---

### 4.7 AI 集成

| 类别 | 推荐 |
|------|------|
| 模型 | **deepseek-chat** |
| 调用 | 服务端 **原生 fetch**（流式 ReadableStream） |
| 结构化评分 | **Zod** + 失败重试 1 次 |
| 可观测 | 每次调用 **`logLLM`**，带 `traceId` |

---

### 4.8 共享包（packages/shared）

| 内容 | 说明 |
|------|------|
| Zod Schema | `ScoreResultSchema`、`CreateInterviewSchema` |
| 类型 | `z.infer<typeof Schema>` |
| **ApiError** | `{ code: string; message: string; traceId?: string }` 前后端一致 |

---

## 5. 目录与脚本约定（v1.1）

```text
/
├── apps/
│   ├── web/
│   │   └── src/
│   │       ├── api/              # axios 标准层
│   │       ├── composables/      # useSSE, useLocalUser
│   │       ├── stores/
│   │       └── views/
│   └── api/
│       └── src/
│           ├── logger/           # index, llm
│           ├── middleware/       # requestLogger, trace, errorHandler
│           ├── routes/
│           ├── services/         # deepseek（内嵌 logLLM）
│           └── db/
├── packages/shared/
├── memory-bank/
│   ├── design-document.md
│   ├── tech-stack.md
│   ├── implementation-plan.md
│   ├── progress.md
│   └── architecture.md
└── pnpm-workspace.yaml
```

---

## 6. 关键依赖版本

### 6.1 apps/web

| 包 | 建议版本 |
|----|----------|
| vue | ^3.5 |
| vue-router | ^4.4 |
| pinia | ^2.2 |
| element-plus | ^2.8 |
| vite | ^6.0 |
| **axios** | **^1.7** |
| md-editor-v3 | ^5.0 |
| markdown-it | ^14.0 |
| @vueuse/core | ^11.0 |

### 6.2 apps/api

| 包 | 建议版本 |
|----|----------|
| express | ^4.21 |
| drizzle-orm | ^0.38 |
| better-sqlite3 | ^11.0 |
| zod | ^3.24 |
| **pino** | **^9.0** |
| **pino-http** | **^10.0** |
| pino-pretty | ^13.0（dev） |
| helmet / cors | ^8 / ^2.8 |

---

## 7. 部署栈

| 组件 | 平台 |
|------|------|
| 前端 | Vercel |
| 后端 | Render + Persistent Disk |
| 日志 | v1  stdout（Render 控制台查看）；结构化为 JSON 便于后续接入 Loki |

**SSE 响应头**（不变）：

```ts
res.setHeader("Content-Type", "text/event-stream");
res.setHeader("Cache-Control", "no-cache");
res.setHeader("Connection", "keep-alive");
res.setHeader("X-Accel-Buffering", "no");
```

---

## 8. 与设计文档的对应关系

| design-document | 本栈实现 |
|-----------------|----------|
| `X-User-Id` | axios 请求拦截器 + SSE Query |
| SSE 题目/追问 | EventSource（`useSSE`） |
| 同步评分 JSON | `interview.api.ts` + Zod |
| 错误提示 / 重试 | axios 响应拦截器 + Error Log |
| API Key 服务端 | DeepSeek 仅在 `apps/api` |
| 无 JWT | 不引入 auth 库 |

---

## 9. 健壮性清单（落地必做）

**数据与安全**

- [ ] 所有 API 入参 **Zod** 校验
- [ ] `ScoreResultSchema.safeParse`，失败重试 1 次
- [ ] `DEEPSEEK_API_KEY` 仅 Render 环境变量
- [ ] SQLite 不入 git

**HTTP 层**

- [ ] 业务代码只通过 `*.api.ts` 访问 REST
- [ ] 请求自动带 `X-User-Id`、`X-Trace-Id`
- [ ] 响应拦截器统一 `ElMessage` + `reject`
- [ ] SSE 携带同一 `traceId` 约定

**日志**

- [ ] `pino-http` 记录每条 REST 的 duration / status
- [ ] 每次 DeepSeek 调用 `logLLM`（preview 截断）
- [ ] `errorHandler` 输出 stack + traceId
- [ ] 502 响应 body 可含 `traceId` 供用户反馈

**业务**

- [ ] 面试状态机后端校验
- [ ] SSE 断线可重试

---

## 10. 曾考虑的替代方案

| 场景 | 替代 | 不选原因 |
|------|------|----------|
| REST 客户端 | ofetch | 评审认知弱；缺 interceptor 生态 |
| REST 与 SSE 统一 axios | — | axios 不支持 SSE 流 |
| 日志 | console only | 无法按 traceId 串联排障 |
| 日志 | Winston | pino 性能更好、JSON 默认 |
| 前端日志上报 | Sentry | v1 范围外，traceId 已够演示 |

---

## 11. 面试叙述话术（v1.1）

> 这是 **AI 面试训练引擎**，不是聊天 Demo。前端用 **axios 分层** 管理 REST：instance、拦截器注入 `X-User-Id` 和 **traceId**，响应层做错误分级；SSE 走 **EventSource** 但共用同一 trace 约定。后端 **Express + SQLite**，DeepSeek Key 只在服务端。可观测上做了 **三层日志**：`pino-http` 打请求、`logLLM` 打每次模型调用的延迟与摘要、全局 error handler 打 stack 并回传 traceId。评分 JSON 用 **Zod** 校验，保证复盘数据稳定。

---

## 12. 文档修订记录

| 版本 | 日期 | 说明 |
|------|------|------|
| v1.0 | 2026-05-20 | 初版推荐栈 |
| v1.1 | 2026-05-20 | 架构评审补强：axios 标准层 + 三层日志 + traceId |
| v1.1.1 | 2026-05-20 | 迁入 `memory-bank/`；目录树与实施计划链接更新 |

---

**下一步**：按 [implementation-plan.md](./implementation-plan.md) 执行；Monorepo 代码路径（如 `apps/web/src/api/`）均相对于**仓库根目录**。
