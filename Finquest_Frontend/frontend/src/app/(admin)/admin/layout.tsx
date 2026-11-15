import { redirect } from "next/navigation";
import { AdminShell } from "@/features/admin/admin-shell";
import { resolveServerAuthority } from "@/lib/auth/server-authority";
import "@/styles/admin.css";
import "@/styles/admin-stabilization.css";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const authority = await resolveServerAuthority();
  if (authority.account_type === "unauthenticated") redirect("/login?next=/admin");
  if (authority.account_type === "unassigned") redirect("/login?error=unassigned");
  if (authority.account_type === "participant") redirect("/dashboard");
  return <AdminShell>{children}</AdminShell>;
}
