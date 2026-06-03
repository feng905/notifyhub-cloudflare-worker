import type { NotificationProvider, SendPayload, SendResult, ChannelConfig } from './types';

/**
 * 飞书 Webhook Provider
 * POST webhookUrl → {"msg_type":"interactive","card":{"elements":[{"tag":"div","text":{"tag":"lark_md","content": content}}]}}
 */
export class FeishuProvider implements NotificationProvider {
  async send(payload: SendPayload, config: ChannelConfig): Promise<SendResult> {
    try {
      if (!config.webhookUrl) {
        return { success: false, error: '飞书 Webhook URL 未配置' };
      }

      const body = JSON.stringify({
        msg_type: 'interactive',
        card: {
          elements: [
            {
              tag: 'div',
              text: {
                tag: 'lark_md',
                content: payload.content,
              },
            },
          ],
        },
      });

      const response = await fetch(config.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });

      const result = (await response.json()) as Record<string, unknown>;

      // 飞书返回 code: 0 表示成功
      if (response.ok && (result.code === 0 || result.StatusCode === 0)) {
        return { success: true, response: result };
      }

      return {
        success: false,
        error: `飞书发送失败: ${result.msg || result.StatusMessage || response.statusText}`,
        response: result,
      };
    } catch (err) {
      return {
        success: false,
        error: `飞书发送异常: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  validateConfig(config: ChannelConfig): { valid: boolean; errors?: string[] } {
    const errors: string[] = [];
    if (!config.webhookUrl) {
      errors.push('飞书 Webhook URL 不能为空');
    } else {
      try {
        new URL(config.webhookUrl);
      } catch {
        errors.push('飞书 Webhook URL 格式无效');
      }
    }
    return errors.length > 0 ? { valid: false, errors } : { valid: true };
  }
}
