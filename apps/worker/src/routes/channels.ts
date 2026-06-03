import { Hono } from 'hono';
import type { AppEnv } from '../types/env';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { ErrorCodes, ChannelTypes } from '@notifyhub/shared';
import { success, error } from '../utils/response';
import { ChannelService } from '../services/channel.service';
import { authMiddleware } from '../middleware/auth';
import { auditMiddleware } from '../middleware/audit';

const channels = new Hono<AppEnv>();

// 所有渠道路由都需要鉴权
channels.use('*', authMiddleware);
// 写操作记录审计日志
channels.use('*', auditMiddleware);

/** 创建渠道 schema */
const createChannelSchema = z.object({
  name: z.string().min(1, '渠道名称不能为空').max(100, '渠道名称最长100字符'),
  type: z.enum([ChannelTypes.WECOM, ChannelTypes.DINGTALK, ChannelTypes.FEISHU, ChannelTypes.NTFY]),
  config: z.object({
    type: z.enum([ChannelTypes.WECOM, ChannelTypes.DINGTALK, ChannelTypes.FEISHU, ChannelTypes.NTFY]),
    webhookUrl: z.string().url().optional(),
    secret: z.string().optional(),
    serverUrl: z.string().url().optional(),
    topic: z.string().optional(),
  }),
  enabled: z.boolean().optional(),
});

/** 更新渠道 schema */
const updateChannelSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  config: z.object({
    type: z.enum([ChannelTypes.WECOM, ChannelTypes.DINGTALK, ChannelTypes.FEISHU, ChannelTypes.NTFY]).optional(),
    webhookUrl: z.string().url().optional(),
    secret: z.string().optional(),
    serverUrl: z.string().url().optional(),
    topic: z.string().optional(),
  }).optional(),
  enabled: z.boolean().optional(),
});

/**
 * GET /api/channels - 获取渠道列表
 */
channels.get('/', async (c) => {
  const user = c.get('user');
  const result = await ChannelService.list(c.env, user.sub);
  return c.json(success(result.data, result.message));
});

/**
 * POST /api/channels - 创建渠道
 */
channels.post('/', zValidator('json', createChannelSchema), async (c) => {
  const user = c.get('user');
  const body = c.req.valid('json');

  const result = await ChannelService.create(c.env, user.sub, {
    name: body.name,
    type: body.type,
    config: body.config,
    enabled: body.enabled,
  });

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 400);
  }

  return c.json(success(result.data, result.message), 201);
});

/**
 * PUT /api/channels/:id - 更新渠道
 */
channels.put('/:id', zValidator('json', updateChannelSchema), async (c) => {
  const user = c.get('user');
  const channelId = c.req.param('id');
  const body = c.req.valid('json');

  const result = await ChannelService.update(c.env, user.sub, channelId, {
    name: body.name,
    config: body.config,
    enabled: body.enabled,
  });

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 400);
  }

  return c.json(success(null, result.message));
});

/**
 * DELETE /api/channels/:id - 删除渠道
 */
channels.delete('/:id', async (c) => {
  const user = c.get('user');
  const channelId = c.req.param('id');

  const result = await ChannelService.delete(c.env, user.sub, channelId);

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 400);
  }

  return c.json(success(null, result.message));
});

/**
 * POST /api/channels/:id/test - 测试渠道
 */
channels.post('/:id/test', async (c) => {
  const user = c.get('user');
  const channelId = c.req.param('id');

  const result = await ChannelService.test(c.env, user.sub, channelId);

  if (result.code !== ErrorCodes.SUCCESS) {
    return c.json(error(result.code, result.message), 400);
  }

  return c.json(success(result.data, result.message));
});

export default channels;
