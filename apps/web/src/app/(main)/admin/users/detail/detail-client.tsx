"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/lib/hooks";
import api from "@/lib/api";
import type { User } from "@/types";
import { formatDate } from "@/lib/utils";
import { ArrowLeft, Loader2 } from "lucide-react";

export default function AdminUserDetailClient() {
  const searchParams = useSearchParams();
  const userId = searchParams.get("id");
  const router = useRouter();
  const { toast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) {
      toast({ variant: "destructive", title: "缺少用户 ID" });
      router.push("/admin/users");
      return;
    }

    async function fetchData() {
      try {
        const res = await api.get("/api/admin/users", {
          params: { page: 1, pageSize: 1000 },
        });
        const found = res.data.data.items.find((u: User) => u.id === userId);
        if (!found) {
          toast({ variant: "destructive", title: "用户不存在" });
          router.push("/admin/users");
          return;
        }
        setUser(found);
      } catch {
        toast({ variant: "destructive", title: "加载用户信息失败" });
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [userId, router, toast]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.push("/admin/users")}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold">用户详情</h1>
          <p className="text-muted-foreground">{user.email}</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>基本信息</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-muted-foreground">昵称</span>
              <p className="font-medium">{user.nickname}</p>
            </div>
            <div>
              <span className="text-muted-foreground">邮箱</span>
              <p className="font-medium">{user.email}</p>
            </div>
            <div>
              <span className="text-muted-foreground">角色</span>
              <div>
                <Badge variant={user.role === "admin" ? "default" : "secondary"}>
                  {user.role === "admin" ? "管理员" : "普通用户"}
                </Badge>
              </div>
            </div>
            <div>
              <span className="text-muted-foreground">状态</span>
              <div>
                <Badge variant={user.status === "active" ? "success" : "destructive"}>
                  {user.status === "active" ? "正常" : "禁用"}
                </Badge>
              </div>
            </div>
            <div>
              <span className="text-muted-foreground">注册时间</span>
              <p className="font-medium">{formatDate(user.createdAt)}</p>
            </div>
            <div>
              <span className="text-muted-foreground">更新时间</span>
              <p className="font-medium">{formatDate(user.updatedAt)}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
