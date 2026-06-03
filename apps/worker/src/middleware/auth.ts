import type { Context, Next } from 'hono';
import type { AppEnv } from '../types/env';
import { ErrorCodes } from '@notifyhub/shared';
import { error } from '../utils/response';
import { hashToken } from '../utils/crypto';

/**
 * JWT 鉴权中间件
 * 从 Cookie 提取 access_token，验证签名和有效期，
 * 检查 KV 黑名单，成功后注入用户信息到上下文
 */
export async function authMiddleware(c: Context<AppEnv>, next: Next): Promise<Response | void> {
  const token = getCookieToken(c);

  if (!token) {
    return c.json(error(ErrorCodes.UNAUTHORIZED, '未认证'), 401);
  }

  try {
    // 验证 JWT（必须指定 alg 防止算法混淆攻击）
    const { verify } = await import('hono/jwt');
    const payload = await verify(token, c.env.JWT_SECRET, 'HS256');

    // 检查 KV 黑名单
    const tokenHash = await hashToken(token);
    const blacklisted = await c.env.KV.get(`token_blacklist:${tokenHash}`);
    if (blacklisted) {
      return c.json(error(ErrorCodes.UNAUTHORIZED, '令牌已失效'), 401);
    }

    // 注入用户信息到上下文
    c.set('user', {
      sub: payload.sub as string,
      email: payload.email as string,
      role: payload.role as 'admin' | 'user',
    });

    await next();
  } catch {
    return c.json(error(ErrorCodes.UNAUTHORIZED, '未认证'), 401);
  }
}

/**
 * 从 Cookie 中提取 access_token
 */
function getCookieToken(c: Context<AppEnv>): string | undefined {
  const cookieHeader = c.req.header('Cookie') || '';
  const cookies = cookieHeader.split(';').map((s) => s.trim());
  for (const cookie of cookies) {
    const eqIndex = cookie.indexOf('=');
    if (eqIndex === -1) continue;
    const name = cookie.substring(0, eqIndex).trim();
    const value = cookie.substring(eqIndex + 1);
    if (name === 'access_token' && value) {
      return value;
    }
  }
  return undefined;
}
