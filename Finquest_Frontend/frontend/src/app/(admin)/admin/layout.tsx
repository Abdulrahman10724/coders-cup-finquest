import { redirect } from "next/navigation";
import { AdminShell } from "@/features/admin/admin-shell";
import { createClient } from "@/lib/supabase/server";
import "@/styles/admin.css";
import "@/styles/admin-stabilization.css";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) redirect("/login?next=/admin");
  return <AdminShell>{children}</AdminShell>;
}
