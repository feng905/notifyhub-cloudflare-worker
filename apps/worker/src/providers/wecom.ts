import type { NotificationProvider, SendPayload, SendResult, ChannelConfig } from './types';

/**
 * 企业微信 Webhook Provider
 * POST webhookUrl → {"msgtype":"markdown","markdown":{"content": content}}
 */
export class WeComProvider implements NotificationProvider {
  async send(payload: SendPayload, config: ChannelConfig): Promise<SendResult> {
    try {
      if (!config.webhookUrl) {
        return { success: false, error: '企业微信 Webhook URL 未配置' };
      }

      const body = JSON.stringify({
        msgtype: 'markdown',
        markdown: {
          content: payload.content,
        },
      });

      const response = await fetch(config.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });

      const result = (await response.json()) as Record<string, unknown>;

      if (response.ok && result.errcode === 0) {
        return { success: true, response: result };
      }

      return {
        success: false,
        error: `企业微信发送失败: ${result.errmsg || response.statusText}`,
        response: result,
      };
    } catch (err) {
      return {
        success: false,
        error: `企业微信发送异常: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  validateConfig(config: ChannelConfig): { valid: boolean; errors?: string[] } {
    const errors: string[] = [];
    if (!config.webhookUrl) {
      errors.push('企业微信 Webhook URL 不能为空');
    }
    try {
      new URL(config.webhookUrl || '');
    } catch {
      errors.push('企业微信 Webhook URL 格式无效');
    }
    return errors.length > 0 ? { valid: false, errors } : { valid: true };
  }
}
