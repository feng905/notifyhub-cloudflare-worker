import type { Context, Next } from 'hono';
import type { AppEnv } from '../types/env';
import { generateId } from '../utils/id';

/**
 * 审计日志中间件
 * 对匹配的路由记录审计日志到 audit_logs 表
 * 自动捕获 user_id, action, resource_type, resource_id, ip, user_agent
 */
export async function auditMiddleware(c: Context<AppEnv>, next: Next): Promise<void> {
  await next();

  // 只记录写操作（POST, PUT, PATCH, DELETE）
  const method = c.req.method;
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    return;
  }

  try {
    const user = c.get('user');
    const userId = user?.sub || null;
    const path = new URL(c.req.url).pathname;
    const action = `${method} ${path}`;

    // 从路径中提取资源类型和 ID
    const pathParts = path.split('/').filter(Boolean);
    // /api/channels/:id → resourceType=channels, resourceId=id
    let resourceType = '';
    let resourceId: string | null = null;

    if (pathParts.length >= 2) {
      resourceType = pathParts[1]; // e.g., channels, tasks, admin
      // 如果路径中有 ID（第3段）
      if (pathParts.length >= 3 && pathParts[2]) {
        // 检查是否为有效 ID 段（排除特殊操作如 test, enable, disable）
        const possibleId = pathParts[2];
        if (!['test', 'enable', 'disable', 'settings', 'audit-logs', 'users'].includes(possibleId)) {
          resourceId = possibleId;
        }
      }
      // 处理 /api/admin/users/:id 的情况
      if (resourceType === 'admin' && pathParts.length >= 4) {
        resourceType = pathParts[2]; // users
        resourceId = pathParts[3] || null;
      }
    }

    // 构建审计详情
    const detail = JSON.stringify({
      method,
      path,
      status: c.res?.status,
    });

    const id = generateId();
    const ipAddress = c.req.header('X-Forwarded-For') || c.req.header('X-Real-IP') || '';
    const userAgent = c.req.header('User-Agent') || '';

    await c.env.DB.prepare(
      `INSERT INTO audit_logs (id, user_id, action, resource_type, resource_id, detail, ip_address, user_agent, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    )
      .bind(id, userId, action, resourceType, resourceId, detail, ipAddress, userAgent)
      .run();
  } catch {
    // 审计日志写入失败不应影响正常响应
    console.error('审计日志写入失败');
  }
}
