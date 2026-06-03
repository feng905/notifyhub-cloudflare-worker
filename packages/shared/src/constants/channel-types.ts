/** 渠道类型常量 */
export const ChannelTypes = {
  WECOM: 'wecom' as const,
  DINGTALK: 'dingtalk' as const,
  FEISHU: 'feishu' as const,
  NTFY: 'ntfy' as const,
} as const;

/** 所有渠道类型列表 */
export const ALL_CHANNEL_TYPES = [
  ChannelTypes.WECOM,
  ChannelTypes.DINGTALK,
  ChannelTypes.FEISHU,
  ChannelTypes.NTFY,
] as const;

/** 渠道类型显示名称映射 */
export const ChannelTypeLabels: Record<string, string> = {
  wecom: '企业微信',
  dingtalk: '钉钉',
  feishu: '飞书',
  ntfy: 'Ntfy',
};
