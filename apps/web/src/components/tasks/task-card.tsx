"use client";

import { Badge } from "@/components/ui/badge";
import type { TaskItem } from "@/types";
import { ScheduleTypeLabels, formatDate } from "@/lib/utils";

interface TaskCardProps {
  task: TaskItem;
  channelName?: string;
}

export function TaskCard({ task, channelName }: TaskCardProps) {
  return (
    <div className="rounded-lg border p-4 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-medium">{task.name}</h3>
        <Badge variant={task.enabled ? "success" : "destructive"}>
          {task.enabled ? "启用" : "禁用"}
        </Badge>
      </div>
      <div className="text-sm text-muted-foreground space-y-1">
        <p>渠道：{channelName || task.channelId}</p>
        <p>调度：{ScheduleTypeLabels[task.scheduleType] || task.scheduleType}</p>
        <p>下次执行：{formatDate(task.nextRunAt)}</p>
      </div>
    </div>
  );
}
