# NotifyHub 本地测试与线上发布指南

---

## 目录

- [一、环境准备](#一环境准备)
- [二、本地开发](#二本地开发)
- [三、数据库初始化](#三数据库初始化)
- [四、功能验证清单](#四功能验证清单)
- [五、线上部署](#五线上部署)
- [六、生产环境安全加固](#六生产环境安全加固)
- [七、常见问题排查](#七常见问题排查)

---

## 一、环境准备

### 1.1 必要软件

| 工具 | 最低版本 | 安装方式 |
|------|---------|---------|
| Node.js | ≥ 18.x | `nvm install 18` |
| pnpm | ≥ 8.x | `npm install -g pnpm` |
| Wrangler | ≥ 3.x | 项目内安装，无需全局 |

### 1.2 Cloudflare 账号准备

1. 注册/登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)
2. 安装 Wrangler 并登录：
   ```bash
   cd server/apps/worker
   npx wrangler login
   ```

### 1.3 外部服务

| 服务 | 用途 | 获取方式 |
|------|------|---------|
| Resend | 邮件发送（验证码/重置密码） | [resend.com](https://resend.com/) 注册，获取 API Key |
| 企业微信 | 通知渠道（可选测试） | 企业微信管理后台创建 Webhook 机器人 |
| 钉钉 | 通知渠道（可选测试） | 钉钉群设置 → 智能群助手 → 添加机器人 |
| 飞书 | 通知渠道（可选测试） | 飞书群设置 → 添加机器人 → 自定义机器人 |
| ntfy | 通知渠道（可选测试） | [ntfy.sh](https://ntfy.sh/) 或自建实例 |

---

## 二、本地开发

### 2.1 安装依赖

```bash
cd server
pnpm install
```

### 2.2 创建 Cloudflare 资源（本地）

Wrangler 默认使用本地模拟环境（Miniflare），D1 和 KV 在 `wrangler dev` 时自动创建本地实例。

> **注意**：首次使用需先创建 D1 数据库获取 `database_id`。

```bash
cd apps/worker

# 创建 D1 数据库
npx wrangler d1 create notifyhub-db
```

执行后会输出：

```
✅ Successfully created DB 'notifyhub-db'

[[d1_databases]]
binding = "DB"
database_name = "notifyhub-db"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"  ← 复制这个 ID
```

将 `database_id` 填入 `wrangler.toml`：

```toml
[[d1_databases]]
binding = "DB"
database_name = "notifyhub-db"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"  # 替换为实际 ID
```

创建 KV 命名空间：

```bash
npx wrangler kv:namespace create KV
```

输出：

```
⛅️ Created namespace "KV" with id "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
```

将 `id` 填入 `wrangler.toml`：

```toml
[[kv_namespaces]]
binding = "KV"
id = "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"  # 替换为实际 ID
```

### 2.3 执行数据库迁移

```bash
cd apps/worker

# 本地 D1 迁移
npx wrangler d1 execute notifyhub-db --local --file=../../packages/db/migrations/0001_initial.sql
```

> `--local` 表示操作本地 SQLite 文件，不影响线上数据库。

验证迁移：

```bash
npx wrangler d1 execute notifyhub-db --local --command="SELECT name FROM sqlite_master WHERE type='table'"
```

预期输出 7 张表：`users`, `email_verification_codes`, `password_reset_tokens`, `system_settings`, `notification_channels`, `notification_tasks`, `notification_task_runs`, `audit_logs`。

### 2.4 配置环境变量

编辑 `apps/worker/wrangler.toml` 中的 `[vars]`：

```toml
[vars]
JWT_SECRET = "dev_jwt_secret_change_in_production_32ch"  # 本地开发可随意，生产必须改
ADMIN_EMAIL = "admin@example.com"                         # 管理员邮箱
ADMIN_PASSWORD = "Admin123456!"                            # 管理员初始密码
RESEND_FROM_EMAIL = "notify@yourdomain.com"               # 发件人邮箱
RESEND_FROM_NAME = "NotifyHub"                             # 发件人名称
APP_URL = "http://localhost:3000"                          # 前端地址（用于 CORS + 重置密码链接）
```

> **RESEND_API_KEY** 属于敏感信息，使用 `wrangler secret` 管理（见[第五节](#五线上部署)）。本地开发时可直接写在 `wrangler.toml` 的 `[vars]` 中。

编辑 `apps/web/.env.local`：

```bash
NEXT_PUBLIC_API_URL=http://localhost:8787
```

### 2.5 启动后端

```bash
cd server/apps/worker
npx wrangler dev
```

预期输出：

```
⎔ Starting local workbench...
Ready on http://localhost:8787
```

验证后端运行：

```bash
curl http://localhost:8787/api/health
```

预期返回：

```json
{"code":0,"data":{"status":"ok","timestamp":"2026-06-03T05:00:00.000Z"},"message":"OK"}
```

### 2.6 启动前端

```bash
# 新开终端
cd server/apps/web
pnpm dev
```

预期输出：

```
✓ Ready on http://localhost:3000
```

### 2.7 验证管理员初始化

首次访问后端 API 时，Worker 会自动创建管理员账户。可以通过以下方式验证：

```bash
# 尝试登录
curl -X POST http://localhost:8787/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"Admin123456!"}' \
  -c cookies.txt

# 查看当前用户
curl http://localhost:8787/api/me -b cookies.txt
```

### 2.8 使用 Turborepo 同时启动

```bash
cd server

# 同时启动 worker + web
pnpm dev

# 或仅启动 worker
pnpm dev:worker
```

---

## 三、数据库初始化

### 3.1 表结构说明

| 表名 | 用途 | 关键字段 |
|------|------|---------|
| `users` | 用户信息 | id, email, role, status |
| `email_verification_codes` | 邮箱验证码 | email, code, type, expires_at |
| `password_reset_tokens` | 密码重置令牌 | user_id, token_hash, expires_at |
| `system_settings` | 系统设置 | key (PK), value |
| `notification_channels` | 通知渠道 | user_id, type, config, enabled |
| `notification_tasks` | 通知任务 | user_id, channel_id, cron_expression, next_run_at |
| `notification_task_runs` | 执行日志 | task_id, status, retry_count |
| `audit_logs` | 审计日志 | user_id, action, resource_type |

### 3.2 初始数据

`system_settings` 表在迁移 SQL 中自动插入以下默认配置：

| key | 默认值 | 说明 |
|-----|-------|------|
| `allow_registration` | `true` | 是否允许公开注册 |
| `resend_api_key` | `""` | Resend API Key（线上通过 secret 管理） |
| `resend_from_email` | `notify@notifyhub.dev` | 发件人邮箱 |
| `resend_from_name` | `NotifyHub` | 发件人名称 |
| `notification_retry_max` | `3` | 通知最大重试次数 |
| `notification_retry_delay_ms` | `300000` | 重试间隔（毫秒，5分钟） |

### 3.3 数据库管理命令

```bash
cd apps/worker

# 查看本地数据库所有表
npx wrangler d1 execute notifyhub-db --local --command="SELECT name FROM sqlite_master WHERE type='table'"

# 查看用户列表
npx wrangler d1 execute notifyhub-db --local --command="SELECT id, email, role, status FROM users"

# 查看系统设置
npx wrangler d1 execute notifyhub-db --local --command="SELECT * FROM system_settings"

# 查看任务列表
npx wrangler d1 execute notifyhub-db --local --command="SELECT id, name, enabled, next_run_at FROM notification_tasks"

# 查看执行日志
npx wrangler d1 execute notifyhub-db --local --command="SELECT t.name, r.status, r.retry_count, r.created_at FROM notification_task_runs r JOIN notification_tasks t ON r.task_id = t.id ORDER BY r.created_at DESC LIMIT 10"

# 清空执行日志（调试用）
npx wrangler d1 execute notifyhub-db --local --command="DELETE FROM notification_task_runs"

# 重置本地数据库（⚠️ 危险操作）
npx rm -rf .wrangler/state/v3/d1/miniflare-D1DatabaseObject
```

---

## 四、功能验证清单

### 4.1 用户认证

| # | 功能 | 测试步骤 | 预期结果 |
|---|------|---------|---------|
| 1 | 管理员登录 | 访问 `/auth/login`，输入 `admin@example.com` + 初始密码 | 登录成功，跳转 Dashboard |
| 2 | 发送验证码 | 访问 `/auth/register`，输入邮箱，点击"发送验证码" | 收到邮件，按钮进入 60s 倒计时 |
| 3 | 注册账号 | 填写邮箱 + 验证码 + 密码(≥8位) + 昵称 | 注册成功，自动登录跳转 Dashboard |
| 4 | 普通用户登录 | 访问 `/auth/login`，输入新注册的邮箱 + 密码 | 登录成功 |
| 5 | 退出登录 | 点击右上角头像 → 退出登录 | Cookie 清除，跳转登录页 |
| 6 | 忘记密码 | 访问 `/auth/forgot-password`，输入邮箱 | 收到重置邮件 |
| 7 | 重置密码 | 点击邮件链接，输入新密码 | 密码更新成功，跳转登录页 |

> **验证码测试提示**：如未配置 Resend，验证码会写入 D1 表。可通过以下命令查看：
> ```bash
> npx wrangler d1 execute notifyhub-db --local --command="SELECT code FROM email_verification_codes WHERE email='test@example.com' ORDER BY created_at DESC LIMIT 1"
> ```

### 4.2 通知渠道

| # | 功能 | 测试步骤 | 预期结果 |
|---|------|---------|---------|
| 1 | 创建企业微信渠道 | 渠道管理 → 添加渠道 → 选择企业微信 → 填写 Webhook URL | 创建成功 |
| 2 | 创建钉钉渠道 | 同上 → 选择钉钉 → 填写 Webhook URL + Secret | 创建成功 |
| 3 | 创建飞书渠道 | 同上 → 选择飞书 → 填写 Webhook URL | 创建成功 |
| 4 | 创建 ntfy 渠道 | 同上 → 选择 ntfy → 填写 Server URL + Topic | 创建成功 |
| 5 | 测试发送 | 点击渠道卡片的"测试"按钮 → 确认 | 目标渠道收到消息 |
| 6 | 编辑渠道 | 点击编辑按钮 → 修改名称 → 保存 | 更新成功 |
| 7 | 删除渠道 | 点击删除按钮 → 确认 | 删除成功（如有关联任务会提示） |

### 4.3 通知任务

| # | 功能 | 测试步骤 | 预期结果 |
|---|------|---------|---------|
| 1 | 创建每日任务 | 任务管理 → 创建 → 填写信息 → 选择每日 10:00 → 选择渠道 | 创建成功，显示 cron 表达式和下次执行时间 |
| 2 | 创建单次任务 | 选择"仅一次"→ 设置 2 分钟后的时间 | 创建成功 |
| 3 | 启用/禁用任务 | 点击任务列表中的开关 | 状态切换，禁用后不触发调度 |
| 4 | 编辑任务 | 点击编辑 → 修改内容/调度规则 | 更新成功，cron 表达式和下次执行时间更新 |
| 5 | 删除任务 | 点击删除 → 确认 | 删除成功 |
| 6 | 查看执行日志 | 点击任务的"日志"按钮 | 显示执行记录表格 |
| 7 | Cron 调度验证 | 创建一个 1-2 分钟后触发的单次任务 → 等待 | 任务执行，日志中出现记录 |

### 4.4 管理员功能

| # | 功能 | 测试步骤 | 预期结果 |
|---|------|---------|---------|
| 1 | 用户列表 | 管理员后台 → 用户管理 | 显示所有用户 |
| 2 | 搜索用户 | 输入邮箱/昵称搜索 | 过滤结果正确 |
| 3 | 修改角色 | 点击用户 → 修改角色为 admin | 更新成功 |
| 4 | 禁用用户 | 点击禁用按钮 | 用户状态变为 disabled |
| 5 | 重置密码 | 点击重置密码 → 输入新密码 | 密码重置成功 |
| 6 | 系统设置 | 管理员后台 → 系统设置 → 关闭注册 | 设置保存，新用户无法注册 |
| 7 | 审计日志 | 管理员后台 → 审计日志 | 显示操作记录 |

### 4.5 个人设置

| # | 功能 | 测试步骤 | 预期结果 |
|---|------|---------|---------|
| 1 | 修改昵称 | 个人设置 → 修改昵称 → 保存 | 更新成功 |
| 2 | 修改密码 | 个人设置 → 修改密码 → 输入旧密码 + 新密码 | 更新成功 |

---

## 五、线上部署

### 5.1 架构概览

```
┌──────────────────────────────────────────────────────────────┐
│                      Cloudflare Edge                         │
│                                                              │
│  ┌────────────────────┐    ┌──────────────────────────────┐ │
│  │  Cloudflare Pages   │    │  Cloudflare Workers          │ │
│  │  (Next.js 前端)      │    │  (Hono API)                  │ │
│  │  yourdomain.com     │    │  api.yourdomain.com          │ │
│  └────────────────────┘    └──────────┬───────────────────┘ │
│                                       │                      │
│                             ┌─────────┼─────────┐           │
│                             │         │         │           │
│                        ┌────▼──┐ ┌───▼───┐ ┌──▼───┐      │
│                        │  D1   │ │  KV   │ │Queue │      │
│                        │(数据库)│ │(缓存) │ │(队列)│      │
│                        └───────┘ └───────┘ └──────┘      │
│                                                │            │
│                                           ┌────▼────┐      │
│                                           │ Cron    │      │
│                                           │ Trigger │      │
│                                           │(每分钟)  │      │
│                                           └─────────┘      │
└──────────────────────────────────────────────────────────────┘
```

### 5.2 第一步：创建线上 Cloudflare 资源

#### 5.2.1 创建 D1 数据库

```bash
cd apps/worker
npx wrangler d1 create notifyhub-db
```

将输出的 `database_id` 更新到 `wrangler.toml`。

#### 5.2.2 创建 KV 命名空间

```bash
npx wrangler kv:namespace create KV
```

将输出的 `id` 更新到 `wrangler.toml`。

#### 5.2.3 创建 Queue

```bash
npx wrangler queues create notification-queue
```

> Queue name 必须与 `wrangler.toml` 中 `[[queues]]` 的 `name` 一致。

### 5.3 第二步：执行线上数据库迁移

```bash
cd apps/worker

# 线上 D1 迁移（不加 --local）
npx wrangler d1 execute notifyhub-db --file=../../packages/db/migrations/0001_initial.sql
```

验证：

```bash
npx wrangler d1 execute notifyhub-db --command="SELECT name FROM sqlite_master WHERE type='table'"
```

### 5.4 第三步：配置 Secrets

**不要将敏感信息写在 `wrangler.toml` 的 `[vars]` 中**，使用 Wrangler Secret 管理：

```bash
cd apps/worker

# JWT 签名密钥（至少 32 字符的随机字符串）
npx wrangler secret put JWT_SECRET
# 输入：生成方式见下方

# Resend API Key
npx wrangler secret put RESEND_API_KEY
# 输入：re_xxxxxxxxxxxx

# 管理员初始密码
npx wrangler secret put ADMIN_PASSWORD
# 输入：强密码
```

生成安全的 JWT_SECRET：

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# 输出类似：a1b2c3d4e5f6...（64 字符 hex）
```

### 5.5 第四步：更新生产环境配置

编辑 `apps/worker/wrangler.toml`：

```toml
[vars]
# 这些是非敏感配置，可以写在 vars 中
ADMIN_EMAIL = "admin@yourdomain.com"
RESEND_FROM_EMAIL = "notify@yourdomain.com"
RESEND_FROM_NAME = "NotifyHub"
APP_URL = "https://yourdomain.com"
# JWT_SECRET, ADMIN_PASSWORD, RESEND_API_KEY 通过 secret 管理
```

### 5.6 第五步：部署 Worker（后端）

```bash
cd apps/worker
npx wrangler deploy
```

预期输出：

```
Uploaded notifyhub-api
Published notifyhub-api
  https://notifyhub-api.<your-subdomain>.workers.dev
```

验证线上 API：

```bash
curl https://notifyhub-api.<your-subdomain>.workers.dev/api/health
```

### 5.7 第六步：部署 Pages（前端）

#### 方案 A：使用 `@cloudflare/next-on-pages`（推荐）

```bash
cd apps/web

# 安装适配器
pnpm add -D @cloudflare/next-on-pages

# 构建
npx @cloudflare/next-on-pages

# 部署
npx wrangler pages deploy .vercel/output/static --project-name=notifyhub-web
```

#### 方案 B：通过 Cloudflare Dashboard 连接 Git

1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)
2. 进入 Workers & Pages → Create → Pages → Connect to Git
3. 选择你的 GitHub 仓库
4. 配置构建设置：
   - **Framework preset**: Next.js
   - **Build command**: `cd apps/web && pnpm build`
   - **Build output directory**: `apps/web/.next`
5. 添加环境变量：
   - `NEXT_PUBLIC_API_URL` = `https://notifyhub-api.<your-subdomain>.workers.dev`
6. 部署

#### 方案 C：使用 `wrangler pages deploy` 手动部署

```bash
cd apps/web

# 1. 修改 next.config.js 添加 Cloudflare 适配
# 确保 next.config.js 中有：
# const nextConfig = {
#   images: { unoptimized: true },
#   transpilePackages: ['@notifyhub/shared'],
# };

# 2. 构建
pnpm build

# 3. 使用 @cloudflare/next-on-pages 转换
npx @cloudflare/next-on-pages

# 4. 部署
npx wrangler pages deploy .vercel/output/static --project-name=notifyhub-web
```

### 5.8 第七步：自定义域名（可选）

#### Worker API 域名

1. Cloudflare Dashboard → Workers & Pages → notifyhub-api → Settings → Triggers
2. Custom Domains → Add Custom Domain → 输入 `api.yourdomain.com`

#### Pages 前端域名

1. Cloudflare Dashboard → Workers & Pages → notifyhub-web → Custom domains
2. Add domain → 输入 `yourdomain.com` 或 `app.yourdomain.com`

### 5.9 第八步：验证线上部署

```bash
# 健康检查
curl https://api.yourdomain.com/api/health

# 管理员登录
curl -X POST https://api.yourdomain.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@yourdomain.com","password":"YourStrongPassword!"}' \
  -c cookies.txt

# 查看当前用户
curl https://api.yourdomain.com/api/me -b cookies.txt
```

访问前端 `https://yourdomain.com`，注册/登录验证功能。

---

## 六、生产环境安全加固

### 6.1 环境变量与 Secrets

| 配置项 | 管理方式 | 说明 |
|--------|---------|------|
| `JWT_SECRET` | ✅ wrangler secret | 至少 32 字符随机值，定期轮换 |
| `ADMIN_PASSWORD` | ✅ wrangler secret | 首次登录后立即修改 |
| `RESEND_API_KEY` | ✅ wrangler secret | Resend 后台获取 |
| `ADMIN_EMAIL` | ⚙️ wrangler.toml vars | 非敏感，可明文 |
| `APP_URL` | ⚙️ wrangler.toml vars | 前端域名 |
| `RESEND_FROM_EMAIL` | ⚙️ wrangler.toml vars | 发件人邮箱 |

### 6.2 安全检查清单

- [ ] `JWT_SECRET` 已通过 `wrangler secret` 设置，未写在代码中
- [ ] 管理员密码已从默认值修改
- [ ] `APP_URL` 已更新为生产域名
- [ ] CORS 配置中 `localhost` 已移除（生产环境仅允许前端域名）
- [ ] Resend 发件域名已验证
- [ ] D1 数据库定期备份（`wrangler d1 export`）
- [ ] KV 命名空间访问权限最小化

### 6.3 CORS 安全配置

生产环境中，确认 `apps/worker/src/index.ts` 的 CORS 配置：

```typescript
// 生产环境 CORS — APP_URL 必须设置为实际前端域名
app.use('/api/*', async (c, next) => {
  const corsMiddleware = cors({
    origin: (origin) => {
      const appUrl = c.env.APP_URL;
      if (origin === appUrl) {
        return origin;
      }
      return '';  // 拒绝其他来源
    },
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'Cookie'],
    credentials: true,
    maxAge: 86400,
  });
  return corsMiddleware(c, next);
});
```

### 6.4 数据库备份

```bash
# 导出线上 D1 数据库
npx wrangler d1 export notifyhub-db --output=backup_$(date +%Y%m%d).sql

# 恢复（谨慎使用）
# npx wrangler d1 execute notifyhub-db --file=backup_20260603.sql
```

### 6.5 监控建议

- Cloudflare Dashboard → Workers → notifyhub-api → Metrics 查看请求量/错误率
- 设置 Cloudflare Alerts：Worker 错误率超过阈值时告警
- D1 查询性能：关注慢查询日志
- Queue 消费延迟：关注 Dead Letter Queue

---

## 七、常见问题排查

### 7.1 后端启动失败

**Q: `wrangler dev` 报 `No such binding: DB`**

A: 检查 `wrangler.toml` 中 `[[d1_databases]]` 的 `database_id` 是否已替换为实际值（非 `your_d1_database_id`）。

**Q: `wrangler dev` 报 `No such binding: KV`**

A: 同上，检查 `[[kv_namespaces]]` 的 `id` 是否已替换。

**Q: 管理员未自动创建**

A: 查看终端日志中是否有 `[Init]` 相关输出。常见原因：
- D1 迁移未执行
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` 未配置

### 7.2 前端连接问题

**Q: 前端 API 请求 404**

A: 确认 `apps/web/.env.local` 中 `NEXT_PUBLIC_API_URL` 与 Worker 实际地址一致。

**Q: 前端登录后跳转 Dashboard 但又跳回登录页**

A: 检查 CORS 配置。后端 `APP_URL` 必须与前端实际域名一致，否则 Cookie 无法设置。

**Q: 本地开发时 Cookie 无法设置**

A: 确认 `withCredentials: true` 在 axios 中已配置。如果前端在 `localhost:3000`，后端在 `localhost:8787`，Cookie 的 `SameSite=Strict` 可能导致跨端口问题。开发环境可暂时改为 `SameSite=Lax`。

### 7.3 验证码 / 邮件问题

**Q: 发送验证码报错 500**

A: 检查 Resend API Key 是否正确配置：
```bash
# 查看已设置的 secrets
npx wrangler secret list
```

**Q: 本地开发无法发邮件**

A: 两个方案：
1. 配置 Resend API Key（推荐，免费额度 100 封/天）
2. 跳过邮件验证，直接从 D1 查询验证码（见[4.1 节](#41-用户认证)提示）

### 7.4 Cron 调度问题

**Q: 定时任务没有执行**

A: 逐步排查：

1. 确认任务 `enabled=1` 且 `next_run_at <= 当前时间`：
   ```bash
   npx wrangler d1 execute notifyhub-db --local \
     --command="SELECT id, name, enabled, next_run_at FROM notification_tasks WHERE enabled=1"
   ```

2. 本地开发时 `wrangler dev` 默认不触发 Cron。手动测试：
   ```bash
   curl http://localhost:8787/cdn-cgi/run-scheduled
   ```
   或使用 `--test-scheduled` 标志启动：
   ```bash
   npx wrangler dev --test-scheduled
   ```
   然后通过 `curl http://localhost:8787/__scheduled?cron=*+*+*+*+*` 触发。

3. 线上环境检查 Cron Trigger 是否绑定：
   Cloudflare Dashboard → Workers → notifyhub-api → Triggers → Cron Triggers

**Q: 任务执行失败**

A: 查看 `notification_task_runs` 表中的错误信息：
```bash
npx wrangler d1 execute notifyhub-db --local \
  --command="SELECT * FROM notification_task_runs WHERE status='failed' ORDER BY created_at DESC LIMIT 5"
```

常见原因：
- 渠道 Webhook URL 无效
- 钉钉签名不正确（Secret 配置错误）
- ntfy 服务不可达

### 7.5 部署问题

**Q: `wrangler deploy` 报权限错误**

A: 确认已 `wrangler login` 且选择的账号有 D1/KV/Queue 创建权限。

**Q: 前端 Pages 部署后白屏**

A: 检查：
- `NEXT_PUBLIC_API_URL` 环境变量是否设置为线上 Worker 地址
- 浏览器控制台是否有 CORS 错误
- 后端 `APP_URL` 是否与前端域名一致

**Q: `@cloudflare/next-on-pages` 构建失败**

A: 确认 `next.config.js` 中 `images.unoptimized: true` 已设置（Cloudflare Pages 不支持 Next.js Image Optimization）。

### 7.6 性能问题

**Q: Cron 每分钟查询 D1 太频繁**

A: Cron Triggers 最小粒度就是 1 分钟。如果任务数量少（< 100），D1 查询响应时间 < 50ms，不会有性能问题。如果任务数量大，考虑：
- 给 `next_run_at` 加索引（已有 `idx_tasks_enabled_next_run`）
- 在 KV 中缓存即将到期的任务列表
- 调整 Cron 频率（如 `*/5 * * * *` 每 5 分钟），精度降低但减少查询

---

## 附录 A：项目目录结构

```
server/
├── package.json                    # 根配置（Turborepo）
├── pnpm-workspace.yaml            # pnpm workspace
├── turbo.json                     # Turborepo 配置
├── .env.example                   # 环境变量模板
├── .gitignore
│
├── apps/
│   ├── worker/                    # Hono API (Cloudflare Workers)
│   │   ├── package.json
│   │   ├── wrangler.toml          # Workers 部署配置
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts           # 主入口
│   │       ├── routes/            # API 路由
│   │       ├── middleware/        # 中间件
│   │       ├── services/          # 业务逻辑
│   │       ├── providers/         # 渠道适配器
│   │       ├── workers/           # Cron + Queue
│   │       ├── utils/             # 工具函数
│   │       └── types/             # 类型定义
│   │
│   └── web/                       # Next.js 前端
│       ├── package.json
│       ├── next.config.js
│       ├── tailwind.config.ts
│       ├── tsconfig.json
│       ├── middleware.ts           # 路由守卫
│       └── src/
│           ├── app/               # 页面路由
│           ├── components/         # UI 组件
│           ├── lib/                # 工具库
│           ├── stores/             # 状态管理
│           └── types/              # 类型导出
│
├── packages/
│   ├── db/                        # D1 Schema + Migrations
│   │   ├── package.json
│   │   └── migrations/
│   │       ├── 0001_initial.sql
│   │       └── seed.sql
│   │
│   └── shared/                    # 共享类型 + 常量
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── types/
│           ├── constants/
│           └── utils/
│
└── docs/
    └── deployment.md              # 本文档
```

## 附录 B：API 速查表

### 认证

| Method | Path | Auth | 说明 |
|--------|------|------|------|
| POST | `/api/auth/register` | ❌ | 注册 |
| POST | `/api/auth/send-code` | ❌ | 发送验证码 |
| POST | `/api/auth/login` | ❌ | 登录 |
| POST | `/api/auth/logout` | ✅ | 登出 |
| POST | `/api/auth/forgot-password` | ❌ | 忘记密码 |
| POST | `/api/auth/reset-password` | ❌ | 重置密码 |

### 用户

| Method | Path | Auth | 说明 |
|--------|------|------|------|
| GET | `/api/me` | ✅ | 获取当前用户 |
| PUT | `/api/me` | ✅ | 修改个人资料 |

### 通知渠道

| Method | Path | Auth | 说明 |
|--------|------|------|------|
| GET | `/api/channels` | ✅ | 渠道列表 |
| POST | `/api/channels` | ✅ | 创建渠道 |
| PUT | `/api/channels/:id` | ✅ | 更新渠道 |
| DELETE | `/api/channels/:id` | ✅ | 删除渠道 |
| POST | `/api/channels/:id/test` | ✅ | 测试发送 |

### 通知任务

| Method | Path | Auth | 说明 |
|--------|------|------|------|
| GET | `/api/tasks` | ✅ | 任务列表（分页） |
| POST | `/api/tasks` | ✅ | 创建任务 |
| PUT | `/api/tasks/:id` | ✅ | 更新任务 |
| DELETE | `/api/tasks/:id` | ✅ | 删除任务 |
| POST | `/api/tasks/:id/enable` | ✅ | 启用任务 |
| POST | `/api/tasks/:id/disable` | ✅ | 禁用任务 |
| GET | `/api/tasks/:id/runs` | ✅ | 执行日志 |

### 管理员

| Method | Path | Auth | Role | 说明 |
|--------|------|------|------|------|
| GET | `/api/admin/users` | ✅ | admin | 用户列表 |
| PATCH | `/api/admin/users/:id` | ✅ | admin | 修改用户 |
| GET | `/api/admin/settings` | ✅ | admin | 系统设置 |
| PUT | `/api/admin/settings` | ✅ | admin | 更新设置 |
| GET | `/api/admin/audit-logs` | ✅ | admin | 审计日志 |

### 健康

| Method | Path | Auth | 说明 |
|--------|------|------|------|
| GET | `/api/health` | ❌ | 健康检查 |
