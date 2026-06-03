import type { AppEnv } from '../types/env';
import type { ChannelConfig } from '@notifyhub/shared';
import { safeJsonParse } from '@notifyhub/shared';
import { ProviderFactory } from '../providers';
import { SchedulerService } from '../services/scheduler.service';
import { generateId } from '../utils/id';

interface DueTask {
  id: string;
  user_id: string;
  channel_id: string;
  name: string;
  content: string;
  schedule_type: string;
  schedule_config: string;
  cron_expression: string;
  timezone: string;
}

/**
 * Cron Trigger Handler
 * 每分钟执行一次，检查到期任务并入队
 */
export async function handleCron(env: AppEnv['Bindings']): Promise<void> {
  console.log('[Cron] 开始检查到期任务...');

  try {
    // 查询所有到期任务
    // 使用 REPLACE 处理 ISO 8601 格式(T/Z)和 SQLite datetime 格式(空格)的兼容
    const results = await env.DB.prepare(
      `SELECT id, user_id, channel_id, name, content, schedule_type, schedule_config, cron_expression, timezone
       FROM notification_tasks
       WHERE enabled = 1 AND REPLACE(REPLACE(next_run_at, 'T', ' '), 'Z', '') <= datetime('now')`
    ).all<DueTask>();

    const dueTasks = results.results || [];
    console.log(`[Cron] 发现 ${dueTasks.length} 个到期任务`);

    for (const task of dueTasks) {
      try {
        // 检查去重窗口（±60秒内是否有 task_run）
        const recentRun = await env.DB.prepare(
          `SELECT id FROM notification_task_runs
           WHERE task_id = ?
           AND created_at >= datetime('now', '-60 seconds')
           AND created_at <= datetime('now', '+60 seconds')
           LIMIT 1`
        )
          .bind(task.id)
          .first();

        if (recentRun) {
          console.log(`[Cron] 任务 ${task.id} 在去重窗口内已有执行记录，跳过`);
          continue;
        }

        // 获取最大重试次数
        const retryMaxSetting = await env.DB.prepare(
          "SELECT value FROM system_settings WHERE key = 'notification_retry_max'"
        ).first<{ value: string }>();
        const maxRetries = retryMaxSetting ? parseInt(retryMaxSetting.value) : 3;

        // 入队通知
        await env.NOTIFICATION_QUEUE.send({
          taskId: task.id,
          channelId: task.channel_id,
          content: task.content,
          retryCount: 0,
          maxRetries,
        });

        console.log(`[Cron] 任务 ${task.id} 已入队`);

        // 更新 next_run_at
        if (task.schedule_type === 'once') {
          // 单次任务执行后自动 disable
          await env.DB.prepare(
            "UPDATE notification_tasks SET enabled = 0, updated_at = datetime('now') WHERE id = ?"
          )
            .bind(task.id)
            .run();
          console.log(`[Cron] 单次任务 ${task.id} 已自动禁用`);
        } else {
          // 重新计算 next_run_at
          const scheduleConfig = safeJsonParse(task.schedule_config) || {};
          const nextRunAt = SchedulerService.getNextRunAfterExecution(
            task.schedule_type as 'once' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'every_n_months' | 'specific_months',
            task.cron_expression,
            task.timezone
          );

          if (nextRunAt) {
            await env.DB.prepare(
              "UPDATE notification_tasks SET next_run_at = ?, updated_at = datetime('now') WHERE id = ?"
            )
              .bind(nextRunAt, task.id)
              .run();
            console.log(`[Cron] 任务 ${task.id} 下次执行时间: ${nextRunAt}`);
          }
        }
      } catch (taskErr) {
        console.error(`[Cron] 处理任务 ${task.id} 失败:`, taskErr);
      }
    }
  } catch (err) {
    console.error('[Cron] 执行异常:', err);
  }

  console.log('[Cron] 检查完成');
}
