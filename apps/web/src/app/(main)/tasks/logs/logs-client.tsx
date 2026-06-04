"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";
import { RunStatusBadge } from "@/components/tasks/run-status-badge";
import { useToast } from "@/lib/hooks";
import api from "@/lib/api";
import type { TaskRunItem, PaginatedData } from "@/types";
import { formatDate, formatDuration } from "@/lib/utils";
import { Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function TaskLogsClient() {
  const searchParams = useSearchParams();
  const taskId = searchParams.get("id");
  const { toast } = useToast();
  const [runs, setRuns] = useState<TaskRunItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchRuns = async () => {
    if (!taskId) return;
    try {
      setLoading(true);
      const res = await api.get(`/api/tasks/${taskId}/runs`, {
        params: { page, pageSize },
      });
      const data: PaginatedData<TaskRunItem> = res.data.data;
      setRuns(data.items);
      setTotal(data.total);
    } catch {
      toast({ variant: "destructive", title: "加载执行日志失败" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!taskId) {
      toast({ variant: "destructive", title: "缺少任务 ID" });
      return;
    }
    fetchRuns();
  }, [page, taskId]);

  if (loading && runs.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">执行日志</h1>
        <p className="text-muted-foreground">查看任务执行记录</p>
      </div>

      {runs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border py-12">
          <p className="text-muted-foreground">暂无执行记录</p>
        </div>
      ) : (
        <>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>执行时间</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>重试次数</TableHead>
                  <TableHead>耗时</TableHead>
                  <TableHead className="text-right">详情</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((run) => (
                  <>
                    <TableRow key={run.id}>
                      <TableCell>{formatDate(run.startedAt || run.createdAt)}</TableCell>
                      <TableCell>
                        <RunStatusBadge status={run.status} />
                      </TableCell>
                      <TableCell>{run.retryCount}</TableCell>
                      <TableCell>
                        {formatDuration(run.startedAt, run.completedAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() =>
                            setExpandedId(expandedId === run.id ? null : run.id)
                          }
                        >
                          {expandedId === run.id ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </Button>
                      </TableCell>
                    </TableRow>
                    {expandedId === run.id && (
                      <TableRow key={`${run.id}-detail`}>
                        <TableCell colSpan={5} className="bg-muted/50">
                          <div className="space-y-2 p-2">
                            <div>
                              <span className="font-medium">通知内容：</span>
                              <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                                {run.content}
                              </p>
                            </div>
                            {run.response && (
                              <div>
                                <span className="font-medium">响应：</span>
                                <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                                  {run.response}
                                </p>
                              </div>
                            )}
                            {run.error && (
                              <div>
                                <span className="font-medium text-destructive">
                                  错误信息：
                                </span>
                                <p className="mt-1 whitespace-pre-wrap text-sm text-destructive">
                                  {run.error}
                                </p>
                              </div>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </>
                ))}
              </TableBody>
            </Table>
          </div>

          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
