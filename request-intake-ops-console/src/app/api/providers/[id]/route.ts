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
  providerUpdateServerSchema,
  uuidSchema,
} from "@/lib/validation/schemas";
import { composeCityArea } from "@/lib/utils";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * PRIVATE STAFF & ADMIN: Retrieve a single provider.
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
      { error: "Invalid provider ID format.", code: "INVALID_ID" },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("providers")
    .select(
      "id, name, phone, service_type, city_area, language, is_active, created_at"
    )
    .eq("id", parsedId.data)
    .maybeSingle();

  if (error) {
    console.error("Failed to fetch provider:", error.message);
    return NextResponse.json(
      { error: "Unable to load provider.", code: "DATABASE_ERROR" },
      { status: 500 }
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: "Provider not found.", code: "PROVIDER_NOT_FOUND" },
      { status: 404 }
    );
  }

  return NextResponse.json({ provider: data }, { status: 200 });
}

/**
 * ADMIN ONLY: Update an existing provider's details via transactional RPC.
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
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
        error: "Only administrators can edit service providers.",
        code: "ADMIN_REQUIRED",
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Invalid provider ID format.", code: "INVALID_ID" },
      { status: 400 }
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

  const parsed = providerUpdateServerSchema.safeParse(body);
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

  const cityArea = composeCityArea(parsed.data.city, parsed.data.area);

  const { data, error } = await auth.supabase.rpc("admin_update_provider", {
    p_provider_id: parsedId.data,
    p_name: parsed.data.name,
    p_phone: parsed.data.phone,
    p_service_type: parsed.data.serviceType,
    p_city_area: cityArea,
    p_language: parsed.data.language,
  });

  if (error) {
    return mapRpcErrorToResponse(error);
  }

  return NextResponse.json({ provider: data }, { status: 200 });
}
