import type { ChannelType } from '@notifyhub/shared';
import type { NotificationProvider } from './types';
import { WeComProvider } from './wecom';
import { DingTalkProvider } from './dingtalk';
import { FeishuProvider } from './feishu';
import { NtfyProvider } from './ntfy';

export type { NotificationProvider, SendPayload, SendResult, ChannelConfig } from './types';

/**
 * Provider 工厂
 * 根据渠道类型创建对应的通知 Provider 实例
 */
export class ProviderFactory {
  private static providers: Map<ChannelType, () => NotificationProvider> = new Map([
    ['wecom', () => new WeComProvider()],
    ['dingtalk', () => new DingTalkProvider()],
    ['feishu', () => new FeishuProvider()],
    ['ntfy', () => new NtfyProvider()],
  ]);

  /**
   * 创建指定类型的通知 Provider
   */
  static create(type: ChannelType): NotificationProvider {
    const factory = ProviderFactory.providers.get(type);
    if (!factory) {
      throw new Error(`不支持的通知渠道类型: ${type}`);
    }
    return factory();
  }

  /**
   * 注册自定义 Provider（用于扩展）
   */
  static register(type: ChannelType, factory: () => NotificationProvider): void {
    ProviderFactory.providers.set(type, factory);
  }
}
