import { NextResponse } from "next/server";

interface RpcErrorLike {
  code?: string;
  message?: string;
  details?: string;
}

const KNOWN_RPC_ERRORS: Record<string, { status: number; message: string }> = {
  ADMIN_REQUIRED: {
    status: 403,
    message: "Only administrators can manage service providers.",
  },
  DUPLICATE_PROVIDER: {
    status: 409,
    message:
      "A provider with this phone number and service type already exists.",
  },
  INVALID_ID: {
    status: 400,
    message: "Invalid identifier format.",
  },
  INVALID_INPUT: {
    status: 400,
    message: "Invalid input payload.",
  },
  UNAUTHORIZED_STAFF: {
    status: 403,
    message: "You do not have permission to perform this staff action.",
  },
  REQUEST_NOT_FOUND: {
    status: 404,
    message: "The requested service request could not be found.",
  },
  REQUEST_CLOSED: {
    status: 409,
    message: "Closed requests cannot be reopened or reassigned.",
  },
  INVALID_STATUS_TRANSITION: {
    status: 409,
    message: "That status transition is not allowed for the current request state.",
  },
  INVALID_STATUS: {
    status: 400,
    message: "The provided status value is invalid.",
  },
  PROVIDER_NOT_FOUND: {
    status: 404,
    message: "The selected provider could not be found.",
  },
  PROVIDER_INACTIVE: {
    status: 409,
    message: "Inactive providers cannot be assigned to requests.",
  },
  PROVIDER_ALREADY_ASSIGNED: {
    status: 409,
    message: "This provider is already assigned to the request.",
  },
  INVALID_NAME: {
    status: 400,
    message: "Please provide a valid full name.",
  },
  INVALID_PHONE: {
    status: 400,
    message: "Please provide a valid phone number.",
  },
  INVALID_SERVICE_TYPE: {
    status: 400,
    message: "Please select a valid service type.",
  },
  INVALID_CITY_AREA: {
    status: 400,
    message: "Please provide a valid city or area.",
  },
  INVALID_PREFERRED_DATE: {
    status: 400,
    message: "Please provide a valid preferred date.",
  },
  INVALID_LANGUAGE: {
    status: 400,
    message: "Please choose English or Hindi.",
  },
  INVALID_NOTES: {
    status: 400,
    message: "Notes must be 1,000 characters or fewer.",
  },
};

export function mapRpcErrorToResponse(error: RpcErrorLike) {
  const rawMessage = error.message ?? "";

  for (const [token, mapped] of Object.entries(KNOWN_RPC_ERRORS)) {
    if (rawMessage.includes(token)) {
      return NextResponse.json(
        { error: mapped.message, code: token },
        { status: mapped.status }
      );
    }
  }

  if (error.code === "42501") {
    return NextResponse.json(
      { error: "Access denied.", code: "FORBIDDEN" },
      { status: 403 }
    );
  }

  if (error.code === "23505") {
    return NextResponse.json(
      {
        error: "A matching record already exists.",
        code: "DUPLICATE_PROVIDER",
      },
      { status: 409 }
    );
  }

  if (error.code === "22P02") {
    return NextResponse.json(
      { error: "Invalid identifier or input format.", code: "INVALID_INPUT" },
      { status: 400 }
    );
  }

  console.error("Database operation failed:", {
    code: error.code,
    message: error.message,
  });

  return NextResponse.json(
    {
      error: "We could not complete your request right now. Please try again.",
      code: "DATABASE_ERROR",
    },
    { status: 500 }
  );
}

export function supabaseNotConfiguredResponse() {
  return NextResponse.json(
    {
      error:
        "Supabase is not configured on this server. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY).",
      code: "SUPABASE_UNCONFIGURED",
    },
    { status: 503 }
  );
}
