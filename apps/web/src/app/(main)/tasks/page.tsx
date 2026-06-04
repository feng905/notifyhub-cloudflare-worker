"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";
import { useToast } from "@/lib/hooks";
import api from "@/lib/api";
import type { TaskItem, ChannelItem, PaginatedData } from "@/types";
import { ScheduleTypeLabels, formatDate } from "@/lib/utils";
import {
  Plus,
  Pencil,
  Trash2,
  Loader2,
  FileText,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function TasksPage() {
  const { toast } = useToast();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [deleteTask, setDeleteTask] = useState<TaskItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchTasks = async () => {
    try {
      setLoading(true);
      const res = await api.get("/api/tasks", { params: { page, pageSize } });
      const data: PaginatedData<TaskItem> = res.data.data;
      setTasks(data.items);
      setTotal(data.total);
    } catch {
      toast({ variant: "destructive", title: "加载任务列表失败" });
    } finally {
      setLoading(false);
    }
  };

  const fetchChannels = async () => {
    try {
      const res = await api.get("/api/channels");
      setChannels(res.data.data || []);
    } catch {
      // Silently handle
    }
  };

  useEffect(() => {
    fetchTasks();
  }, [page, pageSize]);

  useEffect(() => {
    fetchChannels();
  }, []);

  const getChannelName = (channelId: string) => {
    const ch = channels.find((c) => c.id === channelId);
    return ch?.name || channelId;
  };

  const handleToggleEnabled = async (task: TaskItem) => {
    try {
      if (task.enabled) {
        await api.post(`/api/tasks/${task.id}/disable`);
      } else {
        await api.post(`/api/tasks/${task.id}/enable`);
      }
      toast({
        title: task.enabled ? "已禁用" : "已启用",
        description: `任务 ${task.name} 已${task.enabled ? "禁用" : "启用"}`,
      });
      fetchTasks();
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast({
        variant: "destructive",
        title: "操作失败",
        description: error.response?.data?.message || "请稍后重试",
      });
    }
  };

  const handleDelete = async () => {
    if (!deleteTask) return;
    setDeleting(true);
    try {
      await api.delete(`/api/tasks/${deleteTask.id}`);
      toast({ title: "删除成功", description: `任务 ${deleteTask.name} 已删除` });
      setDeleteTask(null);
      fetchTasks();
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast({
        variant: "destructive",
        title: "删除失败",
        description: error.response?.data?.message || "请稍后重试",
      });
    } finally {
      setDeleting(false);
    }
  };

  if (loading && tasks.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">通知任务</h1>
          <p className="text-muted-foreground">管理您的定时通知任务</p>
        </div>
        <Button asChild>
          <Link href="/tasks/new">
            <Plus className="mr-2 h-4 w-4" />
            创建任务
          </Link>
        </Button>
      </div>

      {tasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border py-12">
          <p className="mb-4 text-muted-foreground">还没有创建任何通知任务</p>
          <Button asChild>
            <Link href="/tasks/new">
              <Plus className="mr-2 h-4 w-4" />
              创建第一个任务
            </Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>任务名称</TableHead>
                  <TableHead>渠道</TableHead>
                  <TableHead>调度规则</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>下次执行</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tasks.map((task) => (
                  <TableRow key={task.id}>
                    <TableCell className="font-medium">{task.name}</TableCell>
                    <TableCell>{getChannelName(task.channelId)}</TableCell>
                    <TableCell>
                      {ScheduleTypeLabels[task.scheduleType] || task.scheduleType}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={task.enabled}
                          onCheckedChange={() => handleToggleEnabled(task)}
                        />
                        <Badge variant={task.enabled ? "success" : "destructive"}>
                          {task.enabled ? "启用" : "禁用"}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell>{formatDate(task.nextRunAt)}</TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                          <Link href={`/tasks/logs?id=${task.id}`} title="执行日志">
                            <FileText className="h-4 w-4" />
                          </Link>
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                          <Link href={`/tasks/edit?id=${task.id}`} title="编辑">
                            <Pencil className="h-4 w-4" />
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive"
                          onClick={() => setDeleteTask(task)}
                          title="删除"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </>
      )}

      {/* Delete Dialog */}
      <Dialog open={!!deleteTask} onOpenChange={(open) => !open && setDeleteTask(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>确认删除</DialogTitle>
            <DialogDescription>
              确定要删除任务 &ldquo;{deleteTask?.name}&rdquo; 吗？此操作不可撤销。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTask(null)}>
              取消
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? "删除中..." : "确认删除"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
