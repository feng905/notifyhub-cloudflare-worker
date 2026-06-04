"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/lib/hooks";
import { useAuthStore } from "@/stores/auth-store";
import { register as registerUser, sendCode } from "@/lib/auth";
import api from "@/lib/api";
import { Bell } from "lucide-react";

const registerSchema = z
  .object({
    email: z.string().email("请输入有效的邮箱地址"),
    code: z.string().min(1, "请输入验证码"),
    password: z.string().min(8, "密码至少8个字符"),
    confirmPassword: z.string().min(8, "请确认密码"),
    nickname: z.string().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "两次输入的密码不一致",
    path: ["confirmPassword"],
  });

type RegisterForm = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { setUser } = useAuthStore();
  const [isLoading, setIsLoading] = useState(false);
  const [codeCooldown, setCodeCooldown] = useState(0);

  // 检查是否允许注册，不允许则跳转登录页
  useEffect(() => {
    api.get("/api/settings/public")
      .then((res) => {
        const settings = res.data.data || {};
        if (settings.allow_registration === "false") {
          toast({ variant: "destructive", title: "注册功能已关闭" });
          router.replace("/login");
        }
      })
      .catch(() => {
        // 获取失败时允许继续
      });
  }, [router, toast]);

  useEffect(() => {
    if (codeCooldown <= 0) return;
    const timer = setTimeout(() => setCodeCooldown(codeCooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [codeCooldown]);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  });

  const email = watch("email");

  const handleSendCode = async () => {
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast({ variant: "destructive", title: "请先输入有效的邮箱地址" });
      return;
    }
    try {
      await sendCode(email, "register");
      setCodeCooldown(60);
      toast({ title: "验证码已发送", description: "请检查您的邮箱" });
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast({
        variant: "destructive",
        title: "发送失败",
        description: error.response?.data?.message || "请稍后重试",
      });
    }
  };

  const onSubmit = async (data: RegisterForm) => {
    setIsLoading(true);
    try {
      const user = await registerUser(data.email, data.password, data.code, data.nickname);
      setUser(user);
      toast({ title: "注册成功", description: "欢迎加入 NotifyHub！" });
      router.push("/dashboard");
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast({
        variant: "destructive",
        title: "注册失败",
        description: error.response?.data?.message || "请稍后重试",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="shadow-lg">
      <CardHeader className="text-center">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary">
          <Bell className="h-6 w-6 text-primary-foreground" />
        </div>
        <CardTitle className="text-2xl">注册 NotifyHub</CardTitle>
        <CardDescription>创建您的账号以开始使用</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">邮箱</Label>
            <div className="flex gap-2">
              <Input
                id="email"
                type="email"
                placeholder="your@email.com"
                {...register("email")}
              />
              <Button
                type="button"
                variant="outline"
                onClick={handleSendCode}
                disabled={codeCooldown > 0}
                className="shrink-0"
              >
                {codeCooldown > 0 ? `${codeCooldown}s` : "发送验证码"}
              </Button>
            </div>
            {errors.email && (
              <p className="text-sm text-destructive">{errors.email.message}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="code">验证码</Label>
            <Input id="code" type="text" placeholder="输入验证码" {...register("code")} />
            {errors.code && (
              <p className="text-sm text-destructive">{errors.code.message}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">密码</Label>
            <Input
              id="password"
              type="password"
              placeholder="至少8个字符"
              {...register("password")}
            />
            {errors.password && (
              <p className="text-sm text-destructive">{errors.password.message}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmPassword">确认密码</Label>
            <Input
              id="confirmPassword"
              type="password"
              placeholder="再次输入密码"
              {...register("confirmPassword")}
            />
            {errors.confirmPassword && (
              <p className="text-sm text-destructive">{errors.confirmPassword.message}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="nickname">昵称（可选）</Label>
            <Input id="nickname" type="text" placeholder="您的昵称" {...register("nickname")} />
          </div>
          <Button type="submit" className="w-full" disabled={isLoading}>
            {isLoading ? "注册中..." : "注册"}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="justify-center">
        <p className="text-sm text-muted-foreground">
          已有账号？{" "}
          <Link href="/login" className="text-primary hover:underline">
            登录
          </Link>
        </p>
      </CardFooter>
    </Card>
  );
}
