"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { ChannelForm } from "@/components/channels/channel-form";
import { useToast } from "@/lib/hooks";
import api from "@/lib/api";
import type { ChannelItem, ChannelType, ChannelConfig } from "@/types";
import { Loader2 } from "lucide-react";

export default function EditChannelClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const channelId = searchParams.get("id");
  const { toast } = useToast();
  const [channel, setChannel] = useState<ChannelItem | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);

  useEffect(() => {
    if (!channelId) {
      toast({ variant: "destructive", title: "缺少渠道 ID" });
      router.push("/channels");
      return;
    }

    async function fetchChannel() {
      try {
        const res = await api.get(`/api/channels`);
        const channels: ChannelItem[] = res.data.data || [];
        const found = channels.find((c) => c.id === channelId);
        if (!found) {
          toast({ variant: "destructive", title: "渠道不存在" });
          router.push("/channels");
          return;
        }
        setChannel(found);
      } catch {
        toast({ variant: "destructive", title: "加载渠道信息失败" });
        router.push("/channels");
      } finally {
        setPageLoading(false);
      }
    }
    fetchChannel();
  }, [channelId, router, toast]);

  const handleSubmit = async (data: {
    name: string;
    type: ChannelType;
    config: ChannelConfig;
    enabled: boolean;
  }) => {
    if (!channel) return;
    setIsLoading(true);
    try {
      await api.put(`/api/channels/${channel.id}`, { name: data.name, config: data.config, enabled: data.enabled });
      toast({ title: "更新成功", description: `渠道 ${data.name} 已更新` });
      router.push("/channels");
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast({
        variant: "destructive",
        title: "更新失败",
        description: error.response?.data?.message || "请稍后重试",
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (pageLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">编辑渠道</h1>
        <p className="text-muted-foreground">修改渠道配置</p>
      </div>
      <Card className="max-w-2xl">
        <CardContent className="pt-6">
          <ChannelForm channel={channel || undefined} onSubmit={handleSubmit} isLoading={isLoading} />
        </CardContent>
      </Card>
    </div>
  );
}
