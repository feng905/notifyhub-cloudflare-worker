import type { NotificationProvider, SendPayload, SendResult, ChannelConfig } from './types';

/**
 * Ntfy Provider
 * POST serverUrl/topic → body=content, headers: Title: title, Markdown: yes
 */
export class NtfyProvider implements NotificationProvider {
  async send(payload: SendPayload, config: ChannelConfig): Promise<SendResult> {
    try {
      if (!config.serverUrl) {
        return { success: false, error: 'Ntfy 服务器地址未配置' };
      }
      if (!config.topic) {
        return { success: false, error: 'Ntfy Topic 未配置' };
      }

      const url = `${config.serverUrl.replace(/\/$/, '')}/${config.topic}`;

      const headers: Record<string, string> = {
        'Content-Type': 'text/plain',
        'Markdown': 'yes',
      };

      if (payload.title) {
        headers['Title'] = payload.title;
      }

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: payload.content,
      });

      if (response.ok) {
        const resultText = await response.text();
        return {
          success: true,
          response: { status: response.status, body: resultText },
        };
      }

      return {
        success: false,
        error: `Ntfy 发送失败: ${response.status} ${response.statusText}`,
      };
    } catch (err) {
      return {
        success: false,
        error: `Ntfy 发送异常: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  validateConfig(config: ChannelConfig): { valid: boolean; errors?: string[] } {
    const errors: string[] = [];
    if (!config.serverUrl) {
      errors.push('Ntfy 服务器地址不能为空');
    } else {
      try {
        new URL(config.serverUrl);
      } catch {
        errors.push('Ntfy 服务器地址格式无效');
      }
    }
    if (!config.topic) {
      errors.push('Ntfy Topic 不能为空');
    }
    return errors.length > 0 ? { valid: false, errors } : { valid: true };
  }
}
