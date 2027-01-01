"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { ProviderFormDialog } from "@/components/provider-form-dialog";
import { EmptyState, ErrorBanner } from "@/components/state-views";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { SERVICE_TYPES } from "@/lib/constants";
import { splitCityArea } from "@/lib/utils";
import type { ProviderCounts, ProviderRow, StaffRole } from "@/types/database";

interface ProvidersManagementClientProps {
  initialProviders: ProviderRow[];
  initialCounts: ProviderCounts;
  role: StaffRole;
}

export function ProvidersManagementClient({
  initialProviders,
  initialCounts,
  role,
}: ProvidersManagementClientProps) {
  const isAdmin = role === "admin";

  const [providers, setProviders] = useState<ProviderRow[]>(initialProviders);
  const [counts, setCounts] = useState<ProviderCounts>(initialCounts);
  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState({
    search: "",
    serviceType: "all",
    status: "all",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<ProviderRow | null>(
    null
  );
  const [toggleTarget, setToggleTarget] = useState<ProviderRow | null>(null);
  const [toggling, setToggling] = useState(false);

  const loadProviders = useCallback(async (next: typeof filters) => {
    setLoading(true);
    setError(null);

    const params = new URLSearchParams();
    if (next.search.trim()) params.set("search", next.search.trim());
    if (next.serviceType !== "all") params.set("serviceType", next.serviceType);
    if (next.status !== "all") params.set("status", next.status);

    try {
      const response = await fetch(`/api/providers?${params.toString()}`, {
        cache: "no-store",
      });
      const payload = (await response.json().catch(() => null)) as {
        providers?: ProviderRow[];
        counts?: ProviderCounts;
        error?: string;
      } | null;

      if (!response.ok || !payload) {
        setError(payload?.error ?? "Unable to load providers.");
        return;
      }

      setProviders(payload.providers ?? []);
      if (payload.counts) setCounts(payload.counts);
    } catch {
      setError("Network error while loading providers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === filters.search) return;

    const timer = setTimeout(() => {
      const next = { ...filters, search: trimmed };
      setFilters(next);
      void loadProviders(next);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput, filters, loadProviders]);

  function applyFilterChange(patch: Partial<typeof filters>) {
    const next = { ...filters, ...patch };
    setFilters(next);
    void loadProviders(next);
  }

  function clearFilters() {
    setSearchInput("");
    const next = { search: "", serviceType: "all", status: "all" };
    setFilters(next);
    void loadProviders(next);
  }

  async function confirmToggleStatus() {
    if (!toggleTarget || toggling || !isAdmin) return;
    setToggling(true);
    const nextActive = !toggleTarget.is_active;

    try {
      const response = await fetch(
        `/api/providers/${toggleTarget.id}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: nextActive }),
        }
      );

      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        toast.error(payload?.error ?? "Unable to update provider availability.");
        return;
      }

      toast.success(
        nextActive
          ? `${toggleTarget.name} is now active`
          : `${toggleTarget.name} has been deactivated`
      );
      setToggleTarget(null);
      void loadProviders(filters);
    } catch {
      toast.error("Network error while updating provider availability.");
    } finally {
      setToggling(false);
    }
  }

  const hasFilters =
    Boolean(filters.search) ||
    filters.serviceType !== "all" ||
    filters.status !== "all";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Provider Management
            </h1>
            {isAdmin ? (
              <Badge tone="blue">
                <ShieldCheck className="h-3 w-3" />
                Admin
              </Badge>
            ) : (
              <Badge tone="neutral">Read-only view</Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {isAdmin
              ? "Add, edit, activate, and deactivate service providers without affecting historical assignments."
              : "View service providers and availability status. Only administrators can modify provider records."}
          </p>
        </div>

        {isAdmin ? (
          <Button
            onClick={() => {
              setEditingProvider(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Provider
          </Button>
        ) : null}
      </div>

      {/* Summary Counts */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Total Providers
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Users className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
            {counts.total}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Active Providers
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <UserCheck className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
            {counts.active}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Inactive Providers
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
              <UserX className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
            {counts.inactive}
          </p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by name, phone, city, or area..."
              aria-label="Search providers"
              className="pl-9"
            />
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
              value={filters.status}
              onChange={(e) => applyFilterChange({ status: e.target.value })}
              aria-label="Filter by availability status"
            >
              <option value="all">All statuses</option>
              <option value="active">Active only</option>
              <option value="inactive">Inactive only</option>
            </NativeSelect>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            {providers.length === 0
              ? "No matching providers"
              : `Showing ${providers.length} provider${providers.length === 1 ? "" : "s"}`}
          </span>
          {hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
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
          title="Could not load providers"
          message={error}
          onRetry={() => void loadProviders(filters)}
        />
      ) : null}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, idx) => (
              <Skeleton key={idx} className="h-11 w-full" />
            ))}
          </div>
        ) : providers.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No providers found"
              description={
                hasFilters
                  ? "No providers match your current search or filter criteria."
                  : "Add your first service provider to make them available for request assignments."
              }
              action={
                hasFilters ? (
                  <Button variant="secondary" size="sm" onClick={clearFilters}>
                    Reset filters
                  </Button>
                ) : isAdmin ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingProvider(null);
                      setDialogOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Add Provider
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <DataTableWrap>
            <DataTable>
              <DataTableHead>
                <tr>
                  <DataTableHeaderCell>Full Name</DataTableHeaderCell>
                  <DataTableHeaderCell>Phone</DataTableHeaderCell>
                  <DataTableHeaderCell>Service Type</DataTableHeaderCell>
                  <DataTableHeaderCell>City</DataTableHeaderCell>
                  <DataTableHeaderCell>Area</DataTableHeaderCell>
                  <DataTableHeaderCell>Language</DataTableHeaderCell>
                  <DataTableHeaderCell>Availability</DataTableHeaderCell>
                  <DataTableHeaderCell className="text-right">
                    Actions
                  </DataTableHeaderCell>
                </tr>
              </DataTableHead>
              <DataTableBody>
                {providers.map((provider) => {
                  const { city, area } = splitCityArea(provider.city_area);
                  return (
                    <DataTableRow key={provider.id}>
                      <DataTableCell className="font-medium text-slate-900 whitespace-nowrap">
                        {provider.name}
                      </DataTableCell>
                      <DataTableCell className="whitespace-nowrap text-slate-600">
                        {provider.phone}
                      </DataTableCell>
                      <DataTableCell className="whitespace-nowrap">
                        {provider.service_type}
                      </DataTableCell>
                      <DataTableCell className="whitespace-nowrap">
                        {city}
                      </DataTableCell>
                      <DataTableCell className="whitespace-nowrap text-slate-600">
                        {area || "—"}
                      </DataTableCell>
                      <DataTableCell className="whitespace-nowrap text-slate-600">
                        {provider.language}
                      </DataTableCell>
                      <DataTableCell className="whitespace-nowrap">
                        {provider.is_active ? (
                          <Badge tone="emerald">
                            <span
                              className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                              aria-hidden="true"
                            />
                            Active
                          </Badge>
                        ) : (
                          <Badge tone="neutral">
                            <span
                              className="h-1.5 w-1.5 rounded-full bg-slate-400"
                              aria-hidden="true"
                            />
                            Inactive
                          </Badge>
                        )}
                      </DataTableCell>
                      <DataTableCell className="text-right whitespace-nowrap">
                        {isAdmin ? (
                          <div className="inline-flex items-center gap-2">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setEditingProvider(provider);
                                setDialogOpen(true);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              variant={
                                provider.is_active ? "ghost" : "secondary"
                              }
                              size="sm"
                              className={
                                provider.is_active
                                  ? "text-red-700 hover:bg-red-50 hover:text-red-800"
                                  : "text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                              }
                              onClick={() => setToggleTarget(provider)}
                            >
                              <Power className="h-3.5 w-3.5" />
                              {provider.is_active ? "Deactivate" : "Activate"}
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Admin only
                          </span>
                        )}
                      </DataTableCell>
                    </DataTableRow>
                  );
                })}
              </DataTableBody>
            </DataTable>
          </DataTableWrap>
        )}
      </div>

      {/* Add / Edit Modal (Admin only) */}
      {isAdmin ? (
        <ProviderFormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          provider={editingProvider}
          onSaved={() => void loadProviders(filters)}
        />
      ) : null}

      {/* Activate / Deactivate Confirmation Dialog (Admin only) */}
      <Dialog
        open={Boolean(toggleTarget)}
        onOpenChange={(open) => {
          if (!open && !toggling) setToggleTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {toggleTarget?.is_active
                ? "Deactivate provider?"
                : "Activate provider?"}
            </DialogTitle>
            <DialogDescription>
              {toggleTarget?.is_active ? (
                <>
                  Deactivating{" "}
                  <strong className="text-slate-900">
                    {toggleTarget.name}
                  </strong>{" "}
                  removes them from new request assignments. Existing and
                  historical assignments remain intact.
                </>
              ) : (
                <>
                  Reactivating{" "}
                  <strong className="text-slate-900">
                    {toggleTarget?.name}
                  </strong>{" "}
                  makes them available for future request assignments again.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setToggleTarget(null)}
              disabled={toggling}
            >
              Cancel
            </Button>
            <Button
              variant={toggleTarget?.is_active ? "danger" : "primary"}
              onClick={confirmToggleStatus}
              disabled={toggling}
            >
              {toggling ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Updating...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  {toggleTarget?.is_active ? "Deactivate" : "Activate"}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
