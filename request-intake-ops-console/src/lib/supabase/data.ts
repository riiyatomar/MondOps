import type { SupabaseClient } from "@supabase/supabase-js";
import { REQUEST_STATUSES, type RequestStatus } from "@/lib/constants";
import type { ListRequestsQuery } from "@/lib/validation/schemas";
import { sanitizePostgrestFilterTerm } from "@/lib/utils";
import type {
  AssignmentHistoryItem,
  PaginatedRequestsResult,
  ProviderRow,
  RequestDetailPayload,
  ServiceRequestWithProvider,
  StatusEventItem,
} from "@/types/database";

export async function fetchDashboardSummary(supabase: SupabaseClient) {
  const counts: Record<RequestStatus, number> = {
    new: 0,
    contacted: 0,
    matched: 0,
    closed: 0,
  };

  const countPromises = REQUEST_STATUSES.map(async (status) => {
    const { count, error } = await supabase
      .from("requests")
      .select("id", { count: "exact", head: true })
      .eq("status", status);
    if (error) throw error;
    counts[status] = count ?? 0;
  });

  const [recentResult, activeProvidersResult] = await Promise.all([
    supabase
      .from("requests")
      .select(
        `
        id,
        request_number,
        name,
        phone,
        service_type,
        city_area,
        preferred_date,
        language,
        notes,
        status,
        assigned_provider_id,
        created_at,
        updated_at,
        assigned_provider:providers!requests_assigned_provider_id_fkey (
          id,
          name,
          phone,
          service_type,
          city_area,
          language,
          is_active
        )
      `
      )
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("providers")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    ...countPromises,
  ]);

  if (recentResult.error) throw recentResult.error;
  if (activeProvidersResult.error) throw activeProvidersResult.error;

  const total =
    counts.new + counts.contacted + counts.matched + counts.closed;

  return {
    total,
    counts,
    activeProviders: activeProvidersResult.count ?? 0,
    recentRequests: (recentResult.data ?? []) as unknown as ServiceRequestWithProvider[],
  };
}

export async function fetchPaginatedRequests(
  supabase: SupabaseClient,
  query: ListRequestsQuery
): Promise<PaginatedRequestsResult> {
  const { search, status, serviceType, cityArea, page, pageSize } = query;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let builder = supabase
    .from("requests")
    .select(
      `
      id,
      request_number,
      name,
      phone,
      service_type,
      city_area,
      preferred_date,
      language,
      notes,
      status,
      assigned_provider_id,
      created_at,
      updated_at,
      assigned_provider:providers!requests_assigned_provider_id_fkey (
        id,
        name,
        phone,
        service_type,
        city_area,
        language,
        is_active
      )
    `,
      { count: "exact" }
    );

  if (status && status !== "all") {
    builder = builder.eq("status", status);
  }

  if (serviceType && serviceType !== "all") {
    builder = builder.eq("service_type", serviceType);
  }

  if (cityArea && cityArea.trim().length > 0 && cityArea !== "all") {
    const cleanCity = sanitizePostgrestFilterTerm(cityArea);
    if (cleanCity) {
      builder = builder.ilike("city_area", `%${cleanCity}%`);
    }
  }

  if (search && search.trim().length > 0) {
    const cleanSearch = sanitizePostgrestFilterTerm(search);
    if (cleanSearch) {
      builder = builder.or(
        `request_number.ilike.%${cleanSearch}%,name.ilike.%${cleanSearch}%,phone.ilike.%${cleanSearch}%`
      );
    }
  }

  const [{ data, count, error }, citiesResult] = await Promise.all([
    builder.order("created_at", { ascending: false }).range(from, to),
    supabase.from("requests").select("city_area").order("city_area", { ascending: true }),
  ]);

  if (error) throw error;

  const uniqueCities = Array.from(
    new Set(
      (citiesResult.data ?? [])
        .map((row) => String(row.city_area ?? "").trim())
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b));

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return {
    items: (data ?? []) as unknown as ServiceRequestWithProvider[],
    total,
    page,
    pageSize,
    totalPages,
    cities: uniqueCities,
  };
}

export async function fetchRequestDetail(
  supabase: SupabaseClient,
  requestId: string
): Promise<RequestDetailPayload | null> {
  const [requestResult, assignmentsResult, eventsResult, providersResult] =
    await Promise.all([
      supabase
        .from("requests")
        .select(
          `
          id,
          request_number,
          name,
          phone,
          service_type,
          city_area,
          preferred_date,
          language,
          notes,
          status,
          assigned_provider_id,
          created_at,
          updated_at,
          assigned_provider:providers!requests_assigned_provider_id_fkey (
            id,
            name,
            phone,
            service_type,
            city_area,
            language,
            is_active
          )
        `
        )
        .eq("id", requestId)
        .maybeSingle(),
      supabase
        .from("assignments")
        .select(
          `
          id,
          request_id,
          provider_id,
          assigned_by,
          assigned_at,
          provider:providers!assignments_provider_id_fkey (
            id,
            name,
            phone,
            service_type,
            city_area,
            is_active
          ),
          staff:staff_members!assignments_assigned_by_fkey (
            id,
            full_name,
            email
          )
        `
        )
        .eq("request_id", requestId)
        .order("assigned_at", { ascending: false }),
      supabase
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
          provider:providers!status_events_provider_id_fkey (
            id,
            name
          ),
          actor:staff_members!status_events_actor_id_fkey (
            id,
            full_name,
            email
          )
        `
        )
        .eq("request_id", requestId)
        .order("created_at", { ascending: true }),
      supabase
        .from("providers")
        .select("id, name, phone, service_type, city_area, language, is_active, created_at")
        .order("is_active", { ascending: false })
        .order("name", { ascending: true }),
    ]);

  if (requestResult.error) throw requestResult.error;
  if (!requestResult.data) return null;

  if (assignmentsResult.error) throw assignmentsResult.error;
  if (eventsResult.error) throw eventsResult.error;
  if (providersResult.error) throw providersResult.error;

  return {
    request: requestResult.data as unknown as ServiceRequestWithProvider,
    assignments: (assignmentsResult.data ?? []) as unknown as AssignmentHistoryItem[],
    events: (eventsResult.data ?? []) as unknown as StatusEventItem[],
    providers: (providersResult.data ?? []) as ProviderRow[],
  };
}
