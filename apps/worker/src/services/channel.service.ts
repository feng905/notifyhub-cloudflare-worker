import type { AppEnv } from '../types/env';
import type { ChannelType, ChannelConfig } from '@notifyhub/shared';
import { ErrorCodes, intToBool, safeJsonParse, maskSecret } from '@notifyhub/shared';
import { generateId } from '../utils/id';
import { ProviderFactory } from '../providers';

interface ChannelRow {
  id: string;
  user_id: string;
  name: string;
  type: string;
  config: string;
  enabled: number;
  last_test_at: string | null;
  last_test_result: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * 通知渠道服务
 */
export const ChannelService = {
  /**
   * 获取用户渠道列表
   */
  async list(c: AppEnv['Bindings'], userId: string): Promise<{
    code: number;
    message: string;
    data?: Record<string, unknown>[];
  }> {
    const results = await c.DB.prepare(
      'SELECT id, user_id, name, type, config, enabled, last_test_at, last_test_result, created_at, updated_at FROM notification_channels WHERE user_id = ? ORDER BY created_at DESC'
    )
      .bind(userId)
      .all<ChannelRow>();

    const items = (results.results || []).map((row) => {
      const config = safeJsonParse<ChannelConfig>(row.config) || ({} as ChannelConfig);
      // 敏感字段脱敏
      const maskedConfig = { ...config };
      if (maskedConfig.secret) {
        maskedConfig.secret = maskSecret(maskedConfig.secret, 4);
      }
      return {
        id: row.id,
        userId: row.user_id,
        name: row.name,
        type: row.type as ChannelType,
        config: maskedConfig,
        enabled: intToBool(row.enabled),
        lastTestAt: row.last_test_at,
        lastTestResult: row.last_test_result,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });

    return { code: ErrorCodes.SUCCESS, message: '获取成功', data: items };
  },

  /**
   * 创建渠道
   */
  async create(
    c: AppEnv['Bindings'],
    userId: string,
    data: { name: string; type: ChannelType; config: ChannelConfig; enabled?: boolean }
  ): Promise<{ code: number; message: string; data?: Record<string, unknown> }> {
    // 校验配置
    const provider = ProviderFactory.create(data.type);
    const validation = provider.validateConfig(data.config);
    if (!validation.valid) {
      return { code: ErrorCodes.CHANNEL_CONFIG_INVALID, message: validation.errors?.join('; ') || '渠道配置无效' };
    }

    const id = generateId();
    const enabled = data.enabled !== undefined ? (data.enabled ? 1 : 0) : 1;

    await c.DB.prepare(
      `INSERT INTO notification_channels (id, user_id, name, type, config, enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
    )
      .bind(id, userId, data.name, data.type, JSON.stringify(data.config), enabled)
      .run();

    return {
      code: ErrorCodes.SUCCESS,
      message: '创建成功',
      data: { id, name: data.name, type: data.type },
    };
  },

  /**
   * 更新渠道
   */
  async update(
    c: AppEnv['Bindings'],
    userId: string,
    channelId: string,
    data: { name?: string; config?: ChannelConfig; enabled?: boolean }
  ): Promise<{ code: number; message: string; data?: Record<string, unknown> }> {
    // 验证所属
    const channel = await c.DB.prepare(
      'SELECT id, type, config FROM notification_channels WHERE id = ? AND user_id = ?'
    )
      .bind(channelId, userId)
      .first<{ id: string; type: string; config: string }>();

    if (!channel) {
      return { code: ErrorCodes.CHANNEL_NOT_FOUND, message: '渠道不存在' };
    }

    // 校验新配置
    if (data.config) {
      const provider = ProviderFactory.create(channel.type as ChannelType);
      const validation = provider.validateConfig(data.config);
      if (!validation.valid) {
        return { code: ErrorCodes.CHANNEL_CONFIG_INVALID, message: validation.errors?.join('; ') || '渠道配置无效' };
      }
    }

    // 动态构建 UPDATE 语句
    const updates: string[] = [];
    const params: unknown[] = [];

    if (data.name !== undefined) {
      updates.push('name = ?');
      params.push(data.name);
    }
    if (data.config !== undefined) {
      updates.push('config = ?');
      params.push(JSON.stringify(data.config));
    }
    if (data.enabled !== undefined) {
      updates.push('enabled = ?');
      params.push(data.enabled ? 1 : 0);
    }

    if (updates.length === 0) {
      return { code: ErrorCodes.SUCCESS, message: '无更新' };
    }

    updates.push("updated_at = datetime('now')");
    params.push(channelId);

    await c.DB.prepare(`UPDATE notification_channels SET ${updates.join(', ')} WHERE id = ?`)
      .bind(...params)
      .run();

    return { code: ErrorCodes.SUCCESS, message: '更新成功' };
  },

  /**
   * 删除渠道
   */
  async delete(
    c: AppEnv['Bindings'],
    userId: string,
    channelId: string
  ): Promise<{ code: number; message: string }> {
    // 验证所属
    const channel = await c.DB.prepare(
      'SELECT id FROM notification_channels WHERE id = ? AND user_id = ?'
    )
      .bind(channelId, userId)
      .first();

    if (!channel) {
      return { code: ErrorCodes.CHANNEL_NOT_FOUND, message: '渠道不存在' };
    }

    // 检查关联任务
    const taskCount = await c.DB.prepare(
      'SELECT COUNT(*) as count FROM notification_tasks WHERE channel_id = ?'
    )
      .bind(channelId)
      .first<{ count: number }>();

    if (taskCount && taskCount.count > 0) {
      return { code: ErrorCodes.CHANNEL_HAS_TASKS, message: `该渠道下有 ${taskCount.count} 个关联任务，请先删除或迁移任务` };
    }

    await c.DB.prepare('DELETE FROM notification_channels WHERE id = ?')
      .bind(channelId)
      .run();

    return { code: ErrorCodes.SUCCESS, message: '删除成功' };
  },

  /**
   * 测试渠道
   */
  async test(
    c: AppEnv['Bindings'],
    userId: string,
    channelId: string
  ): Promise<{ code: number; message: string; data?: Record<string, unknown> }> {
    // 获取渠道
    const channel = await c.DB.prepare(
      'SELECT id, type, config FROM notification_channels WHERE id = ? AND user_id = ?'
    )
      .bind(channelId, userId)
      .first<{ id: string; type: string; config: string }>();

    if (!channel) {
      return { code: ErrorCodes.CHANNEL_NOT_FOUND, message: '渠道不存在' };
    }

    const config = safeJsonParse<ChannelConfig>(channel.config) || ({} as ChannelConfig);
    const provider = ProviderFactory.create(channel.type as ChannelType);

    // 发送测试消息
    const result = await provider.send(
      { content: '这是一条来自 NotifyHub 的测试消息', title: 'NotifyHub 测试' },
      config
    );

    // 更新测试结果
    const testResult = result.success ? 'success' : result.error || 'failed';
    await c.DB.prepare(
      "UPDATE notification_channels SET last_test_at = datetime('now'), last_test_result = ?, updated_at = datetime('now') WHERE id = ?"
    )
      .bind(testResult, channelId)
      .run();

    if (result.success) {
      return { code: ErrorCodes.SUCCESS, message: '测试消息发送成功', data: { success: true } };
    }

    return { code: ErrorCodes.NOTIFICATION_SEND_FAILED, message: `测试失败: ${result.error}`, data: { success: false, error: result.error } };
  },
};
