import { Hono } from 'hono';
import type { AppEnv } from '../types/env';
import { taskCreateSchema, taskUpdateSchema, ErrorCodes } from '@notifyhub/shared';
import { zValidator } from '@hono/zod-validator';
import { success, error } from '../utils/response';
import { TaskService } from '../services/task.service';
import { authMiddleware } from '../middleware/auth';
import { auditMiddleware } from '../middleware/audit';

const tasks = new Hono<AppEnv>();

// 所有任务路由都需要鉴权
tasks.use('*', authMiddleware);
// 写操作记录审计日志
tasks.use('*', auditMiddleware);

/**
 * GET /api/tasks - 获取任务列表
 */
tasks.get('/', async (c) => {
  const user = c.get('user');
  const page = parseInt(c.req.query('page') || '1');
  const pageSize = parseInt(c.req.query('pageSize') || '20');
  const enabledStr = c.req.query('enabled');
  const channelId = c.req.query('channelId');

  const enabled = enabledStr !== undefined ? enabledStr === 'true' : undefined;

  const result = await TaskService.list(c.env, user.sub, { page, pageSize, enabled, channelId });
  return c.json(success(result.data, result.message));
});

/**
 * POST /api/tasks - 创建任务
 */
tasks.post('/', zValidator('json', taskCreateSchema), async (c) => {
  const user = c.get('user');
  const body = c.req.valid('json');

  const result = await TaskService.create(c.env, user.sub, {
    channelId: body.channelId,
    name: body.name,
    content: body.content,
    scheduleType: body.scheduleType,
    scheduleConfig: body.scheduleConfig,
    timezone: body.timezone,
    enabled: body.enabled,
  });

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 400);
  }

  return c.json(success(result.data, result.message), 201);
});

/**
 * GET /api/tasks/:id/runs - 获取任务执行日志
 */
tasks.get('/:id/runs', async (c) => {
  const user = c.get('user');
  const taskId = c.req.param('id');
  const page = parseInt(c.req.query('page') || '1');
  const pageSize = parseInt(c.req.query('pageSize') || '20');

  const result = await TaskService.getRuns(c.env, user.sub, taskId, { page, pageSize });

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 404);
  }

  return c.json(success(result.data, result.message));
});

/**
 * PUT /api/tasks/:id - 更新任务
 */
tasks.put('/:id', zValidator('json', taskUpdateSchema), async (c) => {
  const user = c.get('user');
  const taskId = c.req.param('id');
  const body = c.req.valid('json');

  const result = await TaskService.update(c.env, user.sub, taskId, {
    channelId: body.channelId,
    name: body.name,
    content: body.content,
    scheduleType: body.scheduleType,
    scheduleConfig: body.scheduleConfig,
    timezone: body.timezone,
    enabled: body.enabled,
  });

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 400);
  }

  return c.json(success(result.data, result.message));
});

/**
 * DELETE /api/tasks/:id - 删除任务
 */
tasks.delete('/:id', async (c) => {
  const user = c.get('user');
  const taskId = c.req.param('id');

  const result = await TaskService.delete(c.env, user.sub, taskId);

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 404);
  }

  return c.json(success(null, result.message));
});

/**
 * POST /api/tasks/:id/enable - 启用任务
 */
tasks.post('/:id/enable', async (c) => {
  const user = c.get('user');
  const taskId = c.req.param('id');

  const result = await TaskService.enable(c.env, user.sub, taskId);

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 404);
  }

  return c.json(success(null, result.message));
});

/**
 * POST /api/tasks/:id/disable - 禁用任务
 */
tasks.post('/:id/disable', async (c) => {
  const user = c.get('user');
  const taskId = c.req.param('id');

  const result = await TaskService.disable(c.env, user.sub, taskId);

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 404);
  }

  return c.json(success(null, result.message));
});

export default tasks;
