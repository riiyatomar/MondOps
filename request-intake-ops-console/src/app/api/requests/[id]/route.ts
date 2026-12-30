import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedStaff } from "@/lib/supabase/auth";
import { fetchRequestDetail } from "@/lib/supabase/data";
import { uuidSchema } from "@/lib/validation/schemas";
import { supabaseNotConfiguredResponse } from "@/lib/errors";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * PRIVATE STAFF: Fetch complete request details, assignment history,
 * status timeline, and providers list.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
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

  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Invalid request ID format.", code: "INVALID_ID" },
      { status: 400 }
    );
  }

  try {
    const detail = await fetchRequestDetail(auth.supabase, parsedId.data);
    if (!detail) {
      return NextResponse.json(
        { error: "Service request not found.", code: "REQUEST_NOT_FOUND" },
        { status: 404 }
      );
    }
    return NextResponse.json(detail, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch request detail:", error);
    return NextResponse.json(
      { error: "Unable to load request details.", code: "DATABASE_ERROR" },
      { status: 500 }
    );
  }
}
