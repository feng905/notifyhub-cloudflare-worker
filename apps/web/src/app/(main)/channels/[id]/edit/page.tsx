export function generateStaticParams() {
  return [{ id: "placeholder" }];
}

import EditChannelClient from "./edit-client";

export default function EditChannelPage() {
  return <EditChannelClient />;
}
