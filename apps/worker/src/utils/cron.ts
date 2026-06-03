import type { ScheduleType, ScheduleConfig } from '@notifyhub/shared';
import { parseExpression } from 'cron-parser';

/**
 * 根据调度类型和配置生成 cron 表达式
 */
export function generateCronExpression(type: ScheduleType, config: ScheduleConfig): string {
  const { minute, hour, day, weekday, everyNMonths, months, date } = config;

  switch (type) {
    case 'once': {
      // once: {minute} {hour} {day} {month} *
      if (!date) {
        throw new Error('单次执行类型必须提供 date 字段');
      }
      const d = new Date(date);
      const month = d.getMonth() + 1;
      const dayOfMonth = d.getDate();
      return `${minute} ${hour} ${dayOfMonth} ${month} *`;
    }
    case 'daily':
      // daily: {minute} {hour} * * *
      return `${minute} ${hour} * * *`;
    case 'weekly':
      // weekly: {minute} {hour} * * {weekday} (0=Sun)
      if (weekday === undefined || weekday === null) {
        throw new Error('每周执行类型必须提供 weekday 字段');
      }
      return `${minute} ${hour} * * ${weekday}`;
    case 'monthly':
      // monthly: {minute} {hour} {day} * *
      if (!day) {
        throw new Error('每月执行类型必须提供 day 字段');
      }
      return `${minute} ${hour} ${day} * *`;
    case 'quarterly':
      // quarterly: {minute} {hour} {day} 1,4,7,10 *
      if (!day) {
        throw new Error('每季度执行类型必须提供 day 字段');
      }
      return `${minute} ${hour} ${day} 1,4,7,10 *`;
    case 'every_n_months':
      // every_n_months: {minute} {hour} {day} */{n} *
      if (!day) {
        throw new Error('每N月执行类型必须提供 day 字段');
      }
      if (!everyNMonths) {
        throw new Error('每N月执行类型必须提供 everyNMonths 字段');
      }
      return `${minute} ${hour} ${day} */${everyNMonths} *`;
    case 'specific_months':
      // specific_months: {minute} {hour} {day} {months} *
      if (!day) {
        throw new Error('指定月份执行类型必须提供 day 字段');
      }
      if (!months || months.length === 0) {
        throw new Error('指定月份执行类型必须提供 months 字段');
      }
      return `${minute} ${hour} ${day} ${months.join(',')} *`;
    default:
      throw new Error(`不支持的调度类型: ${type}`);
  }
}

/**
 * 将 Date 对象转为 SQLite datetime 格式 (YYYY-MM-DD HH:MM:SS)
 * SQLite 的 datetime('now') 返回此格式，必须保持一致才能正确比较
 */
function toSqliteDatetime(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
}

/**
 * 计算下次执行时间
 * @param cronExpression cron 表达式
 * @param timezone 时区
 * @returns SQLite datetime 格式的 UTC 时间字符串
 */
export function calculateNextRunAt(cronExpression: string, timezone: string = 'Asia/Shanghai'): string {
  try {
    const interval = parseExpression(cronExpression, {
      tz: timezone,
      currentDate: new Date(),
    });
    const next = interval.next();
    return toSqliteDatetime(next.toDate());
  } catch (err) {
    throw new Error(`无效的 cron 表达式: ${cronExpression}, 错误: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/**
 * 计算后续下次执行时间（用于执行后更新 next_run_at）
 * 排除当前时间点，获取下一个未来时间
 * @returns SQLite datetime 格式的 UTC 时间字符串
 */
export function calculateSubsequentRunAt(cronExpression: string, timezone: string = 'Asia/Shanghai'): string {
  try {
    const now = new Date();
    // 加1秒确保跳过当前时间点
    const futureDate = new Date(now.getTime() + 1000);
    const interval = parseExpression(cronExpression, {
      tz: timezone,
      currentDate: futureDate,
    });
    const next = interval.next();
    return toSqliteDatetime(next.toDate());
  } catch (err) {
    throw new Error(`计算下次执行时间失败: ${err instanceof Error ? err.message : String(err)}`);
  }
}
