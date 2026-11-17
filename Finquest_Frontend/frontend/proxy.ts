import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Static Python runtime (/pyodide) and images skip the Supabase session refresh.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|pyodide/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
