import type { AppEnv } from '../types/env';
import type { ChannelConfig } from '@notifyhub/shared';
import { safeJsonParse } from '@notifyhub/shared';
import { ProviderFactory } from '../providers';
import { generateId } from '../utils/id';

/** 队列消息体 */
interface QueueMessage {
  taskId: string;
  channelId: string;
  content: string;
  retryCount: number;
  maxRetries: number;
}

/**
 * Queue Consumer Handler
 * 处理通知发送队列消息
 */
export async function handleQueue(batch: MessageBatch<QueueMessage>, env: AppEnv['Bindings']): Promise<void> {
  for (const message of batch.messages) {
    const { taskId, channelId, content, retryCount, maxRetries } = message.body;

    console.log(`[Queue] 处理任务 ${taskId}, 重试次数: ${retryCount}/${maxRetries}`);

    // 创建 task_run 记录
    const runId = generateId();
    await env.DB.prepare(
      `INSERT INTO notification_task_runs (id, task_id, channel_id, status, retry_count, content, started_at, created_at)
       VALUES (?, ?, ?, 'pending', ?, ?, datetime('now'), datetime('now'))`
    )
      .bind(runId, taskId, channelId, retryCount, content)
      .run();

    try {
      // 从 D1 获取渠道配置
      const channel = await env.DB.prepare(
        'SELECT id, type, config FROM notification_channels WHERE id = ?'
      )
        .bind(channelId)
        .first<{ id: string; type: string; config: string }>();

      if (!channel) {
        // 渠道不存在，标记失败
        await env.DB.prepare(
          `UPDATE notification_task_runs SET status = 'failed', error = '渠道不存在', completed_at = datetime('now') WHERE id = ?`
        )
          .bind(runId)
          .run();
        message.ack();
        continue;
      }

      const config = safeJsonParse<ChannelConfig>(channel.config) || ({} as ChannelConfig);
      const provider = ProviderFactory.create(channel.type as 'wecom' | 'dingtalk' | 'feishu' | 'ntfy');

      // 调用 provider 发送通知
      const result = await provider.send(
        { content, title: 'NotifyHub 通知' },
        config
      );

      if (result.success) {
        // 成功 → 更新 task_run
        await env.DB.prepare(
          `UPDATE notification_task_runs SET status = 'success', response = ?, completed_at = datetime('now') WHERE id = ?`
        )
          .bind(JSON.stringify(result.response || {}), runId)
          .run();

        console.log(`[Queue] 任务 ${taskId} 通知发送成功`);
      } else {
        // 失败
        await handleFailure(env, runId, taskId, channelId, content, retryCount, maxRetries, result.error || '未知错误');
      }
    } catch (err) {
      // 异常
      const errorMessage = err instanceof Error ? err.message : String(err);
      await handleFailure(env, runId, taskId, channelId, content, retryCount, maxRetries, errorMessage);
    }

    message.ack();
  }
}

/**
 * 处理发送失败
 */
async function handleFailure(
  env: AppEnv['Bindings'],
  runId: string,
  taskId: string,
  channelId: string,
  content: string,
  retryCount: number,
  maxRetries: number,
  errorMessage: string
): Promise<void> {
  if (retryCount < maxRetries) {
    // 重新入队（retryCount+1, delay=5min）
    await env.DB.prepare(
      `UPDATE notification_task_runs SET status = 'retrying', error = ? WHERE id = ?`
    )
      .bind(errorMessage, runId)
      .run();

    // 获取重试间隔
    const retryDelaySetting = await env.DB.prepare(
      "SELECT value FROM system_settings WHERE key = 'notification_retry_delay_ms'"
    ).first<{ value: string }>();
    const retryDelayMs = retryDelaySetting ? parseInt(retryDelaySetting.value) : 300000; // 默认5分钟

    await env.NOTIFICATION_QUEUE.send(
      {
        taskId,
        channelId,
        content,
        retryCount: retryCount + 1,
        maxRetries,
      },
      { delaySeconds: Math.floor(retryDelayMs / 1000) }
    );

    console.log(`[Queue] 任务 ${taskId} 将在 ${Math.floor(retryDelayMs / 1000)} 秒后重试 (${retryCount + 1}/${maxRetries})`);
  } else {
    // 达到最大重试次数 → 标记失败
    await env.DB.prepare(
      `UPDATE notification_task_runs SET status = 'failed', error = ?, completed_at = datetime('now') WHERE id = ?`
    )
      .bind(errorMessage, runId)
      .run();

    console.log(`[Queue] 任务 ${taskId} 已达最大重试次数，标记为失败`);
  }
}
