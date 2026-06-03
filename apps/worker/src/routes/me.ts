import { Hono } from 'hono';
import type { AppEnv } from '../types/env';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { ErrorCodes } from '@notifyhub/shared';
import { success, error } from '../utils/response';
import { UserService } from '../services/user.service';
import { authMiddleware } from '../middleware/auth';

const me = new Hono<AppEnv>();

// 所有 /me 路由都需要鉴权
me.use('*', authMiddleware);

/** 更新用户信息 schema */
const updateProfileSchema = z.object({
  nickname: z.string().max(50, '昵称最长50字符').optional(),
  oldPassword: z.string().min(8).max(32).optional(),
  newPassword: z.string().min(8, '密码至少8位').max(32, '密码最长32位').optional(),
}).refine(
  (data) => {
    // 如果提供了 newPassword，必须同时提供 oldPassword
    if (data.newPassword && !data.oldPassword) return false;
    return true;
  },
  { message: '修改密码时需提供原密码' }
);

/**
 * GET /api/me - 获取当前用户信息
 */
me.get('/', async (c) => {
  const user = c.get('user');
  const result = await UserService.getProfile(c.env, user.sub);

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 404);
  }

  return c.json(success(result.data, result.message));
});

/**
 * PUT /api/me - 更新当前用户信息
 */
me.put('/', zValidator('json', updateProfileSchema), async (c) => {
  const user = c.get('user');
  const body = c.req.valid('json');

  const result = await UserService.updateProfile(c.env, user.sub, {
    nickname: body.nickname,
    oldPassword: body.oldPassword,
    newPassword: body.newPassword,
  });

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 400);
  }

  return c.json(success(result.data, result.message));
});

export default me;
