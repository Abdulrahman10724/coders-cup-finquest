import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Skip the Supabase session refresh for the FastAPI backend (/api/*, bearer-token auth),
  // the static Python runtime (/pyodide) and static assets.
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|pyodide/|.*\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
