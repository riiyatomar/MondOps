import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthenticatedAdmin,
  getAuthenticatedStaff,
} from "@/lib/supabase/auth";
import {
  mapRpcErrorToResponse,
  supabaseNotConfiguredResponse,
} from "@/lib/errors";
import {
  listProvidersQuerySchema,
  providerServerSchema,
} from "@/lib/validation/schemas";
import {
  composeCityArea,
  sanitizePostgrestFilterTerm,
} from "@/lib/utils";
import type { ProviderRow } from "@/types/database";

function extractFieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

/**
 * PRIVATE STAFF & ADMIN: List service providers.
 * Preserves existing `{ providers }` response while also exposing `counts`
 * and authenticated `role` for the Provider Management UI.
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

  const sp = request.nextUrl.searchParams;
  const parsed = listProvidersQuerySchema.safeParse({
    search: sp.get("search") ?? undefined,
    serviceType: sp.get("serviceType") ?? undefined,
    status: sp.get("status") ?? undefined,
    activeOnly: sp.get("activeOnly") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid provider filter parameters.", code: "INVALID_QUERY" },
      { status: 400 }
    );
  }

  const { search, serviceType, status, activeOnly } = parsed.data;

  let query = auth.supabase
    .from("providers")
    .select(
      "id, name, phone, service_type, city_area, language, is_active, created_at"
    )
    .order("is_active", { ascending: false })
    .order("name", { ascending: true });

  if (activeOnly === "true" || status === "active") {
    query = query.eq("is_active", true);
  } else if (status === "inactive") {
    query = query.eq("is_active", false);
  }

  if (serviceType && serviceType !== "all") {
    query = query.eq("service_type", serviceType);
  }

  if (search) {
    const clean = sanitizePostgrestFilterTerm(search);
    if (clean) {
      query = query.or(
        `name.ilike.%${clean}%,phone.ilike.%${clean}%,city_area.ilike.%${clean}%`
      );
    }
  }

  const [listResult, allStatusesResult] = await Promise.all([
    query,
    auth.supabase.from("providers").select("is_active"),
  ]);

  if (listResult.error || allStatusesResult.error) {
    console.error("Failed to fetch providers:", {
      list: listResult.error?.message,
      counts: allStatusesResult.error?.message,
    });
    return NextResponse.json(
      { error: "Unable to load providers.", code: "DATABASE_ERROR" },
      { status: 500 }
    );
  }

  const statusRows = allStatusesResult.data ?? [];
  const active = statusRows.filter((row) => row.is_active).length;
  const total = statusRows.length;

  return NextResponse.json(
    {
      providers: (listResult.data ?? []) as ProviderRow[],
      counts: {
        total,
        active,
        inactive: total - active,
      },
      role: auth.staff.role,
    },
    { status: 200 }
  );
}

/**
 * ADMIN ONLY: Create a new service provider via transactional RPC.
 * Regular staff receive HTTP 403 Forbidden.
 */
export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedAdmin();
  if (auth.status === "unconfigured") return supabaseNotConfiguredResponse();
  if (auth.status === "unauthenticated") {
    return NextResponse.json(
      { error: "Authentication required.", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }
  if (auth.status === "forbidden") {
    return NextResponse.json(
      {
        error: "Only administrators can add service providers.",
        code: "ADMIN_REQUIRED",
      },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body.", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const parsed = providerServerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Please correct the highlighted fields and try again.",
        code: "VALIDATION_ERROR",
        fieldErrors: extractFieldErrors(parsed.error.issues),
      },
      { status: 400 }
    );
  }

  const cityArea = composeCityArea(parsed.data.city, parsed.data.area);

  const { data, error } = await auth.supabase.rpc("admin_create_provider", {
    p_name: parsed.data.name,
    p_phone: parsed.data.phone,
    p_service_type: parsed.data.serviceType,
    p_city_area: cityArea,
    p_language: parsed.data.language,
    p_is_active: parsed.data.isActive ?? true,
  });

  if (error) {
    return mapRpcErrorToResponse(error);
  }

  return NextResponse.json({ provider: data }, { status: 201 });
}
