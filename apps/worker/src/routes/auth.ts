import { Hono } from 'hono';
import type { AppEnv } from '../types/env';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { ErrorCodes } from '@notifyhub/shared';
import { success, error } from '../utils/response';
import { AuthService } from '../services/auth.service';

const auth = new Hono<AppEnv>();

/** 注册请求 schema */
const registerSchema = z.object({
  email: z.string().email('邮箱格式不正确'),
  password: z.string().min(8, '密码至少8位').max(32, '密码最长32位'),
  code: z.string().length(6, '验证码为6位数字'),
});

/** 发送验证码 schema */
const sendCodeSchema = z.object({
  email: z.string().email('邮箱格式不正确'),
  type: z.enum(['register', 'reset_password']),
});

/** 登录 schema */
const loginSchema = z.object({
  email: z.string().email('邮箱格式不正确'),
  password: z.string().min(1, '密码不能为空'),
});

/** 忘记密码 schema */
const forgotPasswordSchema = z.object({
  email: z.string().email('邮箱格式不正确'),
});

/** 重置密码 schema */
const resetPasswordSchema = z.object({
  token: z.string().min(1, '重置令牌不能为空'),
  password: z.string().min(8, '密码至少8位').max(32, '密码最长32位'),
});

/**
 * POST /api/auth/register - 注册
 */
auth.post('/register', zValidator('json', registerSchema), async (c) => {
  const { email, password, code } = c.req.valid('json');
  const result = await AuthService.register(c.env, email, password, code);

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 400);
  }

  return c.json(success(result.data, result.message), 201);
});

/**
 * POST /api/auth/send-code - 发送验证码
 */
auth.post('/send-code', zValidator('json', sendCodeSchema), async (c) => {
  const { email, type } = c.req.valid('json');
  const result = await AuthService.sendCode(c.env, email, type);

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 400);
  }

  return c.json(success(null, result.message));
});

/**
 * POST /api/auth/login - 登录
 */
auth.post('/login', zValidator('json', loginSchema), async (c) => {
  const { email, password } = c.req.valid('json');
  const result = await AuthService.login(c.env, email, password);

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 401);
  }

  // Set-Cookie：本地开发(http)不设 Secure，线上(https)设 Secure
  const isSecure = c.env.APP_URL?.startsWith('https') ?? false;
  const secureFlag = isSecure ? '; Secure' : '';
  c.header(
    'Set-Cookie',
    `access_token=${result.token}; HttpOnly${secureFlag}; SameSite=Lax; Path=/api; Max-Age=900`,
    { append: true }
  );

  return c.json(success(result.data, result.message));
});

/**
 * POST /api/auth/logout - 登出
 */
auth.post('/logout', async (c) => {
  // 从 Cookie 中获取 token（使用 indexOf 避免 JWT base64 padding '=' 导致截断）
  const cookieHeader = c.req.header('Cookie') || '';
  let token = '';
  const cookies = cookieHeader.split(';').map((s) => s.trim());
  for (const cookie of cookies) {
    const eqIndex = cookie.indexOf('=');
    if (eqIndex === -1) continue;
    const name = cookie.substring(0, eqIndex).trim();
    const value = cookie.substring(eqIndex + 1);
    if (name === 'access_token' && value) {
      token = value;
    }
  }

  if (token) {
    await AuthService.logout(c.env, token);
  }

  // 清除 Cookie
  const isSecure = c.env.APP_URL?.startsWith('https') ?? false;
  const secureFlag = isSecure ? '; Secure' : '';
  c.header(
    'Set-Cookie',
    `access_token=; HttpOnly${secureFlag}; SameSite=Lax; Path=/api; Max-Age=0`,
    { append: true }
  );

  return c.json(success(null, '登出成功'));
});

/**
 * POST /api/auth/forgot-password - 忘记密码
 */
auth.post('/forgot-password', zValidator('json', forgotPasswordSchema), async (c) => {
  const { email } = c.req.valid('json');
  const result = await AuthService.forgotPassword(c.env, email);
  return c.json(success(null, result.message));
});

/**
 * POST /api/auth/reset-password - 重置密码
 */
auth.post('/reset-password', zValidator('json', resetPasswordSchema), async (c) => {
  const { token, password } = c.req.valid('json');
  const result = await AuthService.resetPassword(c.env, token, password);

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 400);
  }

  return c.json(success(null, result.message));
});

export default auth;
