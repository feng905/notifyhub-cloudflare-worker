"use client";

import { useState, useEffect } from "react";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScheduleConfigForm } from "@/components/tasks/schedule-config";
import api from "@/lib/api";
import type { ChannelItem, ScheduleType, ScheduleConfig, TaskItem } from "@/types";
import { ScheduleTypeLabels } from "@/lib/utils";

const taskFormSchema = z.object({
  name: z.string().min(1, "任务名称不能为空").max(100, "任务名称最长100字符"),
  content: z.string().min(1, "通知内容不能为空").max(2000, "通知内容最长2000字符"),
  channelId: z.string().min(1, "请选择通知渠道"),
  enabled: z.boolean(),
});

type TaskFormData = z.infer<typeof taskFormSchema>;

interface TaskFormProps {
  task?: TaskItem;
  onSubmit: (data: {
    name: string;
    content: string;
    channelId: string;
    scheduleType: ScheduleType;
    scheduleConfig: ScheduleConfig;
    timezone: string;
    enabled: boolean;
  }) => void;
  isLoading?: boolean;
}

const commonTimezones = [
  "Asia/Shanghai",
  "Asia/Tokyo",
  "Asia/Singapore",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Paris",
  "UTC",
];

export function TaskForm({ task, onSubmit, isLoading }: TaskFormProps) {
  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const [scheduleType, setScheduleType] = useState<ScheduleType>(
    task?.scheduleType || "daily"
  );
  const [scheduleConfig, setScheduleConfig] = useState<ScheduleConfig>(
    task?.scheduleConfig || { hour: 9, minute: 0 }
  );
  const [timezone, setTimezone] = useState(task?.timezone || "Asia/Shanghai");

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<TaskFormData>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: {
      name: task?.name || "",
      content: task?.content || "",
      channelId: task?.channelId || "",
      enabled: task?.enabled ?? true,
    },
  });

  const enabled = watch("enabled");

  useEffect(() => {
    api
      .get("/api/channels")
      .then((res) => setChannels(res.data.data || []))
      .catch(() => {});
  }, []);

  const handleFormSubmit = (data: TaskFormData) => {
    onSubmit({
      name: data.name,
      content: data.content,
      channelId: data.channelId,
      scheduleType,
      scheduleConfig,
      timezone,
      enabled: data.enabled,
    });
  };

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="name">任务名称</Label>
        <Input
          id="name"
          placeholder="例如：每日站会提醒"
          {...register("name")}
        />
        {errors.name && (
          <p className="text-sm text-destructive">{errors.name.message}</p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="content">通知内容</Label>
        <Textarea
          id="content"
          placeholder="输入通知消息内容..."
          rows={4}
          {...register("content")}
        />
        {errors.content && (
          <p className="text-sm text-destructive">{errors.content.message}</p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="channelId">通知渠道</Label>
        <Select
          value={watch("channelId")}
          onValueChange={(v) => setValue("channelId", v)}
        >
          <SelectTrigger>
            <SelectValue placeholder="选择通知渠道" />
          </SelectTrigger>
          <SelectContent>
            {channels.map((ch) => (
              <SelectItem key={ch.id} value={ch.id}>
                {ch.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {errors.channelId && (
          <p className="text-sm text-destructive">{errors.channelId.message}</p>
        )}
      </div>

      {/* Schedule configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">调度配置</CardTitle>
        </CardHeader>
        <CardContent>
          <ScheduleConfigForm
            value={scheduleConfig}
            scheduleType={scheduleType}
            onTypeChange={setScheduleType}
            onChange={setScheduleConfig}
          />
        </CardContent>
      </Card>

      {/* Timezone */}
      <div className="space-y-2">
        <Label>时区</Label>
        <Select value={timezone} onValueChange={setTimezone}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {commonTimezones.map((tz) => (
              <SelectItem key={tz} value={tz}>
                {tz}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Cron preview */}
      {task?.cronExpression && (
        <div className="rounded-lg bg-muted p-3">
          <p className="text-sm text-muted-foreground">
            Cron 表达式：<code className="font-mono">{task.cronExpression}</code>
          </p>
        </div>
      )}

      {/* Enabled toggle */}
      <div className="flex items-center justify-between">
        <Label htmlFor="enabled">启用任务</Label>
        <Switch
          checked={enabled}
          onCheckedChange={(checked) => setValue("enabled", checked)}
        />
      </div>

      <Button type="submit" className="w-full" disabled={isLoading}>
        {isLoading ? "保存中..." : task ? "更新任务" : "创建任务"}
      </Button>
    </form>
  );
}
