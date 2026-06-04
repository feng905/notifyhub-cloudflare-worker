"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ChannelItem } from "@/types";
import { ChannelTypeLabels } from "@/types";
import { formatDate } from "@/lib/utils";
import { MoreVertical, Pencil, Trash2, Send } from "lucide-react";
import Link from "next/link";

interface ChannelCardProps {
  channel: ChannelItem;
  onEdit: (channel: ChannelItem) => void;
  onDelete: (channel: ChannelItem) => void;
  onTest: (channel: ChannelItem) => void;
}

const channelTypeBadgeVariant: Record<string, "success" | "info" | "default" | "warning"> = {
  wecom: "success",
  dingtalk: "info",
  feishu: "default",
  ntfy: "warning",
};

export function ChannelCard({ channel, onEdit, onDelete, onTest }: ChannelCardProps) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between space-y-0">
        <div className="space-y-1">
          <CardTitle className="text-base">{channel.name}</CardTitle>
          <Badge variant={channelTypeBadgeVariant[channel.type] || "default"}>
            {ChannelTypeLabels[channel.type] || channel.type}
          </Badge>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onEdit(channel)}>
              <Pencil className="mr-2 h-4 w-4" />
              编辑
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onTest(channel)}>
              <Send className="mr-2 h-4 w-4" />
              测试发送
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => onDelete(channel)}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="mr-2 h-4 w-4" />
              删除
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardHeader>
      <CardContent>
        <div className="space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">状态</span>
            <Badge variant={channel.enabled ? "success" : "destructive"}>
              {channel.enabled ? "启用" : "禁用"}
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">上次测试</span>
            <span>{formatDate(channel.lastTestAt)}</span>
          </div>
          {channel.lastTestResult && (
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">测试结果</span>
              <span className="max-w-[200px] truncate text-xs">{channel.lastTestResult}</span>
            </div>
          )}
        </div>
      </CardContent>
      <CardFooter className="gap-2">
        <Button variant="outline" size="sm" className="flex-1" onClick={() => onTest(channel)}>
          <Send className="mr-1 h-3 w-3" />
          测试
        </Button>
        <Button variant="outline" size="sm" className="flex-1" asChild>
          <Link href={`/channels/edit?id=${channel.id}`}>
            <Pencil className="mr-1 h-3 w-3" />
            编辑
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
