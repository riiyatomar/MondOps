import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Globe,
  MapPin,
  Phone,
  User,
  Wrench,
} from "lucide-react";
import { RequestDetailActions } from "@/components/request-detail-actions";
import { RequestTimeline } from "@/components/request-timeline";
import { StatusBadge } from "@/components/status-badge";
import { ErrorBanner } from "@/components/state-views";
import {
  Panel,
  PanelBody,
  PanelDescription,
  PanelHeader,
  PanelTitle,
} from "@/components/ui/card";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeaderCell,
  DataTableRow,
  DataTableWrap,
} from "@/components/ui/table";
import { requireStaffForPage } from "@/lib/supabase/auth";
import { fetchRequestDetail } from "@/lib/supabase/data";
import { uuidSchema } from "@/lib/validation/schemas";
import { formatDate, formatDateTime } from "@/lib/utils";

export const metadata = {
  title: "Request Details",
};

interface DetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function RequestDetailPage({ params }: DetailPageProps) {
  const auth = await requireStaffForPage();
  if (auth.status !== "authorized") {
    return null;
  }

  const { id } = await params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  let detail = null;
  let loadError: string | null = null;

  try {
    detail = await fetchRequestDetail(auth.supabase, parsedId.data);
  } catch (err) {
    console.error("Failed to fetch request detail page:", err);
    loadError = "Unable to load this service request right now.";
  }

  if (loadError) {
    return (
      <div className="space-y-4">
        <Link
          href="/dashboard/requests"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to requests
        </Link>
        <ErrorBanner message={loadError} />
      </div>
    );
  }

  if (!detail) {
    notFound();
  }

  const { request, assignments, events, providers } = detail;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            href="/dashboard/requests"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Service Requests
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-bold tracking-tight text-slate-900">
              {request.request_number}
            </h1>
            <StatusBadge status={request.status} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Created {formatDateTime(request.created_at)} &middot; Last updated{" "}
            {formatDateTime(request.updated_at)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left main column */}
        <div className="space-y-6 lg:col-span-8">
          <Panel>
            <PanelHeader>
              <PanelTitle>Customer &amp; Service Details</PanelTitle>
              <PanelDescription>
                Submitted information from the public intake form.
              </PanelDescription>
            </PanelHeader>
            <PanelBody>
              <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-600">
                    <User className="h-4 w-4" />
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">
                      Customer Name
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                      {request.name}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-600">
                    <Phone className="h-4 w-4" />
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">
                      Phone Number
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                      {request.phone}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-600">
                    <Wrench className="h-4 w-4" />
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">
                      Service Type
                    </dt>
                    <dd className="mt-0.5 text-sm font-medium text-slate-900">
                      {request.service_type}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-600">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">
                      City / Area
                    </dt>
                    <dd className="mt-0.5 text-sm font-medium text-slate-900">
                      {request.city_area}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-600">
                    <Calendar className="h-4 w-4" />
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">
                      Preferred Date
                    </dt>
                    <dd className="mt-0.5 text-sm font-medium text-slate-900">
                      {formatDate(request.preferred_date)}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-600">
                    <Globe className="h-4 w-4" />
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">
                      Preferred Language
                    </dt>
                    <dd className="mt-0.5 text-sm font-medium text-slate-900">
                      {request.language}
                    </dd>
                  </div>
                </div>
              </dl>

              <div className="mt-6 border-t border-slate-100 pt-5">
                <p className="text-xs font-medium text-slate-500">Notes</p>
                <p className="mt-1.5 whitespace-pre-wrap rounded-lg bg-slate-50 p-3.5 text-sm text-slate-700 leading-relaxed">
                  {request.notes || "No additional notes provided by customer."}
                </p>
              </div>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader>
              <PanelTitle>Status Timeline</PanelTitle>
              <PanelDescription>
                Chronological audit log of creation, assignments, and status
                changes.
              </PanelDescription>
            </PanelHeader>
            <PanelBody>
              <RequestTimeline events={events} />
            </PanelBody>
          </Panel>

          <Panel className="overflow-hidden">
            <PanelHeader>
              <PanelTitle>Assignment History</PanelTitle>
              <PanelDescription>
                Every provider assignment is preserved without overwriting past
                records.
              </PanelDescription>
            </PanelHeader>
            {assignments.length === 0 ? (
              <PanelBody>
                <p className="text-sm text-slate-500">
                  No provider has been assigned to this request yet.
                </p>
              </PanelBody>
            ) : (
              <DataTableWrap>
                <DataTable>
                  <DataTableHead>
                    <tr>
                      <DataTableHeaderCell>Provider</DataTableHeaderCell>
                      <DataTableHeaderCell>Service / Area</DataTableHeaderCell>
                      <DataTableHeaderCell>Assigned By</DataTableHeaderCell>
                      <DataTableHeaderCell>Assigned At</DataTableHeaderCell>
                    </tr>
                  </DataTableHead>
                  <DataTableBody>
                    {assignments.map((row) => (
                      <DataTableRow key={row.id}>
                        <DataTableCell className="font-medium text-slate-900">
                          {row.provider?.name ?? "Unknown provider"}
                          {row.provider && !row.provider.is_active ? (
                            <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              Inactive
                            </span>
                          ) : null}
                          {row.provider_id === request.assigned_provider_id ? (
                            <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                              Current
                            </span>
                          ) : null}
                        </DataTableCell>
                        <DataTableCell className="text-xs text-slate-600">
                          {row.provider
                            ? `${row.provider.service_type} · ${row.provider.city_area}`
                            : "—"}
                        </DataTableCell>
                        <DataTableCell className="text-xs text-slate-600">
                          {row.staff?.full_name ?? "Staff"}
                        </DataTableCell>
                        <DataTableCell className="text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTime(row.assigned_at)}
                        </DataTableCell>
                      </DataTableRow>
                    ))}
                  </DataTableBody>
                </DataTable>
              </DataTableWrap>
            )}
          </Panel>
        </div>

        {/* Right actions column */}
        <div className="lg:col-span-4">
          <RequestDetailActions request={request} providers={providers} />
        </div>
      </div>
    </div>
  );
}
