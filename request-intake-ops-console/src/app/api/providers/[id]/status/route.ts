import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/supabase/auth";
import {
  mapRpcErrorToResponse,
  supabaseNotConfiguredResponse,
} from "@/lib/errors";
import { providerStatusSchema, uuidSchema } from "@/lib/validation/schemas";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * ADMIN ONLY: Activate or deactivate a service provider (soft status change).
 * Never physically deletes providers so historical assignments stay intact.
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
        error: "Only administrators can change provider availability.",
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

  const parsed = providerStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid status payload.",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase.rpc("admin_set_provider_active", {
    p_provider_id: parsedId.data,
    p_is_active: parsed.data.isActive,
  });

  if (error) {
    return mapRpcErrorToResponse(error);
  }

  return NextResponse.json({ provider: data }, { status: 200 });
}
