import { NEXT_ALLOWED_STATUS, type RequestStatus } from "@/lib/constants";
import type {
  AssignmentRow,
  ProviderRow,
  ServiceRequestRow,
  StaffMemberRow,
  StatusEventRow,
} from "@/types/database";

export type DomainErrorCode =
  | "UNAUTHORIZED_STAFF"
  | "REQUEST_NOT_FOUND"
  | "REQUEST_CLOSED"
  | "INVALID_STATUS_TRANSITION"
  | "PROVIDER_NOT_FOUND"
  | "PROVIDER_INACTIVE"
  | "PROVIDER_ALREADY_ASSIGNED";

export class DomainRuleError extends Error {
  readonly code: DomainErrorCode;
  readonly httpStatus: number;

  constructor(code: DomainErrorCode, message: string, httpStatus: number) {
    super(message);
    this.name = "DomainRuleError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export function getNextAllowedStatus(
  current: RequestStatus
): RequestStatus | null {
  return NEXT_ALLOWED_STATUS[current];
}

export function canTransitionStatus(
  current: RequestStatus,
  target: RequestStatus
): boolean {
  return NEXT_ALLOWED_STATUS[current] === target;
}

export function assertValidStatusTransition(
  current: RequestStatus,
  target: RequestStatus
): void {
  if (current === "closed") {
    throw new DomainRuleError(
      "REQUEST_CLOSED",
      "Closed requests cannot be reopened or modified.",
      409
    );
  }

  if (!canTransitionStatus(current, target)) {
    throw new DomainRuleError(
      "INVALID_STATUS_TRANSITION",
      `Invalid status transition from "${current}" to "${target}".`,
      409
    );
  }
}

export function assertCanAssignProvider(params: {
  actor: Pick<StaffMemberRow, "id" | "is_active"> | null;
  request: Pick<ServiceRequestRow, "id" | "status" | "assigned_provider_id"> | null;
  provider: Pick<ProviderRow, "id" | "name" | "is_active"> | null;
}): void {
  const { actor, request, provider } = params;

  if (!actor || !actor.is_active) {
    throw new DomainRuleError(
      "UNAUTHORIZED_STAFF",
      "Only active staff members can assign providers.",
      403
    );
  }

  if (!request) {
    throw new DomainRuleError(
      "REQUEST_NOT_FOUND",
      "Service request not found.",
      404
    );
  }

  if (request.status === "closed") {
    throw new DomainRuleError(
      "REQUEST_CLOSED",
      "Cannot assign a provider to a closed request.",
      409
    );
  }

  if (!provider) {
    throw new DomainRuleError(
      "PROVIDER_NOT_FOUND",
      "Selected provider was not found.",
      404
    );
  }

  if (!provider.is_active) {
    throw new DomainRuleError(
      "PROVIDER_INACTIVE",
      "Inactive providers cannot be assigned to requests.",
      409
    );
  }

  if (request.assigned_provider_id === provider.id) {
    throw new DomainRuleError(
      "PROVIDER_ALREADY_ASSIGNED",
      "This provider is already assigned to the request.",
      409
    );
  }
}

export function buildStatusChangedEvent(params: {
  requestId: string;
  oldStatus: RequestStatus;
  newStatus: RequestStatus;
  providerId: string | null;
  actorId: string;
  now?: string;
}): Omit<StatusEventRow, "id"> {
  return {
    request_id: params.requestId,
    event_type: "status_changed",
    old_status: params.oldStatus,
    new_status: params.newStatus,
    provider_id: params.providerId,
    actor_id: params.actorId,
    created_at: params.now ?? new Date().toISOString(),
    metadata: { source: "staff_console" },
  };
}

export function buildProviderAssignedEvent(params: {
  requestId: string;
  currentStatus: RequestStatus;
  provider: Pick<ProviderRow, "id" | "name">;
  previousProviderId: string | null;
  actorId: string;
  assignmentId: string;
  now?: string;
}): Omit<StatusEventRow, "id"> {
  return {
    request_id: params.requestId,
    event_type: "provider_assigned",
    old_status: params.currentStatus,
    new_status: params.currentStatus,
    provider_id: params.provider.id,
    actor_id: params.actorId,
    created_at: params.now ?? new Date().toISOString(),
    metadata: {
      provider_name: params.provider.name,
      previous_provider_id: params.previousProviderId,
      assignment_id: params.assignmentId,
    },
  };
}

/**
 * Pure mirror of the PostgreSQL RPC `transition_request_status`.
 * Used for deterministic unit tests and shared rule enforcement documentation.
 */
export function executeStatusTransition(params: {
  actor: Pick<StaffMemberRow, "id" | "is_active"> | null;
  request: ServiceRequestRow | null;
  targetStatus: RequestStatus;
  now?: string;
}): {
  updatedRequest: ServiceRequestRow;
  auditEvent: Omit<StatusEventRow, "id">;
} {
  const { actor, request, targetStatus } = params;
  const timestamp = params.now ?? new Date().toISOString();

  if (!actor || !actor.is_active) {
    throw new DomainRuleError(
      "UNAUTHORIZED_STAFF",
      "Only active staff members can update request status.",
      403
    );
  }

  if (!request) {
    throw new DomainRuleError(
      "REQUEST_NOT_FOUND",
      "Service request not found.",
      404
    );
  }

  assertValidStatusTransition(request.status, targetStatus);

  const updatedRequest: ServiceRequestRow = {
    ...request,
    status: targetStatus,
    updated_at: timestamp,
  };

  const auditEvent = buildStatusChangedEvent({
    requestId: request.id,
    oldStatus: request.status,
    newStatus: targetStatus,
    providerId: request.assigned_provider_id,
    actorId: actor.id,
    now: timestamp,
  });

  return { updatedRequest, auditEvent };
}

/**
 * Pure mirror of the PostgreSQL RPC `assign_provider_to_request`.
 * Used for deterministic unit tests and shared rule enforcement documentation.
 */
export function executeProviderAssignment(params: {
  actor: Pick<StaffMemberRow, "id" | "is_active"> | null;
  request: ServiceRequestRow | null;
  provider: ProviderRow | null;
  assignmentId: string;
  now?: string;
}): {
  updatedRequest: ServiceRequestRow;
  assignment: AssignmentRow;
  auditEvent: Omit<StatusEventRow, "id">;
} {
  const { actor, request, provider, assignmentId } = params;
  const timestamp = params.now ?? new Date().toISOString();

  assertCanAssignProvider({ actor, request, provider });

  // Non-null assertions are safe because assertCanAssignProvider verified all three.
  const validActor = actor!;
  const validRequest = request!;
  const validProvider = provider!;

  const assignment: AssignmentRow = {
    id: assignmentId,
    request_id: validRequest.id,
    provider_id: validProvider.id,
    assigned_by: validActor.id,
    assigned_at: timestamp,
  };

  const updatedRequest: ServiceRequestRow = {
    ...validRequest,
    assigned_provider_id: validProvider.id,
    updated_at: timestamp,
  };

  const auditEvent = buildProviderAssignedEvent({
    requestId: validRequest.id,
    currentStatus: validRequest.status,
    provider: validProvider,
    previousProviderId: validRequest.assigned_provider_id,
    actorId: validActor.id,
    assignmentId,
    now: timestamp,
  });

  return { updatedRequest, assignment, auditEvent };
}
