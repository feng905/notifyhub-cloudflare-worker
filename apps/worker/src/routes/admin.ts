import { Hono } from 'hono';
import type { AppEnv } from '../types/env';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { ErrorCodes } from '@notifyhub/shared';
import { success, error } from '../utils/response';
import { AdminService } from '../services/admin.service';
import { authMiddleware } from '../middleware/auth';
import { rbacMiddleware } from '../middleware/rbac';
import { auditMiddleware } from '../middleware/audit';

const admin = new Hono<AppEnv>();

// 所有管理路由都需要鉴权 + RBAC
admin.use('*', authMiddleware);
admin.use('*', rbacMiddleware);
// 写操作记录审计日志
admin.use('*', auditMiddleware);

/** 创建用户 schema */
const createUserSchema = z.object({
  email: z.string().email('邮箱格式不正确'),
  password: z.string().min(8, '密码至少8位').max(32, '密码最长32位'),
  nickname: z.string().min(1, '昵称不能为空').max(20, '昵称最长20字符').optional(),
  role: z.enum(['admin', 'user']).optional(),
});

/** 更新用户 schema */
const updateUserSchema = z.object({
  role: z.enum(['admin', 'user']).optional(),
  status: z.enum(['active', 'disabled']).optional(),
  newPassword: z.string().min(8, '密码至少8位').max(32, '密码最长32位').optional(),
});

/** 更新设置 schema */
const updateSettingsSchema = z.record(z.string(), z.string());

/**
 * POST /api/admin/users - 创建用户
 */
admin.post('/users', zValidator('json', createUserSchema), async (c) => {
  const body = c.req.valid('json');

  const result = await AdminService.createUser(c.env, {
    email: body.email,
    password: body.password,
    nickname: body.nickname,
    role: body.role,
  });

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 400);
  }

  return c.json(success(null, result.message), 201);
});

/**
 * GET /api/admin/users - 获取用户列表
 */
admin.get('/users', async (c) => {
  const page = parseInt(c.req.query('page') || '1');
  const pageSize = parseInt(c.req.query('pageSize') || '20');
  const search = c.req.query('search');
  const role = c.req.query('role');
  const status = c.req.query('status');

  const result = await AdminService.listUsers(c.env, { page, pageSize, search, role, status });
  return c.json(success(result.data, result.message));
});

/**
 * PATCH /api/admin/users/:id - 修改用户信息
 */
admin.patch('/users/:id', zValidator('json', updateUserSchema), async (c) => {
  const userId = c.req.param('id');
  const body = c.req.valid('json');

  const result = await AdminService.updateUser(c.env, userId, {
    role: body.role,
    status: body.status,
    newPassword: body.newPassword,
  });

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 400);
  }

  return c.json(success(null, result.message));
});

/**
 * GET /api/admin/settings - 获取系统设置
 */
admin.get('/settings', async (c) => {
  const result = await AdminService.getSettings(c.env);
  return c.json(success(result.data, result.message));
});

/**
 * PUT /api/admin/settings - 更新系统设置
 */
admin.put('/settings', zValidator('json', updateSettingsSchema), async (c) => {
  const body = c.req.valid('json');

  const result = await AdminService.updateSettings(c.env, body);

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 400);
  }

  return c.json(success(null, result.message));
});

/**
 * GET /api/admin/audit-logs - 获取审计日志
 */
admin.get('/audit-logs', async (c) => {
  const page = parseInt(c.req.query('page') || '1');
  const pageSize = parseInt(c.req.query('pageSize') || '20');
  const userId = c.req.query('userId');
  const action = c.req.query('action');
  const resourceType = c.req.query('resourceType');

  const result = await AdminService.getAuditLogs(c.env, { page, pageSize, userId, action, resourceType });
  return c.json(success(result.data, result.message));
});

export default admin;
