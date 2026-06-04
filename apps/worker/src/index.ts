import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { AppEnv } from './types/env';
import { errorHandler } from './middleware/error-handler';
import { success } from './utils/response';
import { AdminService } from './services/admin.service';
import { handleCron } from './workers/cron';
import { handleQueue } from './workers/queue';

// 路由模块
import authRoutes from './routes/auth';
import meRoutes from './routes/me';
import channelsRoutes from './routes/channels';
import tasksRoutes from './routes/tasks';
import adminRoutes from './routes/admin';

// 创建 Hono app
const app = new Hono<AppEnv>();

// Worker 启动时初始化管理员（放在最前面的中间件中）
let initialized = false;
app.use('*', async (c, next) => {
  if (!initialized) {
    try {
      await AdminService.initAdmin(c.env);
      initialized = true;
      console.log('[Init] 管理员初始化完成');
    } catch (err) {
      console.error('[Init] 管理员初始化失败:', err);
      initialized = true;
    }
  }
  await next();
});

// 全局 CORS
app.use('/api/*', async (c, next) => {
  const corsMiddleware = cors({
    origin: (origin) => {
      // 无 origin 头（同域请求 / 服务端调用）直接放行
      if (!origin) return '*';
      // 开发环境允许 localhost
      if (origin.includes('localhost') || origin.includes('127.0.0.1')) {
        return origin;
      }
      // 生产环境：同域部署时 origin 与 Worker URL 一致
      const appUrl = c.env.APP_URL;
      if (appUrl && origin === appUrl) {
        return origin;
      }
      // 同域部署兜底：允许与当前请求 host 一致的 origin
      const requestUrl = new URL(c.req.url);
      if (new URL(origin).host === requestUrl.host) {
        return origin;
      }
      return '';
    },
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'Cookie'],
    credentials: true,
    maxAge: 86400,
  });
  return corsMiddleware(c, next);
});

// 全局错误处理
app.onError(errorHandler);

// 健康检查
app.get('/api/health', (c) => {
  return c.json({ code: 0, data: { status: 'ok', timestamp: new Date().toISOString() }, message: 'OK' });
});

// 公开设置（无需鉴权）
app.get('/api/settings/public', async (c) => {
  const result = await AdminService.getPublicSettings(c.env);
  return c.json(success(result.data, result.message));
});

// 挂载路由
app.route('/api/auth', authRoutes);
app.route('/api/me', meRoutes);
app.route('/api/channels', channelsRoutes);
app.route('/api/tasks', tasksRoutes);
app.route('/api/admin', adminRoutes);

// 404 — 委托给静态资源（SPA fallback）
app.notFound(async (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default {
  /** HTTP 请求处理 */
  fetch: app.fetch,

  /** Cron Trigger 处理 */
  async scheduled(event: ScheduledEvent, env: AppEnv['Bindings'], ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(handleCron(env));
  },

  /** Queue Consumer 处理 */
  async queue(batch: MessageBatch, env: AppEnv['Bindings']): Promise<void> {
    await handleQueue(batch, env);
  },
};
