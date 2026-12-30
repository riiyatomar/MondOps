import { Badge } from "@/components/ui/badge";
import { STATUS_LABELS, type RequestStatus } from "@/lib/constants";

const STATUS_STYLE: Record<
  RequestStatus,
  { tone: "blue" | "amber" | "indigo" | "emerald"; dot: string }
> = {
  new: { tone: "blue", dot: "bg-blue-500" },
  contacted: { tone: "amber", dot: "bg-amber-500" },
  matched: { tone: "indigo", dot: "bg-indigo-500" },
  closed: { tone: "emerald", dot: "bg-emerald-500" },
};

export function StatusBadge({ status }: { status: RequestStatus }) {
  const style = STATUS_STYLE[status] ?? STATUS_STYLE.new;
  return (
    <Badge tone={style.tone}>
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      {STATUS_LABELS[status] ?? status}
    </Badge>
  );
}
