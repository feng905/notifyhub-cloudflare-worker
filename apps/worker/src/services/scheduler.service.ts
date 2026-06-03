import type { ScheduleType, ScheduleConfig } from '@notifyhub/shared';
import { generateCronExpression, calculateNextRunAt, calculateSubsequentRunAt } from '../utils/cron';

/**
 * 调度服务
 * 负责生成 cron 表达式和计算下次执行时间
 */
export const SchedulerService = {
  /**
   * 生成 cron 表达式并计算下次执行时间
   */
  buildSchedule(
    type: ScheduleType,
    config: ScheduleConfig,
    timezone: string = 'Asia/Shanghai'
  ): { cronExpression: string; nextRunAt: string } {
    const cronExpression = generateCronExpression(type, config);
    const nextRunAt = calculateNextRunAt(cronExpression, timezone);
    return { cronExpression, nextRunAt };
  },

  /**
   * 任务执行后更新 next_run_at
   * 对于 once 类型，执行后返回 null 表示应自动 disable
   */
  getNextRunAfterExecution(
    scheduleType: ScheduleType,
    cronExpression: string,
    timezone: string = 'Asia/Shanghai'
  ): string | null {
    // once 类型执行后不需要下次执行时间
    if (scheduleType === 'once') {
      return null;
    }
    return calculateSubsequentRunAt(cronExpression, timezone);
  },
};
