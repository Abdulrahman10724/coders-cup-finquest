import { AdminShell } from "@/features/admin/admin-shell";
import "@/styles/admin.css";
import "@/styles/admin-stabilization.css";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
