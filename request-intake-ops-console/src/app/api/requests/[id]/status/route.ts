import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedStaff } from "@/lib/supabase/auth";
import { updateStatusSchema, uuidSchema } from "@/lib/validation/schemas";
import {
  mapRpcErrorToResponse,
  supabaseNotConfiguredResponse,
} from "@/lib/errors";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * PRIVATE STAFF: Advance a request's status along the strict forward-only
 * lifecycle (new -> contacted -> matched -> closed) using a transactional RPC.
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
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

  const parsedBody = updateStatusSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      {
        error: parsedBody.error.issues[0]?.message ?? "Invalid status payload.",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase.rpc("transition_request_status", {
    p_request_id: parsedId.data,
    p_new_status: parsedBody.data.status,
  });

  if (error) {
    return mapRpcErrorToResponse(error);
  }

  return NextResponse.json({ request: data }, { status: 200 });
}
