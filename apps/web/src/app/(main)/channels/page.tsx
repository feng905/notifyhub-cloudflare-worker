"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/lib/hooks";
import api from "@/lib/api";
import type { ChannelItem } from "@/types";
import { ChannelCard } from "@/components/channels/channel-card";
import { TestSendDialog } from "@/components/channels/test-send-dialog";
import { Plus, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function ChannelsPage() {
  const { toast } = useToast();
  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [testChannel, setTestChannel] = useState<ChannelItem | null>(null);
  const [deleteChannel, setDeleteChannel] = useState<ChannelItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchChannels = async () => {
    try {
      setLoading(true);
      const res = await api.get("/api/channels");
      setChannels(res.data.data || []);
    } catch {
      toast({ variant: "destructive", title: "加载渠道列表失败" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchChannels();
  }, []);

  const handleDelete = async () => {
    if (!deleteChannel) return;
    setDeleting(true);
    try {
      await api.delete(`/api/channels/${deleteChannel.id}`);
      toast({ title: "删除成功", description: `渠道 ${deleteChannel.name} 已删除` });
      setDeleteChannel(null);
      fetchChannels();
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

  if (loading) {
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
          <h1 className="text-2xl font-bold">渠道管理</h1>
          <p className="text-muted-foreground">管理您的通知渠道</p>
        </div>
        <Button asChild>
          <Link href="/channels/new">
            <Plus className="mr-2 h-4 w-4" />
            添加渠道
          </Link>
        </Button>
      </div>

      {channels.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <p className="mb-4 text-muted-foreground">还没有添加任何通知渠道</p>
            <Button asChild>
              <Link href="/channels/new">
                <Plus className="mr-2 h-4 w-4" />
                添加第一个渠道
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {channels.map((channel) => (
            <ChannelCard
              key={channel.id}
              channel={channel}
              onEdit={(ch) => {
                window.location.href = `/channels/edit?id=${ch.id}`;
              }}
              onDelete={setDeleteChannel}
              onTest={setTestChannel}
            />
          ))}
        </div>
      )}

      {/* Test Send Dialog */}
      <TestSendDialog
        channel={testChannel}
        open={!!testChannel}
        onOpenChange={(open) => !open && setTestChannel(null)}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteChannel} onOpenChange={(open) => !open && setDeleteChannel(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>确认删除</DialogTitle>
            <DialogDescription>
              确定要删除渠道 &ldquo;{deleteChannel?.name}&rdquo; 吗？此操作不可撤销。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteChannel(null)}>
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
