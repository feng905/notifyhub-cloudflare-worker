"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { TaskForm } from "@/components/tasks/task-form";
import { useToast } from "@/lib/hooks";
import api from "@/lib/api";
import type { TaskItem, ScheduleType, ScheduleConfig } from "@/types";
import { Loader2 } from "lucide-react";

export default function EditTaskClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const taskId = searchParams.get("id");
  const { toast } = useToast();
  const [task, setTask] = useState<TaskItem | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);

  useEffect(() => {
    if (!taskId) {
      toast({ variant: "destructive", title: "缺少任务 ID" });
      router.push("/tasks");
      return;
    }

    async function fetchTask() {
      try {
        const res = await api.get("/api/tasks", { params: { page: 1, pageSize: 1000 } });
        const items: TaskItem[] = res.data.data.items || [];
        const found = items.find((t) => t.id === taskId);
        if (!found) {
          toast({ variant: "destructive", title: "任务不存在" });
          router.push("/tasks");
          return;
        }
        setTask(found);
      } catch {
        toast({ variant: "destructive", title: "加载任务信息失败" });
        router.push("/tasks");
      } finally {
        setPageLoading(false);
      }
    }
    fetchTask();
  }, [taskId, router, toast]);

  const handleSubmit = async (data: {
    name: string;
    content: string;
    channelId: string;
    scheduleType: ScheduleType;
    scheduleConfig: ScheduleConfig;
    timezone: string;
    enabled: boolean;
  }) => {
    if (!task) return;
    setIsLoading(true);
    try {
      await api.put(`/api/tasks/${task.id}`, data);
      toast({ title: "更新成功", description: `任务 ${data.name} 已更新` });
      router.push("/tasks");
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
        <h1 className="text-2xl font-bold">编辑任务</h1>
        <p className="text-muted-foreground">修改任务配置</p>
      </div>
      <Card className="max-w-2xl">
        <CardContent className="pt-6">
          <TaskForm task={task || undefined} onSubmit={handleSubmit} isLoading={isLoading} />
        </CardContent>
      </Card>
    </div>
  );
}
