import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedStaff } from "@/lib/supabase/auth";
import { supabaseNotConfiguredResponse } from "@/lib/errors";

/**
 * PRIVATE STAFF: List service providers for assignment controls.
 */
export async function GET(request: NextRequest) {
  const auth = await getAuthenticatedStaff();
  if (auth.status === "unconfigured") return supabaseNotConfiguredResponse();
  if (auth.status === "unauthenticated") {
    return NextResponse.json(
      { error: "Authentication required.", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }
  if (auth.status === "forbidden") {
    return NextResponse.json(
      { error: "Staff access required.", code: "FORBIDDEN" },
      { status: 403 }
    );
  }

  const activeOnly = request.nextUrl.searchParams.get("activeOnly") === "true";

  let query = auth.supabase
    .from("providers")
    .select("id, name, phone, service_type, city_area, language, is_active, created_at")
    .order("is_active", { ascending: false })
    .order("name", { ascending: true });

  if (activeOnly) {
    query = query.eq("is_active", true);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Failed to fetch providers:", error.message);
    return NextResponse.json(
      { error: "Unable to load providers.", code: "DATABASE_ERROR" },
      { status: 500 }
    );
  }

  return NextResponse.json({ providers: data ?? [] }, { status: 200 });
}
