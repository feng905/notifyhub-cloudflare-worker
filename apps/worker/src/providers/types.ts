/**
 * 通知渠道 Provider 接口定义
 */
import type { ChannelConfig as SharedChannelConfig } from '@notifyhub/shared';

/** 发送负载 */
export interface SendPayload {
  content: string;
  title?: string;
}

/** 发送结果 */
export interface SendResult {
  success: boolean;
  response?: Record<string, unknown>;
  error?: string;
}

/** 渠道配置（复用共享类型） */
export type ChannelConfig = SharedChannelConfig;

/** 通知 Provider 接口 */
export interface NotificationProvider {
  send(payload: SendPayload, config: ChannelConfig): Promise<SendResult>;
  validateConfig(config: ChannelConfig): { valid: boolean; errors?: string[] };
}
