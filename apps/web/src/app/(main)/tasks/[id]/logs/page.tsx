export function generateStaticParams() {
  return [{ id: "placeholder" }];
}

import TaskLogsClient from "./logs-client";

export default function TaskLogsPage() {
  return <TaskLogsClient />;
}
