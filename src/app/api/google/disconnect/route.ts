import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { verifyCsrfProtectedRequest } from "@/lib/security/csrf";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (!userId) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  if (!(await verifyCsrfProtectedRequest(request))) {
    return NextResponse.json({ error: "invalid_csrf" }, { status: 403 });
  }

  const serviceRole = createServiceRoleClient();

  // Cascades to search_console_properties via its google_connection_id FK.
  const { error: deleteError } = await serviceRole
    .from("google_connections")
    .delete()
    .eq("user_id", userId);

  if (deleteError) {
    return NextResponse.json({ error: "disconnect_failed" }, { status: 500 });
  }

  const { error: profileError } = await serviceRole
    .from("profiles")
    .update({ onboarding_completed: false })
    .eq("id", userId);

  if (profileError) {
    return NextResponse.json({ error: "disconnect_failed" }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
