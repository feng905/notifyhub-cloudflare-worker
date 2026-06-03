"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/lib/hooks";
import api from "@/lib/api";
import { Loader2 } from "lucide-react";

interface SettingsGroup {
  key: string;
  label: string;
  description?: string;
  items: SettingsItem[];
}

interface SettingsItem {
  key: string;
  label: string;
  description?: string;
  type: "text" | "number" | "boolean";
  value: string | number | boolean;
}

export function SettingsForm() {
  const { toast } = useToast();
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const res = await api.get("/api/admin/settings");
      setSettings(res.data.data || {});
    } catch {
      toast({ variant: "destructive", title: "加载设置失败" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.put("/api/admin/settings", settings);
      toast({ title: "保存成功", description: "系统设置已更新" });
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast({
        variant: "destructive",
        title: "保存失败",
        description: error.response?.data?.message || "请稍后重试",
      });
    } finally {
      setSaving(false);
    }
  };

  const updateSetting = (key: string, value: string | boolean | number) => {
    setSettings((prev) => ({ ...prev, [key]: String(value) }));
  };

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const groups: SettingsGroup[] = [
    {
      key: "registration",
      label: "注册设置",
      description: "控制用户注册行为",
      items: [
        {
          key: "allow_registration",
          label: "允许注册",
          description: "开启后新用户可以自行注册",
          type: "boolean",
          value: settings.allow_registration !== "false",
        },
      ],
    },
    {
      key: "email",
      label: "邮件配置",
      description: "配置邮件发送服务（Resend）",
      items: [
        {
          key: "resend_api_key",
          label: "Resend API Key",
          description: "从 resend.com 获取的 API 密钥",
          type: "text",
          value: settings.resend_api_key || "",
        },
        {
          key: "resend_from_email",
          label: "发件人邮箱",
          description: "已在 Resend 验证的发件人地址",
          type: "text",
          value: settings.resend_from_email || "notify@notifyhub.dev",
        },
        {
          key: "resend_from_name",
          label: "发件人名称",
          description: "收件人看到的发件人名称",
          type: "text",
          value: settings.resend_from_name || "NotifyHub",
        },
      ],
    },
    {
      key: "notification",
      label: "通知参数",
      description: "通知重试与超时设置",
      items: [
        {
          key: "notification_retry_max",
          label: "最大重试次数",
          type: "number",
          value: settings.notification_retry_max || "3",
        },
        {
          key: "notification_retry_delay_ms",
          label: "重试间隔（毫秒）",
          description: "默认 300000（5分钟）",
          type: "number",
          value: settings.notification_retry_delay_ms || "300000",
        },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <Card key={group.key}>
          <CardHeader>
            <CardTitle>{group.label}</CardTitle>
            {group.description && (
              <CardDescription>{group.description}</CardDescription>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {group.items.map((item, idx) => (
              <div key={item.key}>
                {idx > 0 && <Separator className="my-4" />}
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>{item.label}</Label>
                    {item.description && (
                      <p className="text-sm text-muted-foreground">{item.description}</p>
                    )}
                  </div>
                  {item.type === "boolean" ? (
                    <Switch
                      checked={settings[item.key] !== "false"}
                      onCheckedChange={(checked) => updateSetting(item.key, checked)}
                    />
                  ) : item.type === "number" ? (
                    <Input
                      type="number"
                      value={settings[item.key] || ""}
                      onChange={(e) => updateSetting(item.key, e.target.value)}
                      className="w-32"
                    />
                  ) : (
                    <Input
                      type={item.key.includes("pass") ? "password" : "text"}
                      value={settings[item.key] || ""}
                      onChange={(e) => updateSetting(item.key, e.target.value)}
                      className="max-w-xs"
                    />
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ))}

      <Button onClick={handleSave} disabled={saving} className="min-w-[120px]">
        {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        {saving ? "保存中..." : "保存设置"}
      </Button>
    </div>
  );
}
