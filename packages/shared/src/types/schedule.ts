/** 调度类型 */
export type ScheduleType =
  | 'once'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'every_n_months'
  | 'specific_months';

/** 调度配置 */
export interface ScheduleConfig {
  /** 执行时间 - 小时 (0-23) */
  hour: number;
  /** 执行时间 - 分钟 (0-59) */
  minute: number;
  /** 每月几号执行 (1-31)，monthly/quarterly/every_n_months/specific_months 使用 */
  day?: number;
  /** 星期几执行 (0-6, 0=Sunday)，weekly 使用 */
  weekday?: number;
  /** 每隔 N 个月执行，every_n_months 使用 */
  everyNMonths?: number;
  /** 指定月份执行 (1-12)，specific_months 使用 */
  months?: number[];
  /** 单次执行日期 (YYYY-MM-DD)，once 使用 */
  date?: string;
}
