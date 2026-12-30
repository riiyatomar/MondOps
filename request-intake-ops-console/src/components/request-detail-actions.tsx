"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import {
  Panel,
  PanelBody,
  PanelDescription,
  PanelHeader,
  PanelTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import {
  NEXT_ALLOWED_STATUS,
  STATUS_DESCRIPTIONS,
  STATUS_LABELS,
} from "@/lib/constants";
import type { ProviderRow, ServiceRequestWithProvider } from "@/types/database";

interface RequestDetailActionsProps {
  request: ServiceRequestWithProvider;
  providers: ProviderRow[];
}

export function RequestDetailActions({
  request,
  providers,
}: RequestDetailActionsProps) {
  const router = useRouter();
  const isClosed = request.status === "closed";
  const nextStatus = NEXT_ALLOWED_STATUS[request.status];

  const [selectedProviderId, setSelectedProviderId] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const assignableProviders = useMemo(() => {
    const active = providers.filter(
      (provider) => provider.is_active && provider.id !== request.assigned_provider_id
    );

    // Prioritize matching service type, area, and language
    const reqArea = request.city_area.toLowerCase();
    return active.sort((a, b) => {
      const score = (p: ProviderRow) => {
        let s = 0;
        if (p.service_type === request.service_type) s += 4;
        if (
          reqArea.includes(p.city_area.toLowerCase()) ||
          p.city_area.toLowerCase().includes(reqArea)
        ) {
          s += 2;
        }
        if (p.language === "Both" || p.language === request.language) s += 1;
        return s;
      };
      return score(b) - score(a) || a.name.localeCompare(b.name);
    });
  }, [providers, request.assigned_provider_id, request.city_area, request.language, request.service_type]);

  const recommendedCount = useMemo(
    () =>
      assignableProviders.filter(
        (p) => p.service_type === request.service_type
      ).length,
    [assignableProviders, request.service_type]
  );

  async function handleAssignProvider() {
    if (!selectedProviderId || assigning || isClosed) return;
    setAssigning(true);
    try {
      const response = await fetch(`/api/requests/${request.id}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerId: selectedProviderId }),
      });

      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        assignment?: { provider_name?: string };
      } | null;

      if (!response.ok) {
        toast.error(payload?.error ?? "Unable to assign provider.");
        return;
      }

      toast.success(
        payload?.assignment?.provider_name
          ? `Assigned ${payload.assignment.provider_name}`
          : "Provider assigned successfully"
      );
      setSelectedProviderId("");
      router.refresh();
    } catch {
      toast.error("Network error while assigning provider.");
    } finally {
      setAssigning(false);
    }
  }

  async function handleAdvanceStatus() {
    if (!nextStatus || transitioning || isClosed) return;
    setTransitioning(true);
    try {
      const response = await fetch(`/api/requests/${request.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });

      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        toast.error(payload?.error ?? "Unable to update request status.");
        return;
      }

      toast.success(`Status moved to ${STATUS_LABELS[nextStatus]}`);
      setConfirmOpen(false);
      router.refresh();
    } catch {
      toast.error("Network error while updating status.");
    } finally {
      setTransitioning(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Status Transition Card */}
      <Panel>
        <PanelHeader>
          <PanelTitle>Workflow Status</PanelTitle>
          <PanelDescription>
            Transitions follow the strict sequence: New &rarr; Contacted &rarr;
            Matched &rarr; Closed.
          </PanelDescription>
        </PanelHeader>
        <PanelBody className="space-y-4">
          <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-3">
            <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">
              Current
            </span>
            <StatusBadge status={request.status} />
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            {STATUS_DESCRIPTIONS[request.status]}
          </p>

          {isClosed || !nextStatus ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <span>
                This request is permanently closed. Status changes and provider
                reassignments are locked on both the UI and database.
              </span>
            </div>
          ) : (
            <Button
              className="w-full justify-between"
              variant={nextStatus === "closed" ? "dark" : "primary"}
              onClick={() => setConfirmOpen(true)}
              disabled={transitioning}
            >
              <span>Mark as {STATUS_LABELS[nextStatus]}</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          )}
        </PanelBody>
      </Panel>

      {/* Provider Assignment Card */}
      <Panel>
        <PanelHeader>
          <PanelTitle>Provider Assignment</PanelTitle>
          <PanelDescription>
            Only active providers can be assigned. Previous assignments remain
            in history.
          </PanelDescription>
        </PanelHeader>
        <PanelBody className="space-y-4">
          <div className="rounded-lg bg-slate-50 px-3.5 py-3">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
              Currently Assigned
            </p>
            {request.assigned_provider ? (
              <div className="mt-1.5">
                <p className="text-sm font-semibold text-slate-900">
                  {request.assigned_provider.name}
                </p>
                <p className="text-xs text-slate-500">
                  {request.assigned_provider.service_type} &middot;{" "}
                  {request.assigned_provider.city_area}
                </p>
                <p className="text-xs text-slate-500">
                  {request.assigned_provider.phone}
                </p>
              </div>
            ) : (
              <p className="mt-1 text-sm text-slate-500">
                No provider assigned yet.
              </p>
            )}
          </div>

          {isClosed ? (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              Assignment disabled for closed requests.
            </div>
          ) : assignableProviders.length === 0 ? (
            <p className="text-xs text-slate-500">
              No other active providers are available for assignment.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="provider-select">
                    {request.assigned_provider
                      ? "Reassign active provider"
                      : "Select active provider"}
                  </Label>
                  {recommendedCount > 0 ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600">
                      <Sparkles className="h-3 w-3" />
                      {recommendedCount} matched
                    </span>
                  ) : null}
                </div>
                <NativeSelect
                  id="provider-select"
                  value={selectedProviderId}
                  onChange={(e) => setSelectedProviderId(e.target.value)}
                  disabled={assigning}
                >
                  <option value="">Choose a provider...</option>
                  {assignableProviders.map((provider) => {
                    const serviceMatch =
                      provider.service_type === request.service_type;
                    return (
                      <option key={provider.id} value={provider.id}>
                        {serviceMatch ? "★ " : ""}
                        {provider.name} — {provider.service_type} (
                        {provider.city_area}, {provider.language})
                      </option>
                    );
                  })}
                </NativeSelect>
              </div>

              <Button
                className="w-full"
                variant="secondary"
                disabled={!selectedProviderId || assigning}
                onClick={handleAssignProvider}
              >
                {assigning ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Assigning...
                  </>
                ) : (
                  <>
                    <UserCheck className="h-4 w-4" />
                    {request.assigned_provider
                      ? "Reassign Provider"
                      : "Assign Provider"}
                  </>
                )}
              </Button>
            </div>
          )}
        </PanelBody>
      </Panel>

      {/* Confirmation Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Confirm transition to{" "}
              {nextStatus ? STATUS_LABELS[nextStatus] : ""}
            </DialogTitle>
            <DialogDescription>
              {nextStatus === "closed" ? (
                <>
                  Closing request{" "}
                  <strong className="font-mono text-slate-900">
                    {request.request_number}
                  </strong>{" "}
                  is permanent. It cannot be reopened or reassigned afterward.
                </>
              ) : (
                <>
                  Advance request{" "}
                  <strong className="font-mono text-slate-900">
                    {request.request_number}
                  </strong>{" "}
                  from <strong>{STATUS_LABELS[request.status]}</strong> to{" "}
                  <strong>
                    {nextStatus ? STATUS_LABELS[nextStatus] : ""}
                  </strong>
                  ? This action will be recorded in the audit timeline.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setConfirmOpen(false)}
              disabled={transitioning}
            >
              Cancel
            </Button>
            <Button
              variant={nextStatus === "closed" ? "dark" : "primary"}
              onClick={handleAdvanceStatus}
              disabled={transitioning}
            >
              {transitioning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Updating...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Confirm update
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
