import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { StaffMemberRow } from "@/types/database";

export type StaffAuthResult =
  | { status: "unconfigured" }
  | { status: "unauthenticated" }
  | { status: "forbidden"; userEmail: string | null }
  | {
      status: "authorized";
      staff: StaffMemberRow;
      userEmail: string | null;
      supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>;
    };

/**
 * Verifies the user's Supabase Auth session on the server via `getUser()`
 * (never trusting cookies/JWT alone) and checks that the user has an active
 * row in `public.staff_members`.
 */
export async function getAuthenticatedStaff(): Promise<StaffAuthResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return { status: "unconfigured" };
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { status: "unauthenticated" };
  }

  const { data: staff, error: staffError } = await supabase
    .from("staff_members")
    .select("id, user_id, email, full_name, role, is_active, created_at")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle<StaffMemberRow>();

  if (staffError || !staff) {
    return { status: "forbidden", userEmail: user.email ?? null };
  }

  return {
    status: "authorized",
    staff,
    userEmail: user.email ?? null,
    supabase,
  };
}

/**
 * Verifies that the authenticated user is an active staff member with
 * database-verified role === "admin". Never trusts client-supplied roles.
 */
export async function getAuthenticatedAdmin(): Promise<StaffAuthResult> {
  const result = await getAuthenticatedStaff();
  if (result.status !== "authorized") {
    return result;
  }

  if (result.staff.role !== "admin") {
    return { status: "forbidden", userEmail: result.userEmail };
  }

  return result;
}

/**
 * Guard helper for protected Server Components.
 * Redirects unauthenticated visitors to `/login`.
 */
export async function requireStaffForPage() {
  const result = await getAuthenticatedStaff();
  if (result.status === "unauthenticated") {
    redirect("/login");
  }
  return result;
}
