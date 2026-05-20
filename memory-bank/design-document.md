# 产品设计文档（Design Document）

**项目名称**：AI Interview Copilot  
**版本**：v1.0（Design Freeze）  
**文档日期**：2026-05-20  
**文档作者**：Sally（需求） / 产品设计（基于 Design Freeze 收敛）  
**技术栈**：Vue 3 + Vite + TypeScript + DeepSeek + Express + SQLite  
**文档路径**：`memory-bank/design-document.md`  

---

## 文档说明

本文档在初步产品需求文档（PRD v1.3）基础上，经需求澄清与 **Design Freeze** 拍板后生成。目标约束为：

- **真实可上线**
- **产品逻辑一致**
- **7 天可交付**
- **面试/作品集可讲清楚**

v1 定位：**AI 驱动的前端面试训练引擎（MVP SaaS）**，非通用聊天 Demo。

---

## 1. 产品概述

### 1.1 背景

前端求职者在面试前缺乏低成本、可重复的针对性训练，尤其是八股、项目深挖与场景题的连贯作答与即时反馈。

### 1.2 产品定义（冻结）

> **AI 驱动的前端面试训练引擎（MVP SaaS）**

用户完成一次完整训练闭环：配置 → 固定 5 题面试 → 每题评分与追问 → 整场复盘报告。

### 1.3 v1 核心闭环

```text
登录 / 访客
  → 选择面试配置
  → AI 面试（5 题固定）
  → SSE 流式问答（题目 / 追问）
  → 每题评分 + 追问（1~2 个）
  → 面试结束复盘
```

### 1.4 v1 明确不做（v1.1  backlog）

| 能力 | 状态 |
|------|------|
| 语音输入 / 识别 | ❌ |
| 简历上传 / 解析 | ❌ |
| 学习路径推荐 | ❌ |
| 数据图表可视化 | ❌ |
| 邮箱注册 / JWT / Refresh Token | ❌ |
| 动态题数 / AI 自动结束面试 | ❌ |
| 倒计时 | ❌ |
| 会话中断恢复 | ❌ |
| 复盘 PDF 导出 | ❌ |
| 单题深度分析子系统 | ❌ |

---

## 2. 用户与账号

### 2.1 用户画像（不变）

| 类型 | 场景 | v1 满足方式 |
|------|------|-------------|
| 初级前端求职者 | 校招 / 实习模拟 | 访客体验 + 可选保存昵称 |
| 有经验前端（1~3 年） | 跳槽模拟 | `level: mid` 影响出题难度 |

### 2.2 账号策略（极简 SaaS）

**支持：**

- **访客模式（必须）**：免注册完成 1 轮完整面试体验
- **可选昵称保存**：用于历史记录关联展示

**不支持：**

- 邮箱 / 密码注册
- JWT、Refresh Token、「记住我」

### 2.3 用户数据模型

```typescript
interface User {
  id: string;           // UUID，访客首次进入时生成
  name?: string;        // 可选昵称
  level: 'junior' | 'mid';
  mode: 'vue';          // v1 固定 Vue 前端
}
```

### 2.4 鉴权与状态

```text
localStorage（持久化 userId、昵称、level）
  + 内存 session（当前面试进行中状态）
```

**产品原则**：轻产品体验，非系统级账号平台。

### 2.5 访客模式规则

- 进入产品即可开始配置与面试，无需注册
- 访客 `userId` 写入 localStorage，支持历史记录与永久保存（见数据保留）
- 作品集场景：面试官可「点开即玩」一轮完整体验

---

## 3. 面试域模型

### 3.1 岗位与模式（用户可配置项）

**岗位（v1 固定展示，不可多选）：**

```text
Vue 前端（中级为默认难度基准）
```

**面试模式（用户三选一）：**

| 模式 | 说明 |
|------|------|
| `bagu`（八股模式） | 默认，偏原理与基础 |
| `project`（项目深挖） | 偏项目经历与实现细节 |
| `mixed`（混合模式） | 按固定比例混合 |

**题型占比（全模式统一，由 Prompt 保证）：**

| 类型 | 比例 |
|------|------|
| 八股 | 50% |
| 项目 | 30% |
| 场景 | 20% |

> v1 默认偏八股驱动：可控、易评分、适合 7 天交付。

**语言：** 默认中文，不可切换。

### 3.2 出题依据

```text
岗位（Vue 前端）
  + 用户水平（junior / mid）
  + 面试模式（八股 / 项目 / 混合）
```

不依赖简历；不使用历史弱项（v1.1 可考虑）。

### 3.3 单次面试结构（锁死）

| 规则 | 值 |
|------|-----|
| 总题数 | **固定 5 题** |
| 每题流程 | 主问题 → 用户回答 → 追问（1~2 个）→ 下一题 |
| 时间限制 | **无倒计时** |
| 进度展示 | `第 3 / 5 题` |

**每题追问：**

- 每题 **必追 1~2 个**
- 用户可 **跳过追问**（`skip`）或进入下一题（`next`）

### 3.4 用户作答

| 能力 | v1 |
|------|-----|
| 纯文本 | ✅ |
| Markdown / 代码块 | ✅（必须） |
| 语音 | ❌ |

建议 UI：Markdown 编辑器或带代码块工具的 textarea（如简易分栏预览可选）。

---

## 4. AI 系统设计

### 4.1 模型与密钥

| 项 | 决策 |
|----|------|
| 模型 | **DeepSeek-chat**（唯一） |
| API Key | **服务端统一管理**（环境变量，禁止前端暴露） |
| 降级 | 失败 **重试 1 次** + 用户可见错误提示 |

### 4.2 SSE 使用范围

| 场景 | 传输方式 |
|------|----------|
| 主问题生成 | **SSE 流式** |
| 追问生成 | **SSE 流式** |
| 单题评分 | **同步 HTTP JSON**（不走 SSE） |

### 4.3 单题评分响应结构（必须结构化）

服务端解析模型输出后，向前端返回：

```json
{
  "score": 80,
  "analysis": "基础正确，但缺少原理深度",
  "suggestion": "补充事件循环机制",
  "followup": "Vue nextTick 是怎么实现的？"
}
```

| 字段 | 说明 |
|------|------|
| `score` | 0–100 整数 |
| `analysis` | 回答点评 |
| `suggestion` | 改进建议 |
| `followup` | 首个追问文案（后续追问可再次调用生成接口） |

**评分时机：** 用户提交本题主回答后，**同步**返回评分，再进入追问阶段。

### 4.4 追问流程

```text
1. 展示评分结果（analysis、suggestion、score）
2. 展示 followup 或 SSE 生成第 1 个追问
3. 用户回答追问 → 可选第 2 个追问（SSE）或 skip/next
4. 进入下一主问题（题号 +1）
```

### 4.5 Prompt 设计要点（实现指引）

- **系统 Prompt**：角色 = 资深 Vue 前端面试官；输出语言 = 中文；遵守题型比例
- **出题 Prompt**：注入 `level`、`mode`、当前题号、已出题目摘要（防重复）
- **评分 Prompt**：要求 **仅输出 JSON**，字段与 4.3 一致；服务端校验 + 解析失败则重试
- **追问 Prompt**：基于本题主回答 + 评分 analysis 生成 1 个深度追问

### 4.6 非功能（AI 交互）

- Loading：「AI 思考中…」
- 超时：可配置（建议 30s / 60s）+ 超时提示 + 重试按钮
- 错误：网络 / 429 / 解析失败统一 Toast + 重试

---

## 5. 复盘系统

### 5.1 粒度

**整场面试一份报告**（非单题独立子系统）。

### 5.2 报告内容

| 区块 | 内容 |
|------|------|
| 总分 | 5 题分数加权或平均（实现时二选一并写死规则） |
| 逐题摘要 | 题目、用户回答摘要、得分 |
| 问题点 | 每题主要薄弱点（来自 `analysis` / `suggestion` 聚合） |

### 5.3 不做

- ECharts / Chart.js 图表
- PDF / Markdown 导出
- 单题钻取分析页

### 5.4 数据保留

**永久保存**（SQLite），关联 `userId` 与 `interviewId`。

---

## 6. 信息架构与页面

### 6.1 路由（最小集）

| 路径 | 页面 | 职责 |
|------|------|------|
| `/` | 首页 | 入口、历史面试列表、开始面试 |
| `/login` | 访客入口 | 昵称 / 水平可选设置（非邮箱登录） |
| `/setup` | 面试配置 | 模式选择、确认开始 |
| `/interview` | 面试进行 | 答题主战场 |
| `/result` | 复盘结果 | 整场报告展示 |

> 原 PRD 中的「设置页」「简历页」v1 不实现；模型参数不对用户开放。

### 6.2 面试页布局

```text
┌─────────────────────────────────────┐
│ 进度：第 3 / 5 题                    │
├─────────────────────────────────────┤
│ AI 主问题区（SSE 流式展示）           │
├─────────────────────────────────────┤
│ 用户输入区（Markdown / 代码块）       │
│ [提交回答]                           │
├─────────────────────────────────────┤
│ 评分区（同步展示 score/analysis）     │
├─────────────────────────────────────┤
│ AI 追问区（SSE，可 1~2 轮）           │
│ [跳过追问] [下一题]                   │
└─────────────────────────────────────┘
```

### 6.3 首页

- **开始面试** → `/setup`
- **历史记录**：时间、总分、模式（卡片列表）
- 访客与昵称用户共用 `userId` 逻辑

---

## 7. 数据设计

### 7.1 ER 关系（逻辑）

```text
User 1 ── * Interview
Interview 1 ── * QuestionRecord
QuestionRecord 1 ── * FollowupRecord
```

### 7.2 表结构（SQLite）

**users**

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PK | UUID |
| name | TEXT | 可空，昵称 |
| level | TEXT | `junior` \| `mid` |
| mode | TEXT | 固定 `vue` |
| created_at | DATETIME | |

**interviews**

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PK | UUID |
| user_id | TEXT FK | |
| mode | TEXT | `bagu` \| `project` \| `mixed` |
| status | TEXT | `in_progress` \| `completed` |
| total_score | INTEGER | 复盘总分 |
| summary | TEXT | 复盘摘要 JSON 或文本 |
| created_at | DATETIME | |
| completed_at | DATETIME | 可空 |

**question_records**

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PK | |
| interview_id | TEXT FK | |
| index | INTEGER | 1–5 |
| question_type | TEXT | `bagu` \| `project` \| `scenario` |
| question_text | TEXT | 主问题 |
| answer_text | TEXT | 用户主回答 |
| score | INTEGER | 0–100 |
| analysis | TEXT | |
| suggestion | TEXT | |
| created_at | DATETIME | |

**followup_records**

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PK | |
| question_record_id | TEXT FK | |
| index | INTEGER | 1–2 |
| followup_text | TEXT | |
| answer_text | TEXT | 可空（跳过则无） |
| created_at | DATETIME | |

> v1 **不实现** `questions` 题库表；题目由 AI 实时生成。

---

## 8. API 设计（REST + SSE）

**Base URL**：`/api/v1`  
**鉴权**：请求头 `X-User-Id`（来自 localStorage，访客同理）

### 8.1 用户

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/users/guest` | 创建访客，返回 user |
| PATCH | `/users/:id` | 更新昵称、level |

### 8.2 面试

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/interviews` | body: `{ mode }`，创建面试 |
| GET | `/interviews` | 当前用户历史列表 |
| GET | `/interviews/:id` | 详情（含题目与追问） |
| POST | `/interviews/:id/complete` | 标记结束并生成复盘 summary |

### 8.3 题目与 AI

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/interviews/:id/questions/next/stream` | **SSE** 生成下一道主问题 |
| POST | `/interviews/:id/questions/:qid/answer` | 提交主回答，**同步**返回评分 JSON |
| GET | `/interviews/:id/questions/:qid/followup/stream` | **SSE** 生成追问 |
| POST | `/interviews/:id/questions/:qid/followup/:fid/answer` | 提交追问回答 |
| POST | `/interviews/:id/questions/:qid/skip-followup` | 跳过剩余追问 |

### 8.4 SSE 事件约定（示例）

```text
event: chunk
data: {"text":"Vue3的"}

event: done
data: {"questionId":"...","fullText":"..."}
```

### 8.5 错误码

| HTTP | 场景 |
|------|------|
| 400 | 参数错误、面试状态非法 |
| 404 | 资源不存在 |
| 408 / 504 | 超时 |
| 502 | AI 上游失败（已重试仍失败） |
| 429 | 可选：每日访客限额（v1 可不做） |

---

## 9. 技术架构

### 9.1 技术选型（冻结）

| 层级 | 选型 |
|------|------|
| 前端 | Vue 3 + Vite + TypeScript + Pinia + **Element Plus** |
| 后端 | **Express** |
| 数据库 | **SQLite**（better-sqlite3 或 knex + sqlite3） |
| AI | DeepSeek API + 服务端 SSE 转发 |
| 仓库 | **Monorepo**（`apps/web` + `apps/api` 或 `packages/*`） |
| 工程化 | ESLint + Prettier + GitHub Actions（lint，可选 deploy） |

### 9.2 Monorepo 目录建议

```text
/
├── apps/
│   ├── web/          # Vue 前端
│   └── api/          # Express 后端
├── packages/
│   └── shared/       # 共享类型（User、评分 JSON 等）
├── memory-bank/      # 项目文档（设计 / 技术栈 / 实施计划 / 进度 / 架构）
│   ├── design-document.md
│   ├── tech-stack.md
│   ├── implementation-plan.md
│   ├── progress.md
│   └── architecture.md
├── package.json      # workspaces
└── .github/workflows/
```

### 9.3 前端模块划分

| 模块 | 职责 |
|------|------|
| `stores/user` | 访客 ID、昵称、level |
| `stores/interview` | 当前题号、问题文本、流式缓冲 |
| `composables/useSSE` | EventSource 封装 |
| `views/interview` | 面试主流程状态机 |
| `components/MarkdownEditor` | 作答输入 |

### 9.4 后端模块划分

| 模块 | 职责 |
|------|------|
| `routes/*` | REST + SSE 路由 |
| `services/deepseek` | 调用、重试、流式转发 |
| `services/prompt` | Prompt 模板 |
| `services/interview` | 状态机：出题 → 评分 → 追问 → 下一题 |
| `db/*` | SQLite 迁移与 CRUD |

### 9.5 环境变量

```bash
# apps/api
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
DATABASE_PATH=./data/app.db
CORS_ORIGIN=https://your-web.vercel.app
PORT=3000
```

---

## 10. 部署架构

| 组件 | 平台 |
|------|------|
| 前端 | **Vercel**（`apps/web`） |
| 后端 | **Render**（`apps/api`，持久化 SQLite 需挂载 Disk 或使用 Render 持久卷） |
| 数据库 | SQLite 文件位于后端实例持久化目录 |

**跨域**：后端配置 CORS 允许 Vercel 域名。

**注意**：Render 免费实例休眠策略需在文档 / README 中说明；SQLite 备份策略 v1 可仅依赖单实例磁盘。

---

## 11. 7 天交付里程碑（对齐 Design Freeze）

| 天 | 任务 | 交付物 |
|----|------|--------|
| Day 1 |  Monorepo 初始化 + 路由骨架 + 访客流 | `/`、`/login`、`/setup` 页面；Pinia user |
| Day 2 | SQLite  schema + 用户/面试 CRUD API | 迁移脚本、Postman/接口自测 |
| Day 3 | 主问题 SSE + 文本/Markdown 作答 + 同步评分 | `/interview` 主路径可跑通 1 题 |
| Day 4 | 追问 SSE + skip/next + 5 题状态机 | 完整单场面试闭环 |
| Day 5 | 复盘生成 + `/result` + 首页历史列表 | `summary`、总分计算规则 |
| Day 6 | 错误处理、Loading、重试、Prompt 调优 | 八股/项目/混合模式验证 |
| Day 7 | UI 打磨 + Vercel + Render 部署 + README | 可公开演示链接 |

---

## 12. 风险与假设

| 风险 | 缓解 |
|------|------|
| AI 评分 JSON 不稳定 | 服务端 schema 校验 + 重试 + 兜底模板 |
| SSE 在 Render 代理缓冲 | 响应头 `X-Accel-Buffering: no`，分块刷新 |
| SQLite 与 Render 扩缩容 | v1 单实例 + 磁盘；不做多副本 |
| Token 成本 | v1 不限制；监控日志，v1.1 可加每日限额 |
| 访客滥用 | v1 仅 IP 软限可选；作品集优先体验 |

**假设：**

- 用户主要使用桌面浏览器（Chrome / Edge）
- 中文 Prompt 与回答质量可接受 DeepSeek-chat 默认能力
- 总分 = 5 题 `score` 算术平均（可在 Day 5 实现时写入代码注释）

---

## 13. v1.1 Backlog（仅记录，不开发）

- 语音输入（Web Speech API 或服务端转写）
- 简历上传与 PDF/Word 解析 + 画像出题
- 学习路径推荐（Markdown 计划）
- 复盘图表（雷达图 / 趋势）
- 邮箱账号 + JWT
- 会话恢复与草稿
- 英文面试语言切换
- 题库表 + 抽题混合 AI
- 用户自备 API Key
- PDF 复盘导出

---

## 14. 附录：面试状态机

```mermaid
stateDiagram-v2
  [*] --> Setup: 选择模式
  Setup --> Q1_Generating: 开始面试
  Q1_Generating --> Q1_Answering: SSE 题目完成
  Q1_Answering --> Q1_Scoring: 提交回答
  Q1_Scoring --> Q1_Followup: 同步评分返回
  Q1_Followup --> Q1_FollowupAnswering: 展示追问
  Q1_FollowupAnswering --> Q1_Followup: 第2追问
  Q1_Followup --> Qn_Generating: next/skip
  Qn_Generating --> Qn_Answering: 题号<=5
  Qn_Answering --> Complete: 题号>5
  Complete --> Result: 生成复盘
  Result --> [*]
```

---

## 15. 文档修订记录

| 版本 | 日期 | 说明 |
|------|------|------|
| v1.0 | 2026-05-20 | Design Freeze：MVP SaaS 收敛版 |
| v1.0.1 | 2026-05-20 | 迁入 `memory-bank/`；更新 Monorepo 目录说明 |

---

**冻结声明**：自 v1.0 起，未经变更评审不再新增 v1 功能；新需求一律进入 §13 Backlog。
