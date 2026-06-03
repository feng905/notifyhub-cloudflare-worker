import type { NotificationProvider, SendPayload, SendResult, ChannelConfig } from './types';

/**
 * 钉钉 Webhook Provider
 * POST webhookUrl + 签名(timestamp+"\n"+secret 的 HMAC-SHA256)
 * → {"msgtype":"markdown","markdown":{"title": title, "text": content}}
 */
export class DingTalkProvider implements NotificationProvider {
  async send(payload: SendPayload, config: ChannelConfig): Promise<SendResult> {
    try {
      if (!config.webhookUrl) {
        return { success: false, error: '钉钉 Webhook URL 未配置' };
      }

      let url = config.webhookUrl;

      // 如果配置了 secret，计算签名
      if (config.secret) {
        const timestamp = Date.now();
        const stringToSign = `${timestamp}\n${config.secret}`;
        const sign = await this.hmacSha256(config.secret, stringToSign);
        const separator = url.includes('?') ? '&' : '?';
        url = `${url}${separator}timestamp=${timestamp}&sign=${encodeURIComponent(sign)}`;
      }

      const body = JSON.stringify({
        msgtype: 'markdown',
        markdown: {
          title: payload.title || '通知',
          text: payload.content,
        },
      });

      const response = await fetch(url, {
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
        error: `钉钉发送失败: ${result.errmsg || response.statusText}`,
        response: result,
      };
    } catch (err) {
      return {
        success: false,
        error: `钉钉发送异常: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  validateConfig(config: ChannelConfig): { valid: boolean; errors?: string[] } {
    const errors: string[] = [];
    if (!config.webhookUrl) {
      errors.push('钉钉 Webhook URL 不能为空');
    } else {
      try {
        new URL(config.webhookUrl);
      } catch {
        errors.push('钉钉 Webhook URL 格式无效');
      }
    }
    return errors.length > 0 ? { valid: false, errors } : { valid: true };
  }

  /**
   * HMAC-SHA256 签名
   */
  private async hmacSha256(key: string, message: string): Promise<string> {
    const encoder = new TextEncoder();
    const keyData = encoder.encode(key);
    const messageData = encoder.encode(message);

    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );

    const signature = await crypto.subtle.sign('HMAC', cryptoKey, messageData);
    return btoa(String.fromCharCode(...new Uint8Array(signature)));
  }
}
