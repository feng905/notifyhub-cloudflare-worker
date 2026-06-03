import { z } from 'zod';
import type { ChannelType } from './channel';
import type { ScheduleType, ScheduleConfig } from './schedule';

/** 通知任务列表项 */
export interface TaskItem {
  id: string;
  userId: string;
  channelId: string;
  name: string;
  content: string;
  scheduleType: ScheduleType;
  scheduleConfig: ScheduleConfig;
  cronExpression: string;
  timezone: string;
  nextRunAt: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

/** 创建任务请求 */
export interface TaskCreateInput {
  channelId: string;
  name: string;
  content: string;
  scheduleType: ScheduleType;
  scheduleConfig: ScheduleConfig;
  timezone?: string;
  enabled?: boolean;
}

/** 更新任务请求 */
export interface TaskUpdateInput {
  channelId?: string;
  name?: string;
  content?: string;
  scheduleType?: ScheduleType;
  scheduleConfig?: ScheduleConfig;
  timezone?: string;
  enabled?: boolean;
}

/** 任务执行记录 */
export interface TaskRunItem {
  id: string;
  taskId: string;
  channelId: string;
  status: 'pending' | 'success' | 'failed' | 'retrying';
  retryCount: number;
  content: string;
  response: string | null;
  error: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

/** Zod schema: 创建任务 */
export const taskCreateSchema = z.object({
  channelId: z.string().min(1, '渠道ID不能为空'),
  name: z.string().min(1, '任务名称不能为空').max(100, '任务名称最长100字符'),
  content: z.string().min(1, '通知内容不能为空').max(2000, '通知内容最长2000字符'),
  scheduleType: z.enum(['once', 'daily', 'weekly', 'monthly', 'quarterly', 'every_n_months', 'specific_months'] as const),
  scheduleConfig: z.object({
    hour: z.number().int().min(0).max(23),
    minute: z.number().int().min(0).max(59),
    day: z.number().int().min(1).max(31).optional(),
    weekday: z.number().int().min(0).max(6).optional(),
    everyNMonths: z.number().int().min(1).max(12).optional(),
    months: z.array(z.number().int().min(1).max(12)).min(1).optional(),
    date: z.string().optional(),
  }),
  timezone: z.string().max(50).optional(),
  enabled: z.boolean().optional(),
});

/** Zod schema: 更新任务 */
export const taskUpdateSchema = z.object({
  channelId: z.string().min(1).optional(),
  name: z.string().min(1).max(100).optional(),
  content: z.string().min(1).max(2000).optional(),
  scheduleType: z.enum(['once', 'daily', 'weekly', 'monthly', 'quarterly', 'every_n_months', 'specific_months'] as const).optional(),
  scheduleConfig: z.object({
    hour: z.number().int().min(0).max(23),
    minute: z.number().int().min(0).max(59),
    day: z.number().int().min(1).max(31).optional(),
    weekday: z.number().int().min(0).max(6).optional(),
    everyNMonths: z.number().int().min(1).max(12).optional(),
    months: z.array(z.number().int().min(1).max(12)).min(1).optional(),
    date: z.string().optional(),
  }).optional(),
  timezone: z.string().max(50).optional(),
  enabled: z.boolean().optional(),
});
