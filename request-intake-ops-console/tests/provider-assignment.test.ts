import { describe, expect, it } from "vitest";
import {
  DomainRuleError,
  executeProviderAssignment,
} from "@/lib/domain/request-rules";
import type {
  ProviderRow,
  ServiceRequestRow,
  StaffMemberRow,
} from "@/types/database";

const activeStaff: Pick<StaffMemberRow, "id" | "is_active"> = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  is_active: true,
};

const inactiveStaff: Pick<StaffMemberRow, "id" | "is_active"> = {
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  is_active: false,
};

const activeProvider: ProviderRow = {
  id: "11111111-1111-4111-8111-111111111101",
  name: "Rajesh Sharma",
  phone: "+91 98101 22301",
  service_type: "Plumbing",
  city_area: "Indiranagar, Bengaluru",
  language: "Both",
  is_active: true,
  created_at: "2026-12-01T00:00:00.000Z",
};

const secondActiveProvider: ProviderRow = {
  ...activeProvider,
  id: "11111111-1111-4111-8111-111111111102",
  name: "Amit Verma",
};

const inactiveProvider: ProviderRow = {
  ...activeProvider,
  id: "11111111-1111-4111-8111-111111111111",
  name: "Anil Kulkarni",
  is_active: false,
};

function makeRequest(
  overrides: Partial<ServiceRequestRow> = {}
): ServiceRequestRow {
  return {
    id: "22222222-2222-4222-8222-222222222201",
    request_number: "REQ-2026-0001",
    name: "Aarav Mehta",
    phone: "+91 98450 11001",
    service_type: "Plumbing",
    city_area: "Indiranagar, Bengaluru",
    preferred_date: "2027-01-10",
    language: "English",
    notes: null,
    status: "contacted",
    assigned_provider_id: null,
    created_at: "2026-12-30T10:00:00.000Z",
    updated_at: "2026-12-30T10:00:00.000Z",
    ...overrides,
  };
}

describe("Provider assignment rules", () => {
  it("allows assigning an active provider and records assignment + audit event", () => {
    const req = makeRequest();
    const result = executeProviderAssignment({
      actor: activeStaff,
      request: req,
      provider: activeProvider,
      assignmentId: "33333333-3333-4333-8333-333333333301",
      now: "2026-12-31T09:00:00.000Z",
    });

    expect(result.updatedRequest.assigned_provider_id).toBe(activeProvider.id);
    expect(result.assignment).toEqual({
      id: "33333333-3333-4333-8333-333333333301",
      request_id: req.id,
      provider_id: activeProvider.id,
      assigned_by: activeStaff.id,
      assigned_at: "2026-12-31T09:00:00.000Z",
    });
    expect(result.auditEvent).toEqual({
      request_id: req.id,
      event_type: "provider_assigned",
      old_status: "contacted",
      new_status: "contacted",
      provider_id: activeProvider.id,
      actor_id: activeStaff.id,
      created_at: "2026-12-31T09:00:00.000Z",
      metadata: {
        provider_name: "Rajesh Sharma",
        previous_provider_id: null,
        assignment_id: "33333333-3333-4333-8333-333333333301",
      },
    });
  });

  it("preserves previous_provider_id in audit metadata on reassignment", () => {
    const req = makeRequest({
      status: "matched",
      assigned_provider_id: activeProvider.id,
    });

    const result = executeProviderAssignment({
      actor: activeStaff,
      request: req,
      provider: secondActiveProvider,
      assignmentId: "33333333-3333-4333-8333-333333333302",
    });

    expect(result.updatedRequest.assigned_provider_id).toBe(
      secondActiveProvider.id
    );
    expect(result.auditEvent.metadata.previous_provider_id).toBe(
      activeProvider.id
    );
  });

  it("rejects assigning a non-existent provider", () => {
    try {
      executeProviderAssignment({
        actor: activeStaff,
        request: makeRequest(),
        provider: null,
        assignmentId: "33333333-3333-4333-8333-333333333303",
      });
      expect.unreachable("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(DomainRuleError);
      expect((err as DomainRuleError).code).toBe("PROVIDER_NOT_FOUND");
      expect((err as DomainRuleError).httpStatus).toBe(404);
    }
  });

  it("rejects assigning an inactive provider", () => {
    try {
      executeProviderAssignment({
        actor: activeStaff,
        request: makeRequest(),
        provider: inactiveProvider,
        assignmentId: "33333333-3333-4333-8333-333333333304",
      });
      expect.unreachable("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(DomainRuleError);
      expect((err as DomainRuleError).code).toBe("PROVIDER_INACTIVE");
      expect((err as DomainRuleError).httpStatus).toBe(409);
    }
  });

  it("rejects assigning a provider to a closed request", () => {
    try {
      executeProviderAssignment({
        actor: activeStaff,
        request: makeRequest({ status: "closed" }),
        provider: activeProvider,
        assignmentId: "33333333-3333-4333-8333-333333333305",
      });
      expect.unreachable("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(DomainRuleError);
      expect((err as DomainRuleError).code).toBe("REQUEST_CLOSED");
      expect((err as DomainRuleError).httpStatus).toBe(409);
    }
  });

  it("rejects assignment without staff authentication", () => {
    try {
      executeProviderAssignment({
        actor: null,
        request: makeRequest(),
        provider: activeProvider,
        assignmentId: "33333333-3333-4333-8333-333333333306",
      });
      expect.unreachable("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(DomainRuleError);
      expect((err as DomainRuleError).code).toBe("UNAUTHORIZED_STAFF");
      expect((err as DomainRuleError).httpStatus).toBe(403);
    }
  });

  it("rejects assignment by an inactive staff account", () => {
    try {
      executeProviderAssignment({
        actor: inactiveStaff,
        request: makeRequest(),
        provider: activeProvider,
        assignmentId: "33333333-3333-4333-8333-333333333307",
      });
      expect.unreachable("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(DomainRuleError);
      expect((err as DomainRuleError).code).toBe("UNAUTHORIZED_STAFF");
      expect((err as DomainRuleError).httpStatus).toBe(403);
    }
  });

  it("rejects duplicate assignment of the same currently assigned provider", () => {
    try {
      executeProviderAssignment({
        actor: activeStaff,
        request: makeRequest({ assigned_provider_id: activeProvider.id }),
        provider: activeProvider,
        assignmentId: "33333333-3333-4333-8333-333333333308",
      });
      expect.unreachable("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(DomainRuleError);
      expect((err as DomainRuleError).code).toBe("PROVIDER_ALREADY_ASSIGNED");
      expect((err as DomainRuleError).httpStatus).toBe(409);
    }
  });
});
