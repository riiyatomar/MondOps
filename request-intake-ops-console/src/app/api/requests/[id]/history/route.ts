import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedStaff } from "@/lib/supabase/auth";
import { uuidSchema } from "@/lib/validation/schemas";
import { supabaseNotConfiguredResponse } from "@/lib/errors";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * PRIVATE STAFF: Fetch assignment history and status audit events for a request.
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

  const [assignmentsResult, eventsResult] = await Promise.all([
    auth.supabase
      .from("assignments")
      .select(
        `
        id,
        request_id,
        provider_id,
        assigned_by,
        assigned_at,
        provider:providers!assignments_provider_id_fkey (
          id, name, phone, service_type, city_area, is_active
        ),
        staff:staff_members!assignments_assigned_by_fkey (
          id, full_name, email
        )
      `
      )
      .eq("request_id", parsedId.data)
      .order("assigned_at", { ascending: false }),
    auth.supabase
      .from("status_events")
      .select(
        `
        id,
        request_id,
        event_type,
        old_status,
        new_status,
        provider_id,
        actor_id,
        created_at,
        metadata,
        provider:providers!status_events_provider_id_fkey (id, name),
        actor:staff_members!status_events_actor_id_fkey (id, full_name, email)
      `
      )
      .eq("request_id", parsedId.data)
      .order("created_at", { ascending: true }),
  ]);

  if (assignmentsResult.error || eventsResult.error) {
    console.error("Failed to fetch request history:", {
      assignments: assignmentsResult.error?.message,
      events: eventsResult.error?.message,
    });
    return NextResponse.json(
      { error: "Unable to load request history.", code: "DATABASE_ERROR" },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      assignments: assignmentsResult.data ?? [],
      events: eventsResult.data ?? [],
    },
    { status: 200 }
  );
}
