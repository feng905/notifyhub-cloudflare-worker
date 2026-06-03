import type { Context } from 'hono';
import type { AppEnv } from '../types/env';
import { ErrorCodes } from '@notifyhub/shared';
import { error } from '../utils/response';
import { ZodError } from 'zod';

/**
 * 全局错误处理中间件
 * 捕获所有未处理异常并返回统一格式
 */
export async function errorHandler(err: Error, c: Context<AppEnv>): Promise<Response> {
  console.error('未捕获异常:', err);

  // Zod 校验错误
  if (err instanceof ZodError) {
    const messages = err.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; ');
    return c.json(error(ErrorCodes.INVALID_PARAMS, messages), 400);
  }

  // HTTPException (Hono 内置)
  if ('status' in err && typeof (err as { status: unknown }).status === 'number') {
    const status = (err as { status: number }).status;
    const message = err.message || '请求错误';
    return c.json(error(status, message), status);
  }

  // 其他错误
  return c.json(error(ErrorCodes.INTERNAL_ERROR, '内部服务器错误'), 500);
}
