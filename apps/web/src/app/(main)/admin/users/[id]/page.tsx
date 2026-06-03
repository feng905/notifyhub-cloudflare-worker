export function generateStaticParams() {
  return [{ id: "placeholder" }];
}

import AdminUserDetailClient from "./detail-client";

export default function AdminUserDetailPage() {
  return <AdminUserDetailClient />;
}
