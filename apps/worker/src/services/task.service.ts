import type { AppEnv } from '../types/env';
import type { ScheduleType, ScheduleConfig, ChannelConfig } from '@notifyhub/shared';
import { ErrorCodes, intToBool, safeJsonParse } from '@notifyhub/shared';
import { generateId } from '../utils/id';
import { SchedulerService } from './scheduler.service';

interface TaskRow {
  id: string;
  user_id: string;
  channel_id: string;
  name: string;
  content: string;
  schedule_type: string;
  schedule_config: string;
  cron_expression: string;
  timezone: string;
  next_run_at: string;
  enabled: number;
  created_at: string;
  updated_at: string;
}

interface TaskRunRow {
  id: string;
  task_id: string;
  channel_id: string;
  status: string;
  retry_count: number;
  content: string;
  response: string | null;
  error: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

/**
 * 通知任务服务
 */
export const TaskService = {
  /**
   * 获取任务列表（分页）
   */
  async list(
    c: AppEnv['Bindings'],
    userId: string,
    options: { page?: number; pageSize?: number; enabled?: boolean; channelId?: string }
  ): Promise<{
    code: number;
    message: string;
    data?: { items: Record<string, unknown>[]; total: number; page: number; pageSize: number };
  }> {
    const page = Math.max(options.page || 1, 1);
    const pageSize = Math.min(Math.max(options.pageSize || 20, 1), 100);
    const offset = (page - 1) * pageSize;

    let whereClause = 'WHERE user_id = ?';
    const params: unknown[] = [userId];

    if (options.enabled !== undefined) {
      whereClause += ' AND enabled = ?';
      params.push(options.enabled ? 1 : 0);
    }
    if (options.channelId) {
      whereClause += ' AND channel_id = ?';
      params.push(options.channelId);
    }

    // 获取总数
    const countResult = await c.DB.prepare(
      `SELECT COUNT(*) as total FROM notification_tasks ${whereClause}`
    )
      .bind(...params)
      .first<{ total: number }>();

    const total = countResult?.total || 0;

    // 获取分页数据
    const results = await c.DB.prepare(
      `SELECT id, user_id, channel_id, name, content, schedule_type, schedule_config, cron_expression, timezone, next_run_at, enabled, created_at, updated_at
       FROM notification_tasks ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`
    )
      .bind(...params, pageSize, offset)
      .all<TaskRow>();

    const items = (results.results || []).map((row) => ({
      id: row.id,
      userId: row.user_id,
      channelId: row.channel_id,
      name: row.name,
      content: row.content,
      scheduleType: row.schedule_type,
      scheduleConfig: safeJsonParse<ScheduleConfig>(row.schedule_config),
      cronExpression: row.cron_expression,
      timezone: row.timezone,
      nextRunAt: row.next_run_at,
      enabled: intToBool(row.enabled),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    return {
      code: ErrorCodes.SUCCESS,
      message: '获取成功',
      data: { items, total, page, pageSize },
    };
  },

  /**
   * 创建任务
   */
  async create(
    c: AppEnv['Bindings'],
    userId: string,
    data: {
      channelId: string;
      name: string;
      content: string;
      scheduleType: ScheduleType;
      scheduleConfig: ScheduleConfig;
      timezone?: string;
      enabled?: boolean;
    }
  ): Promise<{ code: number; message: string; data?: Record<string, unknown> }> {
    // 验证渠道存在且属于当前用户
    const channel = await c.DB.prepare(
      'SELECT id FROM notification_channels WHERE id = ? AND user_id = ?'
    )
      .bind(data.channelId, userId)
      .first();

    if (!channel) {
      return { code: ErrorCodes.CHANNEL_NOT_FOUND, message: '通知渠道不存在' };
    }

    // 生成 cron 表达式和 next_run_at
    const timezone = data.timezone || 'Asia/Shanghai';
    const schedule = SchedulerService.buildSchedule(data.scheduleType, data.scheduleConfig, timezone);

    const id = generateId();
    const enabled = data.enabled !== undefined ? (data.enabled ? 1 : 0) : 1;

    // 如果任务 disabled，next_run_at 设为远未来
    const nextRunAt = enabled ? schedule.nextRunAt : '2099-12-31T23:59:59.000Z';

    await c.DB.prepare(
      `INSERT INTO notification_tasks (id, user_id, channel_id, name, content, schedule_type, schedule_config, cron_expression, timezone, next_run_at, enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
    )
      .bind(
        id,
        userId,
        data.channelId,
        data.name,
        data.content,
        data.scheduleType,
        JSON.stringify(data.scheduleConfig),
        schedule.cronExpression,
        timezone,
        nextRunAt,
        enabled
      )
      .run();

    return {
      code: ErrorCodes.SUCCESS,
      message: '创建成功',
      data: {
        id,
        name: data.name,
        cronExpression: schedule.cronExpression,
        nextRunAt,
      },
    };
  },

  /**
   * 更新任务
   */
  async update(
    c: AppEnv['Bindings'],
    userId: string,
    taskId: string,
    data: {
      channelId?: string;
      name?: string;
      content?: string;
      scheduleType?: ScheduleType;
      scheduleConfig?: ScheduleConfig;
      timezone?: string;
      enabled?: boolean;
    }
  ): Promise<{ code: number; message: string; data?: Record<string, unknown> }> {
    // 验证所属
    const task = await c.DB.prepare(
      'SELECT id, schedule_type, schedule_config, timezone, cron_expression, enabled FROM notification_tasks WHERE id = ? AND user_id = ?'
    )
      .bind(taskId, userId)
      .first<{ id: string; schedule_type: string; schedule_config: string; timezone: string; cron_expression: string; enabled: number }>();

    if (!task) {
      return { code: ErrorCodes.TASK_NOT_FOUND, message: '任务不存在' };
    }

    // 验证渠道
    if (data.channelId) {
      const channel = await c.DB.prepare(
        'SELECT id FROM notification_channels WHERE id = ? AND user_id = ?'
      )
        .bind(data.channelId, userId)
        .first();
      if (!channel) {
        return { code: ErrorCodes.CHANNEL_NOT_FOUND, message: '通知渠道不存在' };
      }
    }

    // 如果更新了调度相关字段，重新计算 cron 和 next_run_at
    let cronExpression = task.cron_expression;
    let nextRunAt: string | null = null;
    const scheduleType = data.scheduleType || (task.schedule_type as ScheduleType);
    const scheduleConfig = data.scheduleConfig || safeJsonParse<ScheduleConfig>(task.schedule_config) || ({} as ScheduleConfig);
    const timezone = data.timezone || task.timezone;

    if (data.scheduleType || data.scheduleConfig || data.timezone) {
      const schedule = SchedulerService.buildSchedule(scheduleType, scheduleConfig, timezone);
      cronExpression = schedule.cronExpression;
      nextRunAt = schedule.nextRunAt;
    }

    // 动态构建 UPDATE
    const updates: string[] = [];
    const params: unknown[] = [];

    if (data.channelId !== undefined) {
      updates.push('channel_id = ?');
      params.push(data.channelId);
    }
    if (data.name !== undefined) {
      updates.push('name = ?');
      params.push(data.name);
    }
    if (data.content !== undefined) {
      updates.push('content = ?');
      params.push(data.content);
    }
    if (data.scheduleType !== undefined) {
      updates.push('schedule_type = ?');
      params.push(data.scheduleType);
    }
    if (data.scheduleConfig !== undefined) {
      updates.push('schedule_config = ?');
      params.push(JSON.stringify(data.scheduleConfig));
    }
    if (data.timezone !== undefined) {
      updates.push('timezone = ?');
      params.push(data.timezone);
    }
    if (cronExpression !== task.cron_expression) {
      updates.push('cron_expression = ?');
      params.push(cronExpression);
    }
    // 处理 enabled 字段，同时决定 next_run_at 的最终值
    if (data.enabled !== undefined) {
      updates.push('enabled = ?');
      params.push(data.enabled ? 1 : 0);
      if (!data.enabled) {
        // 禁用时将 next_run_at 设为远未来，避免被调度器拾取
        nextRunAt = '2099-12-31T23:59:59.000Z';
      } else if (nextRunAt === null) {
        // 启用时且没有因 schedule 变化而重新计算，则重新计算 next_run_at
        const effectiveScheduleConfig = data.scheduleConfig || safeJsonParse<ScheduleConfig>(task.schedule_config) || ({} as ScheduleConfig);
        const effectiveScheduleType = data.scheduleType || (task.schedule_type as ScheduleType);
        const effectiveTimezone = data.timezone || task.timezone;
        const schedule = SchedulerService.buildSchedule(effectiveScheduleType, effectiveScheduleConfig, effectiveTimezone);
        nextRunAt = schedule.nextRunAt;
      }
    }
    // 统一处理 next_run_at 更新
    if (nextRunAt !== null) {
      updates.push('next_run_at = ?');
      params.push(nextRunAt);
    }

    if (updates.length === 0) {
      return { code: ErrorCodes.SUCCESS, message: '无更新' };
    }

    updates.push("updated_at = datetime('now')");
    params.push(taskId);

    await c.DB.prepare(`UPDATE notification_tasks SET ${updates.join(', ')} WHERE id = ?`)
      .bind(...params)
      .run();

    return { code: ErrorCodes.SUCCESS, message: '更新成功' };
  },

  /**
   * 删除任务
   */
  async delete(
    c: AppEnv['Bindings'],
    userId: string,
    taskId: string
  ): Promise<{ code: number; message: string }> {
    // 验证所属
    const task = await c.DB.prepare(
      'SELECT id FROM notification_tasks WHERE id = ? AND user_id = ?'
    )
      .bind(taskId, userId)
      .first();

    if (!task) {
      return { code: ErrorCodes.TASK_NOT_FOUND, message: '任务不存在' };
    }

    await c.DB.prepare('DELETE FROM notification_tasks WHERE id = ?')
      .bind(taskId)
      .run();

    return { code: ErrorCodes.SUCCESS, message: '删除成功' };
  },

  /**
   * 启用任务
   */
  async enable(
    c: AppEnv['Bindings'],
    userId: string,
    taskId: string
  ): Promise<{ code: number; message: string }> {
    const task = await c.DB.prepare(
      'SELECT id, schedule_type, schedule_config, timezone, cron_expression FROM notification_tasks WHERE id = ? AND user_id = ?'
    )
      .bind(taskId, userId)
      .first<{ id: string; schedule_type: string; schedule_config: string; timezone: string; cron_expression: string }>();

    if (!task) {
      return { code: ErrorCodes.TASK_NOT_FOUND, message: '任务不存在' };
    }

    // 重新计算 next_run_at
    const scheduleConfig = safeJsonParse<ScheduleConfig>(task.schedule_config) || ({} as ScheduleConfig);
    const schedule = SchedulerService.buildSchedule(
      task.schedule_type as ScheduleType,
      scheduleConfig,
      task.timezone
    );

    await c.DB.prepare(
      "UPDATE notification_tasks SET enabled = 1, next_run_at = ?, updated_at = datetime('now') WHERE id = ?"
    )
      .bind(schedule.nextRunAt, taskId)
      .run();

    return { code: ErrorCodes.SUCCESS, message: '任务已启用' };
  },

  /**
   * 禁用任务
   */
  async disable(
    c: AppEnv['Bindings'],
    userId: string,
    taskId: string
  ): Promise<{ code: number; message: string }> {
    const task = await c.DB.prepare(
      'SELECT id FROM notification_tasks WHERE id = ? AND user_id = ?'
    )
      .bind(taskId, userId)
      .first();

    if (!task) {
      return { code: ErrorCodes.TASK_NOT_FOUND, message: '任务不存在' };
    }

    await c.DB.prepare(
      "UPDATE notification_tasks SET enabled = 0, updated_at = datetime('now') WHERE id = ?"
    )
      .bind(taskId)
      .run();

    return { code: ErrorCodes.SUCCESS, message: '任务已禁用' };
  },

  /**
   * 获取任务执行日志（分页）
   */
  async getRuns(
    c: AppEnv['Bindings'],
    userId: string,
    taskId: string,
    options: { page?: number; pageSize?: number }
  ): Promise<{
    code: number;
    message: string;
    data?: { items: Record<string, unknown>[]; total: number; page: number; pageSize: number };
  }> {
    // 验证所属
    const task = await c.DB.prepare(
      'SELECT id FROM notification_tasks WHERE id = ? AND user_id = ?'
    )
      .bind(taskId, userId)
      .first();

    if (!task) {
      return { code: ErrorCodes.TASK_NOT_FOUND, message: '任务不存在' };
    }

    const page = Math.max(options.page || 1, 1);
    const pageSize = Math.min(Math.max(options.pageSize || 20, 1), 100);
    const offset = (page - 1) * pageSize;

    // 获取总数
    const countResult = await c.DB.prepare(
      'SELECT COUNT(*) as total FROM notification_task_runs WHERE task_id = ?'
    )
      .bind(taskId)
      .first<{ total: number }>();

    const total = countResult?.total || 0;

    // 获取分页数据
    const results = await c.DB.prepare(
      `SELECT id, task_id, channel_id, status, retry_count, content, response, error, started_at, completed_at, created_at
       FROM notification_task_runs WHERE task_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?`
    )
      .bind(taskId, pageSize, offset)
      .all<TaskRunRow>();

    const items = (results.results || []).map((row) => ({
      id: row.id,
      taskId: row.task_id,
      channelId: row.channel_id,
      status: row.status,
      retryCount: row.retry_count,
      content: row.content,
      response: row.response ? safeJsonParse(row.response) : null,
      error: row.error,
      startedAt: row.started_at,
      completedAt: row.completed_at,
      createdAt: row.created_at,
    }));

    return {
      code: ErrorCodes.SUCCESS,
      message: '获取成功',
      data: { items, total, page, pageSize },
    };
  },
};
