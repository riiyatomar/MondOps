import {
  ArrowRight,
  CheckCircle2,
  PlusCircle,
  UserCheck,
} from "lucide-react";
import { STATUS_LABELS } from "@/lib/constants";
import { formatDateTime } from "@/lib/utils";
import type { StatusEventItem } from "@/types/database";

export function RequestTimeline({ events }: { events: StatusEventItem[] }) {
  if (events.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        No audit events have been recorded yet.
      </p>
    );
  }

  return (
    <ol className="relative space-y-5 border-l border-slate-200 pl-6">
      {events.map((event) => {
        const actorName = event.actor?.full_name ?? "System";
        const providerName =
          event.provider?.name ??
          (typeof event.metadata?.provider_name === "string"
            ? event.metadata.provider_name
            : null);

        let icon = <CheckCircle2 className="h-3.5 w-3.5 text-blue-600" />;
        let title = "Event recorded";
        let detail: React.ReactNode = null;

        if (event.event_type === "request_created") {
          icon = <PlusCircle className="h-3.5 w-3.5 text-blue-600" />;
          title = "Request submitted";
          detail = (
            <span>
              Created with initial status{" "}
              <strong className="font-medium text-slate-800">
                {event.new_status ? STATUS_LABELS[event.new_status] : "New"}
              </strong>
              .
            </span>
          );
        } else if (event.event_type === "status_changed") {
          icon = <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />;
          title = "Status updated";
          detail = (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-slate-700">
                {event.old_status ? STATUS_LABELS[event.old_status] : "—"}
              </span>
              <ArrowRight className="h-3 w-3 text-slate-400" />
              <span className="font-semibold text-slate-900">
                {event.new_status ? STATUS_LABELS[event.new_status] : "—"}
              </span>
            </span>
          );
        } else if (event.event_type === "provider_assigned") {
          icon = <UserCheck className="h-3.5 w-3.5 text-indigo-600" />;
          title = "Provider assigned";
          detail = (
            <span>
              Assigned to{" "}
              <strong className="font-medium text-slate-900">
                {providerName ?? "provider"}
              </strong>
              .
            </span>
          );
        }

        return (
          <li key={event.id} className="relative">
            <span className="absolute -left-[33px] top-0.5 flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white shadow-xs">
              {icon}
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">{title}</p>
                <time className="text-xs text-slate-500">
                  {formatDateTime(event.created_at)}
                </time>
              </div>
              <p className="text-sm text-slate-600">{detail}</p>
              <p className="text-xs text-slate-400">By {actorName}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
