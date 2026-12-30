"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  Search,
} from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState, ErrorBanner } from "@/components/state-views";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeaderCell,
  DataTableRow,
  DataTableWrap,
} from "@/components/ui/table";
import {
  REQUEST_STATUSES,
  SERVICE_TYPES,
  STATUS_LABELS,
} from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import type { PaginatedRequestsResult } from "@/types/database";

interface RequestsTableClientProps {
  initialData: PaginatedRequestsResult;
  initialFilters: {
    search: string;
    status: string;
    serviceType: string;
    cityArea: string;
    page: number;
  };
}

export function RequestsTableClient({
  initialData,
  initialFilters,
}: RequestsTableClientProps) {
  const router = useRouter();
  const [data, setData] = useState<PaginatedRequestsResult>(initialData);
  const [searchInput, setSearchInput] = useState(initialFilters.search);
  const [filters, setFilters] = useState(initialFilters);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRequests = useCallback(
    async (next: typeof initialFilters, syncUrl = true) => {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (next.search.trim()) params.set("search", next.search.trim());
      if (next.status && next.status !== "all") params.set("status", next.status);
      if (next.serviceType && next.serviceType !== "all") {
        params.set("serviceType", next.serviceType);
      }
      if (next.cityArea && next.cityArea !== "all") {
        params.set("cityArea", next.cityArea);
      }
      if (next.page > 1) params.set("page", String(next.page));

      if (syncUrl) {
        const qs = params.toString();
        router.replace(qs ? `/dashboard/requests?${qs}` : "/dashboard/requests", {
          scroll: false,
        });
      }

      try {
        const response = await fetch(`/api/requests?${params.toString()}`, {
          cache: "no-store",
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
          setError(payload?.error ?? "Unable to load service requests.");
          return;
        }
        setData(payload as PaginatedRequestsResult);
      } catch {
        setError("Network error while loading service requests.");
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  // Debounce search input updates
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === filters.search) return;

    const timer = setTimeout(() => {
      const next = { ...filters, search: trimmed, page: 1 };
      setFilters(next);
      void loadRequests(next);
    }, 320);

    return () => clearTimeout(timer);
  }, [searchInput, filters, loadRequests]);

  function applyFilterChange(patch: Partial<typeof initialFilters>) {
    const next = {
      ...filters,
      ...patch,
      page: patch.page ?? 1,
    };
    setFilters(next);
    void loadRequests(next);
  }

  function clearAllFilters() {
    setSearchInput("");
    const next = {
      search: "",
      status: "all",
      serviceType: "all",
      cityArea: "all",
      page: 1,
    };
    setFilters(next);
    void loadRequests(next);
  }

  const hasActiveFilters =
    Boolean(filters.search) ||
    filters.status !== "all" ||
    filters.serviceType !== "all" ||
    (filters.cityArea !== "all" && Boolean(filters.cityArea));

  const startItem =
    data.total === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const endItem = Math.min(data.page * data.pageSize, data.total);

  return (
    <div className="space-y-4">
      {/* Search & Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search Request ID, name, or phone..."
              aria-label="Search requests"
              className="pl-9"
            />
          </div>

          <div className="md:col-span-2">
            <NativeSelect
              value={filters.status}
              onChange={(e) => applyFilterChange({ status: e.target.value })}
              aria-label="Filter by status"
            >
              <option value="all">All statuses</option>
              {REQUEST_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="md:col-span-3">
            <NativeSelect
              value={filters.serviceType}
              onChange={(e) =>
                applyFilterChange({ serviceType: e.target.value })
              }
              aria-label="Filter by service type"
            >
              <option value="all">All services</option>
              {SERVICE_TYPES.map((service) => (
                <option key={service} value={service}>
                  {service}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="md:col-span-3">
            <NativeSelect
              value={filters.cityArea || "all"}
              onChange={(e) => applyFilterChange({ cityArea: e.target.value })}
              aria-label="Filter by city or area"
            >
              <option value="all">All cities / areas</option>
              {data.cities.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            {data.total === 0
              ? "No matching requests"
              : `Showing ${startItem}–${endItem} of ${data.total} request${data.total === 1 ? "" : "s"}`}
          </span>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Clear filters
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <ErrorBanner
          title="Could not fetch requests"
          message={error}
          onRetry={() => void loadRequests(filters, false)}
        />
      ) : null}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-11 w-full" />
            ))}
          </div>
        ) : data.items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No service requests found"
              description={
                hasActiveFilters
                  ? "No requests match your current search or filter criteria. Try adjusting or clearing filters."
                  : "New customer requests submitted from /request will appear here."
              }
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" onClick={clearAllFilters}>
                    Reset filters
                  </Button>
                ) : (
                  <Button asChild size="sm">
                    <Link href="/request">Open Public Form</Link>
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <DataTableWrap>
            <DataTable>
              <DataTableHead>
                <tr>
                  <DataTableHeaderCell>Request ID</DataTableHeaderCell>
                  <DataTableHeaderCell>Customer</DataTableHeaderCell>
                  <DataTableHeaderCell>Phone</DataTableHeaderCell>
                  <DataTableHeaderCell>Service</DataTableHeaderCell>
                  <DataTableHeaderCell>City / Area</DataTableHeaderCell>
                  <DataTableHeaderCell>Preferred Date</DataTableHeaderCell>
                  <DataTableHeaderCell>Status</DataTableHeaderCell>
                  <DataTableHeaderCell>Assigned Provider</DataTableHeaderCell>
                  <DataTableHeaderCell>Created</DataTableHeaderCell>
                  <DataTableHeaderCell className="text-right">
                    Actions
                  </DataTableHeaderCell>
                </tr>
              </DataTableHead>
              <DataTableBody>
                {data.items.map((item) => (
                  <DataTableRow key={item.id}>
                    <DataTableCell className="font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      <Link
                        href={`/dashboard/requests/${item.id}`}
                        className="hover:text-blue-600 hover:underline"
                      >
                        {item.request_number}
                      </Link>
                    </DataTableCell>
                    <DataTableCell className="font-medium text-slate-900 whitespace-nowrap">
                      {item.name}
                    </DataTableCell>
                    <DataTableCell className="whitespace-nowrap text-slate-600">
                      {item.phone}
                    </DataTableCell>
                    <DataTableCell className="whitespace-nowrap">
                      {item.service_type}
                    </DataTableCell>
                    <DataTableCell className="max-w-[180px] truncate">
                      {item.city_area}
                    </DataTableCell>
                    <DataTableCell className="whitespace-nowrap">
                      {formatDate(item.preferred_date)}
                    </DataTableCell>
                    <DataTableCell className="whitespace-nowrap">
                      <StatusBadge status={item.status} />
                    </DataTableCell>
                    <DataTableCell className="whitespace-nowrap">
                      {item.assigned_provider ? (
                        <span className="font-medium text-slate-800">
                          {item.assigned_provider.name}
                        </span>
                      ) : (
                        <span className="text-slate-400">Unassigned</span>
                      )}
                    </DataTableCell>
                    <DataTableCell className="whitespace-nowrap text-xs text-slate-500">
                      {formatDate(item.created_at)}
                    </DataTableCell>
                    <DataTableCell className="text-right whitespace-nowrap">
                      <Button asChild variant="secondary" size="sm">
                        <Link href={`/dashboard/requests/${item.id}`}>
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Link>
                      </Button>
                    </DataTableCell>
                  </DataTableRow>
                ))}
              </DataTableBody>
            </DataTable>
          </DataTableWrap>
        )}

        {/* Pagination */}
        {data.total > 0 ? (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/50 px-4 py-3 sm:flex-row">
            <p className="text-xs text-slate-500">
              Page <strong className="text-slate-800">{data.page}</strong> of{" "}
              <strong className="text-slate-800">{data.totalPages}</strong>
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={loading || data.page <= 1}
                onClick={() => applyFilterChange({ page: data.page - 1 })}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={loading || data.page >= data.totalPages}
                onClick={() => applyFilterChange({ page: data.page + 1 })}
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
