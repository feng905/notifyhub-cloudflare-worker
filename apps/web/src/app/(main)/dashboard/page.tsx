"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuthStore } from "@/stores/auth-store";
import api from "@/lib/api";
import type { ChannelItem, TaskItem, TaskRunItem, PaginatedData } from "@/types";
import { formatRelativeTime } from "@/lib/utils";
import {
  Bell,
  Radio,
  Plus,
  ArrowRight,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
} from "lucide-react";

export default function DashboardPage() {
  const { user } = useAuthStore();
  const [taskCount, setTaskCount] = useState(0);
  const [activeTaskCount, setActiveTaskCount] = useState(0);
  const [channelCount, setChannelCount] = useState(0);
  const [recentRuns, setRecentRuns] = useState<TaskRunItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        const [tasksRes, channelsRes] = await Promise.all([
          api.get("/api/tasks", { params: { page: 1, pageSize: 1 } }),
          api.get("/api/channels"),
        ]);

        const taskData: PaginatedData<TaskItem> = tasksRes.data.data;
        const channels: ChannelItem[] = channelsRes.data.data;

        setTaskCount(taskData.total);
        setActiveTaskCount(
          (await api.get("/api/tasks", { params: { page: 1, pageSize: 1000 } }))
            .data.data.items.filter((t: TaskItem) => t.enabled).length
        );
        setChannelCount(channels.length);

        // Get recent runs from first few tasks
        const allTasks: TaskItem[] = (await api.get("/api/tasks", { params: { page: 1, pageSize: 5 } }))
          .data.data.items;
        const runsPromises = allTasks.slice(0, 3).map((t: TaskItem) =>
          api.get(`/api/tasks/${t.id}/runs`, { params: { page: 1, pageSize: 3 } }).catch(() => null)
        );
        const runsResults = await Promise.all(runsPromises);
        const allRuns: TaskRunItem[] = runsResults
          .filter(Boolean)
          .flatMap((r) => r?.data?.data?.items || []);
        setRecentRuns(allRuns.slice(0, 5));
      } catch {
        // Silently handle errors
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  const statusIcon = (status: string) => {
    switch (status) {
      case "success":
        return <CheckCircle2 className="h-4 w-4 text-green-500" />;
      case "failed":
        return <XCircle className="h-4 w-4 text-red-500" />;
      case "retrying":
        return <AlertCircle className="h-4 w-4 text-yellow-500" />;
      default:
        return <Clock className="h-4 w-4 text-gray-500" />;
    }
  };

  const statusLabel: Record<string, string> = {
    success: "成功",
    failed: "失败",
    retrying: "重试中",
    pending: "等待中",
  };

  const statusBadgeVariant: Record<string, "success" | "destructive" | "warning" | "secondary"> = {
    success: "success",
    failed: "destructive",
    retrying: "warning",
    pending: "secondary",
  };

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <div>
        <h1 className="text-2xl font-bold">
          欢迎回来，{user?.nickname || user?.email || "用户"} 👋
        </h1>
        <p className="text-muted-foreground">
          这是您的通知管理中心概览
        </p>
      </div>

      {/* Stats cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">任务总数</CardTitle>
            <Bell className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? "—" : taskCount}</div>
            <p className="text-xs text-muted-foreground">已创建的通知任务</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">启用任务</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? "—" : activeTaskCount}</div>
            <p className="text-xs text-muted-foreground">正在运行的任务</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">通知渠道</CardTitle>
            <Radio className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? "—" : channelCount}</div>
            <p className="text-xs text-muted-foreground">已配置的通知渠道</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">最近执行</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{recentRuns.length}</div>
            <p className="text-xs text-muted-foreground">最近的执行记录</p>
          </CardContent>
        </Card>
      </div>

      {/* Quick actions */}
      <div className="flex gap-4">
        <Button asChild>
          <Link href="/tasks/new">
            <Plus className="mr-2 h-4 w-4" />
            创建任务
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/channels/new">
            <Plus className="mr-2 h-4 w-4" />
            添加渠道
          </Link>
        </Button>
      </div>

      {/* Recent runs */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>最近执行</CardTitle>
            <CardDescription>最近 5 条执行记录</CardDescription>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/tasks">
              查看全部 <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {recentRuns.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-8">
              暂无执行记录
            </p>
          ) : (
            <div className="space-y-3">
              {recentRuns.map((run) => (
                <div
                  key={run.id}
                  className="flex items-center justify-between rounded-lg border p-3"
                >
                  <div className="flex items-center gap-3">
                    {statusIcon(run.status)}
                    <div>
                      <p className="text-sm font-medium">{run.content.substring(0, 50)}{run.content.length > 50 ? "..." : ""}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatRelativeTime(run.createdAt)}
                      </p>
                    </div>
                  </div>
                  <Badge variant={statusBadgeVariant[run.status] || "secondary"}>
                    {statusLabel[run.status] || run.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
