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

## 6. 修订记录

| 日期 | 说明 |
|------|------|
| 2026-05-20 | 初始：拍板集 5 条 + 追问状态机 |
