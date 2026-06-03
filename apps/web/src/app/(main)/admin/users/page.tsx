"use client";

import { UserTable } from "@/components/admin/user-table";

export default function AdminUsersPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">用户管理</h1>
        <p className="text-muted-foreground">管理系统用户和权限</p>
      </div>
      <UserTable />
    </div>
  );
}
