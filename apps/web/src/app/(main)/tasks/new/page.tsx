"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { TaskForm } from "@/components/tasks/task-form";
import { useToast } from "@/lib/hooks";
import api from "@/lib/api";
import type { ScheduleType, ScheduleConfig } from "@/types";

export default function NewTaskPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (data: {
    name: string;
    content: string;
    channelId: string;
    scheduleType: ScheduleType;
    scheduleConfig: ScheduleConfig;
    timezone: string;
    enabled: boolean;
  }) => {
    setIsLoading(true);
    try {
      await api.post("/api/tasks", data);
      toast({ title: "创建成功", description: `任务 ${data.name} 已创建` });
      router.push("/tasks");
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
        <h1 className="text-2xl font-bold">创建任务</h1>
        <p className="text-muted-foreground">创建一个新的定时通知任务</p>
      </div>
      <Card className="max-w-2xl">
        <CardContent className="pt-6">
          <TaskForm onSubmit={handleSubmit} isLoading={isLoading} />
        </CardContent>
      </Card>
    </div>
  );
}
