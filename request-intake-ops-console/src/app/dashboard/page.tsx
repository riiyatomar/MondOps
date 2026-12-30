import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Inbox,
  PhoneCall,
  UserCheck,
  Users,
} from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState, ErrorBanner } from "@/components/state-views";
import { Button } from "@/components/ui/button";
import { Panel, PanelHeader, PanelTitle } from "@/components/ui/card";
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
import { fetchDashboardSummary } from "@/lib/supabase/data";
import { formatDate } from "@/lib/utils";

export const metadata = {
  title: "Operations Overview",
};

export default async function DashboardOverviewPage() {
  const auth = await requireStaffForPage();
  if (auth.status !== "authorized") {
    return null;
  }

  let summary: Awaited<ReturnType<typeof fetchDashboardSummary>> | null = null;
  let loadError: string | null = null;

  try {
    summary = await fetchDashboardSummary(auth.supabase);
  } catch (err) {
    console.error("Dashboard summary error:", err);
    loadError = "Unable to load live metrics from Supabase.";
  }

  const metricCards = summary
    ? [
        {
          label: "Total Requests",
          value: summary.total,
          icon: ClipboardList,
          accent: "text-slate-700 bg-slate-100",
        },
        {
          label: "New",
          value: summary.counts.new,
          icon: Inbox,
          accent: "text-blue-700 bg-blue-50",
        },
        {
          label: "Contacted",
          value: summary.counts.contacted,
          icon: PhoneCall,
          accent: "text-amber-700 bg-amber-50",
        },
        {
          label: "Matched",
          value: summary.counts.matched,
          icon: UserCheck,
          accent: "text-indigo-700 bg-indigo-50",
        },
        {
          label: "Closed",
          value: summary.counts.closed,
          icon: CheckCircle2,
          accent: "text-emerald-700 bg-emerald-50",
        },
        {
          label: "Active Providers",
          value: summary.activeProviders,
          icon: Users,
          accent: "text-slate-700 bg-slate-100",
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Operations Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live queue snapshot across customer intake, outreach, matching, and
            closures.
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/requests">
            View all requests
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>

      {loadError ? <ErrorBanner message={loadError} /> : null}

      {summary ? (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {metricCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">
                      {card.label}
                    </span>
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-lg ${card.accent}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
                    {card.value}
                  </p>
                </div>
              );
            })}
          </div>

          <Panel className="overflow-hidden">
            <PanelHeader className="flex-row items-center justify-between">
              <div>
                <PanelTitle>Recent Service Requests</PanelTitle>
                <p className="mt-0.5 text-xs text-slate-500">
                  Latest 5 requests ordered by submission time.
                </p>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/dashboard/requests">See all &rarr;</Link>
              </Button>
            </PanelHeader>

            {summary.recentRequests.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No requests received yet"
                  description="Once customers submit requests via /request, they will appear here automatically."
                  action={
                    <Button asChild size="sm">
                      <Link href="/request">Open Public Form</Link>
                    </Button>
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
                      <DataTableHeaderCell>Service</DataTableHeaderCell>
                      <DataTableHeaderCell>City / Area</DataTableHeaderCell>
                      <DataTableHeaderCell>Status</DataTableHeaderCell>
                      <DataTableHeaderCell>Created</DataTableHeaderCell>
                    </tr>
                  </DataTableHead>
                  <DataTableBody>
                    {summary.recentRequests.map((req) => (
                      <DataTableRow key={req.id}>
                        <DataTableCell className="font-mono text-xs font-semibold text-slate-900">
                          <Link
                            href={`/dashboard/requests/${req.id}`}
                            className="hover:text-blue-600 hover:underline"
                          >
                            {req.request_number}
                          </Link>
                        </DataTableCell>
                        <DataTableCell className="font-medium text-slate-900">
                          {req.name}
                        </DataTableCell>
                        <DataTableCell>{req.service_type}</DataTableCell>
                        <DataTableCell>{req.city_area}</DataTableCell>
                        <DataTableCell>
                          <StatusBadge status={req.status} />
                        </DataTableCell>
                        <DataTableCell className="text-xs text-slate-500">
                          {formatDate(req.created_at)}
                        </DataTableCell>
                      </DataTableRow>
                    ))}
                  </DataTableBody>
                </DataTable>
              </DataTableWrap>
            )}
          </Panel>
        </>
      ) : null}
    </div>
  );
}
