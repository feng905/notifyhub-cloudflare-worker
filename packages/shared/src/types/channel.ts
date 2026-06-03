/** 渠道类型 */
export type ChannelType = 'wecom' | 'dingtalk' | 'feishu' | 'ntfy';

/** 渠道配置 */
export interface ChannelConfig {
  type: ChannelType;
  webhookUrl?: string;
  secret?: string;
  serverUrl?: string;
  topic?: string;
}

/** 渠道列表项 */
export interface ChannelItem {
  id: string;
  userId: string;
  name: string;
  type: ChannelType;
  config: ChannelConfig;
  enabled: boolean;
  lastTestAt: string | null;
  lastTestResult: string | null;
  createdAt: string;
  updatedAt: string;
}

/** 创建渠道请求 */
export interface ChannelCreateInput {
  name: string;
  type: ChannelType;
  config: ChannelConfig;
  enabled?: boolean;
}

/** 更新渠道请求 */
export interface ChannelUpdateInput {
  name?: string;
  config?: ChannelConfig;
  enabled?: boolean;
}
