import type { AppEnv } from '../types/env';

interface EmailOptions {
  to: string;
  subject: string;
  content: string;
}

interface EmailResult {
  success: boolean;
  error?: string;
}

/**
 * 邮件发送服务
 * 使用 Resend API 发送邮件
 */
export async function sendEmail(c: AppEnv['Bindings'], options: EmailOptions): Promise<EmailResult> {
  try {
    const apiKey = c.RESEND_API_KEY;
    if (!apiKey) {
      return { success: false, error: '邮件服务未配置 API Key' };
    }

    const fromEmail = c.RESEND_FROM_EMAIL || 'notify@notifyhub.dev';
    const fromName = c.RESEND_FROM_NAME || 'NotifyHub';

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: [options.to],
        subject: options.subject,
        text: options.content,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error('Resend API 错误:', response.status, errorBody);
      return { success: false, error: `邮件发送失败: ${response.status}` };
    }

    return { success: true };
  } catch (err) {
    console.error('邮件发送异常:', err);
    return { success: false, error: `邮件发送异常: ${err instanceof Error ? err.message : String(err)}` };
  }
}
