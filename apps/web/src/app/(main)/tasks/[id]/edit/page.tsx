export function generateStaticParams() {
  return [{ id: "placeholder" }];
}

import EditTaskClient from "./edit-client";

export default function EditTaskPage() {
  return <EditTaskClient />;
}
