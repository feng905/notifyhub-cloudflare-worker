"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ChannelItem, ChannelType, ChannelConfig } from "@/types";
import { ChannelTypeLabels } from "@/types";

const channelFormSchema = z.object({
  name: z.string().min(1, "渠道名称不能为空").max(50, "渠道名称最长50字符"),
  type: z.enum(["wecom", "dingtalk", "feishu", "ntfy"] as const),
  enabled: z.boolean(),
  webhookUrl: z.string().optional(),
  secret: z.string().optional(),
  serverUrl: z.string().optional(),
  topic: z.string().optional(),
});

type ChannelFormData = z.infer<typeof channelFormSchema>;

interface ChannelFormProps {
  channel?: ChannelItem;
  onSubmit: (data: { name: string; type: ChannelType; config: ChannelConfig; enabled: boolean }) => void;
  isLoading?: boolean;
}

export function ChannelForm({ channel, onSubmit, isLoading }: ChannelFormProps) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ChannelFormData>({
    resolver: zodResolver(channelFormSchema),
    defaultValues: {
      name: channel?.name || "",
      type: channel?.type || "wecom",
      enabled: channel?.enabled ?? true,
      webhookUrl: channel?.config?.webhookUrl || "",
      secret: channel?.config?.secret || "",
      serverUrl: channel?.config?.serverUrl || "",
      topic: channel?.config?.topic || "",
    },
  });

  const selectedType = watch("type");
  const enabled = watch("enabled");

  const handleFormSubmit = (data: ChannelFormData) => {
    const config: ChannelConfig = { type: data.type };
    if (data.type === "wecom" || data.type === "dingtalk" || data.type === "feishu") {
      config.webhookUrl = data.webhookUrl;
    }
    if (data.type === "dingtalk") {
      config.secret = data.secret;
    }
    if (data.type === "ntfy") {
      config.serverUrl = data.serverUrl;
      config.topic = data.topic;
    }
    onSubmit({ name: data.name, type: data.type, config, enabled: data.enabled });
  };

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="name">渠道名称</Label>
        <Input id="name" placeholder="例如：企业微信群机器人" {...register("name")} />
        {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="type">渠道类型</Label>
        <Select
          value={selectedType}
          onValueChange={(v) => setValue("type", v as ChannelType)}
          disabled={!!channel}
        >
          <SelectTrigger>
            <SelectValue placeholder="选择渠道类型" />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(ChannelTypeLabels).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center justify-between">
        <Label htmlFor="enabled">启用状态</Label>
        <Switch
          checked={enabled}
          onCheckedChange={(checked) => setValue("enabled", checked)}
        />
      </div>

      {/* Dynamic config fields based on type */}
      {(selectedType === "wecom" || selectedType === "dingtalk" || selectedType === "feishu") && (
        <div className="space-y-4 rounded-lg border p-4">
          <h3 className="font-medium">
            {ChannelTypeLabels[selectedType]} 配置
          </h3>
          <div className="space-y-2">
            <Label htmlFor="webhookUrl">Webhook URL</Label>
            <Input
              id="webhookUrl"
              placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=..."
              {...register("webhookUrl")}
            />
            {errors.webhookUrl && (
              <p className="text-sm text-destructive">{errors.webhookUrl.message}</p>
            )}
          </div>
          {selectedType === "dingtalk" && (
            <div className="space-y-2">
              <Label htmlFor="secret">加签密钥（可选）</Label>
              <Input
                id="secret"
                placeholder="SEC..."
                {...register("secret")}
              />
            </div>
          )}
        </div>
      )}

      {selectedType === "ntfy" && (
        <div className="space-y-4 rounded-lg border p-4">
          <h3 className="font-medium">Ntfy 配置</h3>
          <div className="space-y-2">
            <Label htmlFor="serverUrl">服务器地址</Label>
            <Input
              id="serverUrl"
              placeholder="https://ntfy.sh"
              {...register("serverUrl")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="topic">Topic</Label>
            <Input
              id="topic"
              placeholder="my-topic"
              {...register("topic")}
            />
          </div>
        </div>
      )}

      <Button type="submit" className="w-full" disabled={isLoading}>
        {isLoading ? "保存中..." : channel ? "更新渠道" : "创建渠道"}
      </Button>
    </form>
  );
}
