import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { verifyCsrfProtectedRequest } from "@/lib/security/csrf";
import { selectPropertySchema } from "@/lib/validation/google";
import { listUserProperties } from "@/lib/google/properties-repo";

export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (!userId) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  try {
    const properties = await listUserProperties(supabase, userId);
    return NextResponse.json({ properties });
  } catch {
    return NextResponse.json({ error: "failed_to_load_properties" }, { status: 500 });
  }
}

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

  const body = await request.json().catch(() => null);
  const validated = selectPropertySchema.safeParse(body);
  if (!validated.success) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const serviceRole = createServiceRoleClient();

  const { error: rpcError } = await serviceRole.rpc("select_search_console_property", {
    p_user_id: userId,
    p_property_id: validated.data.propertyId,
  });

  if (rpcError) {
    // Raised when the property isn't found or isn't owned by this user.
    return NextResponse.json({ error: "property_not_found" }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
