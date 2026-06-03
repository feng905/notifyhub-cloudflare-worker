"use client";

import { Badge } from "@/components/ui/badge";

interface RunStatusBadgeProps {
  status: "pending" | "success" | "failed" | "retrying";
}

const statusConfig: Record<string, { label: string; variant: "success" | "destructive" | "warning" | "secondary" }> = {
  success: { label: "成功", variant: "success" },
  failed: { label: "失败", variant: "destructive" },
  retrying: { label: "重试中", variant: "warning" },
  pending: { label: "等待中", variant: "secondary" },
};

export function RunStatusBadge({ status }: RunStatusBadgeProps) {
  const config = statusConfig[status] || { label: status, variant: "secondary" as const };
  return <Badge variant={config.variant}>{config.label}</Badge>;
}
