# NotifyHub

<p align="center">
  <strong>定时通知中心 — 基于 Cloudflare Workers 的全栈定时消息推送平台</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-5.5-blue" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Hono-4.5-orange" alt="Hono" />
  <img src="https://img.shields.io/badge/Next.js-14-black" alt="Next.js" />
  <img src="https://img.shields.io/badge/Cloudflare-Workers-F38020" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/D1-SQLite-green" alt="D1" />
  <img src="https://img.shields.io/badge/License-MIT-informational" alt="License" />
</p>

---

## ✨ 项目简介

NotifyHub 是一个部署在 Cloudflare 边缘网络上的**定时通知推送平台**。用户可以创建定时通知任务（一次性、每日、每周、每月、每季度等），系统会在指定时间自动将消息推送到企业微信、钉钉、飞书、ntfy 等渠道。

整个应用运行在 Cloudflare 生态内，零服务器运维，按用量计费。

## 🏗️ 技术架构

| 层级 | 技术选型 |
| --- | --- |
| **后端框架** | [Hono](https://hono.dev/) on Cloudflare Workers |
| **前端框架** | [Next.js 14](https://nextjs.org/) (App Router, Static Export) |
| **数据库** | Cloudflare D1 (SQLite @ Edge) |
| **缓存 / 存储** | Cloudflare KV |
| **任务队列** | Cloudflare Queues |
| **定时调度** | Cloudflare Cron Triggers |
| **邮件服务** | [Resend](https://resend.com/) |
| **UI 组件** | Radix UI + Tailwind CSS + shadcn/ui |
| **状态管理** | Zustand |
| **数据请求** | TanStack React Query + Axios |
| **表单校验** | React Hook Form + Zod |
| **构建系统** | Turborepo + pnpm workspaces |

### 单 Worker 部署架构

```
┌─────────────────────────────────────────────┐
│              Cloudflare Workers              │
│                                             │
│  ┌─────────┐  ┌───────────┐  ┌───────────┐ │
│  │  Hono    │  │ Cron      │  │  Queue    │ │
│  │  API     │  │ Trigger   │  │  Consumer │ │
│  │ (HTTP)   │  │ (1 min)   │  │           │ │
│  └────┬─────┘  └─────┬─────┘  └─────┬─────┘ │
│       │              │              │        │
│       ▼              ▼              ▼        │
│  ┌─────────┐  ┌───────────────────────┐     │
│  │ Static  │  │   D1  │  KV  │ Queue  │     │
│  │ Assets  │  │       │      │        │     │
│  │ (SPA)   │  └───────────────────────┘     │
│  └─────────┘                                 │
└─────────────────────────────────────────────┘
```

前端静态文件通过 Workers Static Assets 与 API 共存于同一个 Worker，实现单 Worker 全栈部署。

## 📦 Monorepo 结构

```
.
├── apps/
│   ├── worker/          # 后端 API (Hono + Cloudflare Workers)
│   │   ├── src/
│   │   │   ├── routes/      # API 路由 (auth, channels, tasks, admin, me)
│   │   │   ├── services/    # 业务逻辑层
│   │   │   ├── providers/   # 通知渠道适配器
│   │   │   ├── middleware/   # JWT 认证 & RBAC 权限
│   │   │   ├── workers/     # Cron 调度 & 队列消费
│   │   │   └── types/       # 环境变量类型定义
│   │   └── wrangler.toml
│   └── web/            # 前端界面 (Next.js 14)
│       └── src/
│           ├── app/         # 页面路由
│           ├── components/  # UI 组件
│           ├── stores/      # Zustand 状态管理
│           └── lib/         # API 客户端 & 工具函数
├── packages/
│   ├── db/             # D1 数据库迁移 & 种子数据
│   │   └── migrations/
│   │       ├── 0001_initial.sql
│   │       └── seed.sql
│   └── shared/         # 共享类型、常量、Zod Schema、工具函数
├── docs/
│   └── deployment.md   # 完整部署指南
├── turbo.json
├── pnpm-workspace.yaml
├── deploy.sh           # 生产部署脚本
└── deploy.local.sh     # 本地开发初始化脚本
```

## 🚀 功能特性

### 🔐 用户认证

- 邮箱 + 密码注册登录，JWT 认证（Cookie 存储）
- 注册邮箱验证码（通过 Resend 发送）
- 密码重置流程
- 角色权限控制（admin / user）
- 管理员可禁用用户、重置密码、更改角色
- 可配置注册开放 / 关闭

### 📢 通知渠道

| 渠道 | 说明 |
| --- | --- |
| 企业微信 | Webhook 群机器人推送 |
| 钉钉 | Webhook + HMAC 签名 |
| 飞书 | Webhook 群机器人推送 |
| ntfy | 自建或 ntfy.sh 推送服务 |

每个渠道均支持在界面中测试发送，采用 Provider 工厂模式，易于扩展新渠道。

### ⏰ 定时任务

- **调度类型**：一次性、每天、每周、每月、每季度、每 N 个月、指定月份
- 自动生成 Cron 表达式并计算下次执行时间
- 每分钟 Cron Trigger 检查到期任务并投入队列
- 队列消费者异步分发通知到对应渠道
- 自动重试（可配置最大重试次数和重试间隔）
- 去重窗口防止重复执行
- 一次性任务执行后自动禁用
- 完整的执行日志（pending / success / failed / retrying）

### 👨‍💼 管理后台

- 用户管理（列表、搜索、角色变更、禁用、密码重置）
- 系统设置（注册开关、邮件配置、重试配置）
- 操作审计日志（用户 / 动作 / 资源追踪）

## 📊 数据库设计

| 表名 | 说明 |
| --- | --- |
| `users` | 用户账户（角色、状态） |
| `email_verification_codes` | 邮箱验证码（注册 / 重置密码） |
| `password_reset_tokens` | 密码重置 Token |
| `system_settings` | 系统配置键值对 |
| `notification_channels` | 通知渠道配置 |
| `notification_tasks` | 定时任务（Cron 表达式 / 下次执行时间） |
| `notification_task_runs` | 任务执行日志 |
| `audit_logs` | 管理员操作审计 |

## 🛠️ 快速开始

### 前置要求

- **Node.js** >= 18
- **pnpm** >= 8
- **Cloudflare 账户**（生产部署需要）

### 本地开发

```bash
# 1. 克隆仓库
git clone https://github.com/feng905/notifyhub-cloudflare-worker.git
cd notifyhub-cloudflare-worker

# 2. 安装依赖
pnpm install

# 3. 初始化本地数据库
cd apps/worker
npx wrangler d1 execute NOTIFYHUB_DB --local --file=../../packages/db/migrations/0001_initial.sql
npx wrangler d1 execute NOTIFYHUB_DB --local --file=../../packages/db/migrations/seed.sql

# 4. 配置本地环境变量（首次使用部署脚本会引导配置）
cd ../..
bash deploy.local.sh

# 5. 启动开发环境（Worker + Web 并行）
pnpm dev
```

启动后访问：

| 服务 | 地址 |
| --- | --- |
| 后端 API | `http://localhost:8787` |
| 前端界面 | `http://localhost:3000` |

### 生产部署

```bash
# 使用部署脚本一键部署
bash deploy.sh
```

部署脚本会自动完成：
1. 检查环境依赖
2. 引导配置环境变量
3. 创建 D1 数据库并执行迁移
4. 创建 KV 命名空间和 Queue
5. 构建前端静态资源
6. 部署 Worker 到 Cloudflare

详细的部署步骤和故障排除请参考 [部署指南](docs/deployment.md)。

## 🔌 API 概览

| 模块 | 路由 | 说明 |
| --- | --- | --- |
| **认证** | `POST /api/auth/register` | 用户注册 |
| | `POST /api/auth/login` | 用户登录 |
| | `POST /api/auth/logout` | 退出登录 |
| | `POST /api/auth/verify-email` | 验证邮箱 |
| | `POST /api/auth/forgot-password` | 忘记密码 |
| | `POST /api/auth/reset-password` | 重置密码 |
| **渠道** | `GET /api/channels` | 获取渠道列表 |
| | `POST /api/channels` | 创建渠道 |
| | `PUT /api/channels/:id` | 更新渠道 |
| | `DELETE /api/channels/:id` | 删除渠道 |
| | `POST /api/channels/:id/test` | 测试发送 |
| **任务** | `GET /api/tasks` | 获取任务列表 |
| | `POST /api/tasks` | 创建任务 |
| | `PUT /api/tasks/:id` | 更新任务 |
| | `DELETE /api/tasks/:id` | 删除任务 |
| | `POST /api/tasks/:id/toggle` | 启用 / 禁用任务 |
| | `GET /api/tasks/:id/runs` | 获取执行日志 |
| **管理** | `GET /api/admin/users` | 用户管理 |
| | `PUT /api/admin/users/:id/role` | 更改用户角色 |
| | `GET /api/admin/settings` | 系统设置 |
| | `GET /api/admin/audit-logs` | 审计日志 |
| **个人** | `GET /api/me/profile` | 获取个人信息 |
| | `PUT /api/me/profile` | 更新个人信息 |
| | `PUT /api/me/password` | 修改密码 |

## 🧩 扩展通知渠道

通知渠道采用 Provider 工厂模式，添加新渠道只需：

1. 在 `apps/worker/src/providers/` 下新建文件，实现 `NotificationProvider` 接口
2. 在 `providers/index.ts` 中注册新 Provider
3. 在 `packages/shared/` 中添加渠道类型常量

```typescript
// providers/custom.ts
import type { NotificationProvider, SendResult } from './types'

export class CustomProvider implements NotificationProvider {
  async send(message: string, config: Record<string, unknown>): Promise<SendResult> {
    // 实现发送逻辑
  }
}
```

## 📄 License

[MIT](LICENSE)

---

<p align="center">
  Made with ❤️ by <a href="https://github.com/feng905">feng905</a>
</p>
