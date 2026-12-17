import { redirect } from "next/navigation";
import { sessionUser } from "@/lib/auth";
import AppShell from "@/components/app-shell";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await sessionUser();
  if (!user) redirect("/login");
  return <AppShell initialUser={{ id: user.id, username: user.username, name: user.name, role: user.role, can_upload: user.can_upload }} />;
}
