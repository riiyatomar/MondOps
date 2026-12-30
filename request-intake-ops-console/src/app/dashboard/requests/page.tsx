import Link from "next/link";
import { Plus } from "lucide-react";
import { RequestsTableClient } from "@/components/requests-table-client";
import { ErrorBanner } from "@/components/state-views";
import { Button } from "@/components/ui/button";
import { requireStaffForPage } from "@/lib/supabase/auth";
import { fetchPaginatedRequests } from "@/lib/supabase/data";
import { listRequestsQuerySchema } from "@/lib/validation/schemas";

export const metadata = {
  title: "Service Requests",
};

interface RequestsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function RequestsListPage({
  searchParams,
}: RequestsPageProps) {
  const auth = await requireStaffForPage();
  if (auth.status !== "authorized") {
    return null;
  }

  const rawParams = await searchParams;
  const parsed = listRequestsQuerySchema.safeParse({
    search: firstValue(rawParams.search),
    status: firstValue(rawParams.status),
    serviceType: firstValue(rawParams.serviceType),
    cityArea: firstValue(rawParams.cityArea),
    page: firstValue(rawParams.page),
    pageSize: firstValue(rawParams.pageSize),
  });

  const query = parsed.success
    ? parsed.data
    : {
        search: "",
        status: "all" as const,
        serviceType: "all" as const,
        cityArea: "",
        page: 1,
        pageSize: 10,
      };

  let initialData = null;
  let loadError: string | null = null;

  try {
    initialData = await fetchPaginatedRequests(auth.supabase, query);
  } catch (err) {
    console.error("Requests list load error:", err);
    loadError = "Unable to load service requests from PostgreSQL.";
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Service Requests
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Search, filter, inspect, assign providers, and advance requests
            through the operations workflow.
          </p>
        </div>
        <Button asChild variant="secondary" size="sm">
          <Link href="/request" target="_blank" rel="noreferrer">
            <Plus className="h-4 w-4" />
            New public request
          </Link>
        </Button>
      </div>

      {loadError ? (
        <ErrorBanner message={loadError} />
      ) : initialData ? (
        <RequestsTableClient
          initialData={initialData}
          initialFilters={{
            search: query.search,
            status: query.status || "all",
            serviceType: query.serviceType || "all",
            cityArea: query.cityArea || "all",
            page: query.page,
          }}
        />
      ) : null}
    </div>
  );
}
