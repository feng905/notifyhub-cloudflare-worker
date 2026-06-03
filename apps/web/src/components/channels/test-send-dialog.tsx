"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/lib/hooks";
import api from "@/lib/api";
import type { ChannelItem } from "@/types";
import { ChannelTypeLabels } from "@/types";
import { Send, Loader2 } from "lucide-react";

interface TestSendDialogProps {
  channel: ChannelItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TestSendDialog({ channel, open, onOpenChange }: TestSendDialogProps) {
  const { toast } = useToast();
  const [message, setMessage] = useState("这是一条来自 NotifyHub 的测试消息");
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const handleSend = async () => {
    if (!channel) return;
    setIsLoading(true);
    setResult(null);
    try {
      const res = await api.post(`/api/channels/${channel.id}/test`, { message });
      setResult(res.data.message || "发送成功");
      toast({ title: "测试发送成功", description: `已通过 ${channel.name} 发送测试消息` });
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      const errMsg = error.response?.data?.message || "发送失败";
      setResult(errMsg);
      toast({ variant: "destructive", title: "测试发送失败", description: errMsg });
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      setResult(null);
      setMessage("这是一条来自 NotifyHub 的测试消息");
    }
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>测试发送</DialogTitle>
          <DialogDescription>
            通过 {channel?.name}（{channel ? ChannelTypeLabels[channel.type] : ""}）发送测试消息
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="testMessage">测试消息</Label>
            <Textarea
              id="testMessage"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="输入测试消息内容"
              rows={3}
            />
          </div>
          {result && (
            <div className="rounded-md bg-muted p-3">
              <p className="text-sm">{result}</p>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            关闭
          </Button>
          <Button onClick={handleSend} disabled={isLoading}>
            {isLoading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-2 h-4 w-4" />
            )}
            发送测试
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
