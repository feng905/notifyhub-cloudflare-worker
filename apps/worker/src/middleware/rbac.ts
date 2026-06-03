import type { Context, Next } from 'hono';
import type { AppEnv } from '../types/env';
import { ErrorCodes } from '@notifyhub/shared';
import { error } from '../utils/response';

/**
 * RBAC 角色检查中间件
 * 检查当前用户是否为 admin 角色
 */
export async function rbacMiddleware(c: Context<AppEnv>, next: Next): Promise<Response | void> {
  const user = c.get('user');

  if (!user || user.role !== 'admin') {
    return c.json(error(ErrorCodes.FORBIDDEN, '无权限'), 403);
  }

  await next();
}
