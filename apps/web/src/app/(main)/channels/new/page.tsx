"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChannelForm } from "@/components/channels/channel-form";
import { useToast } from "@/lib/hooks";
import api from "@/lib/api";
import type { ChannelType, ChannelConfig } from "@/types";

export default function NewChannelPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (data: {
    name: string;
    type: ChannelType;
    config: ChannelConfig;
    enabled: boolean;
  }) => {
    setIsLoading(true);
    try {
      await api.post("/api/channels", data);
      toast({ title: "创建成功", description: `渠道 ${data.name} 已创建` });
      router.push("/channels");
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast({
        variant: "destructive",
        title: "创建失败",
        description: error.response?.data?.message || "请稍后重试",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">添加渠道</h1>
        <p className="text-muted-foreground">创建一个新的通知渠道</p>
      </div>
      <Card className="max-w-2xl">
        <CardContent className="pt-6">
          <ChannelForm onSubmit={handleSubmit} isLoading={isLoading} />
        </CardContent>
      </Card>
    </div>
  );
}
