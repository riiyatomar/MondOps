import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedStaff } from "@/lib/supabase/auth";
import { fetchPaginatedRequests } from "@/lib/supabase/data";
import {
  createRequestServerSchema,
  listRequestsQuerySchema,
} from "@/lib/validation/schemas";
import {
  mapRpcErrorToResponse,
  supabaseNotConfiguredResponse,
} from "@/lib/errors";

/**
 * PUBLIC: Create a new customer service request.
 * Revalidates strictly with Zod, strips/rejects untrusted fields, and inserts
 * via the transactional `create_service_request` RPC which forces status='new'.
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body.", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const parsed = createRequestServerSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return NextResponse.json(
      {
        error: "Please correct the highlighted fields and try again.",
        code: "VALIDATION_ERROR",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return supabaseNotConfiguredResponse();
  }

  const { name, phone, serviceType, cityArea, preferredDate, language, notes } =
    parsed.data;

  const { data, error } = await supabase.rpc("create_service_request", {
    p_name: name,
    p_phone: phone,
    p_service_type: serviceType,
    p_city_area: cityArea,
    p_preferred_date: preferredDate,
    p_language: language,
    p_notes: notes && notes.length > 0 ? notes : null,
  });

  if (error) {
    return mapRpcErrorToResponse(error);
  }

  const created = Array.isArray(data) ? data[0] : data;
  if (!created || !created.request_number) {
    return NextResponse.json(
      {
        error: "Request could not be confirmed. Please try again.",
        code: "INSERT_FAILED",
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      id: created.id,
      requestNumber: created.request_number,
      status: created.status,
      createdAt: created.created_at,
    },
    { status: 201 }
  );
}

/**
 * PRIVATE STAFF: Retrieve paginated, filtered, searchable service requests.
 */
export async function GET(request: NextRequest) {
  const auth = await getAuthenticatedStaff();
  if (auth.status === "unconfigured") {
    return supabaseNotConfiguredResponse();
  }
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

  const { searchParams } = request.nextUrl;
  const parsedQuery = listRequestsQuerySchema.safeParse({
    search: searchParams.get("search") ?? undefined,
    status: searchParams.get("status") ?? undefined,
    serviceType: searchParams.get("serviceType") ?? undefined,
    cityArea: searchParams.get("cityArea") ?? undefined,
    page: searchParams.get("page") ?? undefined,
    pageSize: searchParams.get("pageSize") ?? undefined,
  });

  if (!parsedQuery.success) {
    return NextResponse.json(
      {
        error: "Invalid query parameters.",
        code: "INVALID_QUERY",
      },
      { status: 400 }
    );
  }

  try {
    const result = await fetchPaginatedRequests(auth.supabase, parsedQuery.data);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Failed to list requests:", error);
    return NextResponse.json(
      { error: "Unable to load service requests.", code: "DATABASE_ERROR" },
      { status: 500 }
    );
  }
}
