import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedStaff } from "@/lib/supabase/auth";
import { assignProviderSchema, uuidSchema } from "@/lib/validation/schemas";
import {
  mapRpcErrorToResponse,
  supabaseNotConfiguredResponse,
} from "@/lib/errors";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * PRIVATE STAFF: Assign an active provider to an open request atomically,
 * preserving full assignment history and creating an audit event.
 */
export async function POST(request: NextRequest, context: RouteContext) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body.", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const parsedBody = assignProviderSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      {
        error: parsedBody.error.issues[0]?.message ?? "Invalid provider payload.",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase.rpc("assign_provider_to_request", {
    p_request_id: parsedId.data,
    p_provider_id: parsedBody.data.providerId,
  });

  if (error) {
    return mapRpcErrorToResponse(error);
  }

  return NextResponse.json({ assignment: data }, { status: 200 });
}
