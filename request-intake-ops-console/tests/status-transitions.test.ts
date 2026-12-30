import { describe, expect, it } from "vitest";
import {
  DomainRuleError,
  canTransitionStatus,
  executeStatusTransition,
  getNextAllowedStatus,
} from "@/lib/domain/request-rules";
import type { ServiceRequestRow, StaffMemberRow } from "@/types/database";

const activeStaff: Pick<StaffMemberRow, "id" | "is_active"> = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  is_active: true,
};

const inactiveStaff: Pick<StaffMemberRow, "id" | "is_active"> = {
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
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
    notes: "Pipe leak",
    status: "new",
    assigned_provider_id: null,
    created_at: "2026-12-30T10:00:00.000Z",
    updated_at: "2026-12-30T10:00:00.000Z",
    ...overrides,
  };
}

describe("Status transition rules", () => {
  it("exposes strictly one forward transition per open status", () => {
    expect(getNextAllowedStatus("new")).toBe("contacted");
    expect(getNextAllowedStatus("contacted")).toBe("matched");
    expect(getNextAllowedStatus("matched")).toBe("closed");
    expect(getNextAllowedStatus("closed")).toBeNull();
  });

  it("allows new -> contacted and records an audit event", () => {
    const req = makeRequest({ status: "new" });
    const result = executeStatusTransition({
      actor: activeStaff,
      request: req,
      targetStatus: "contacted",
      now: "2026-12-31T08:00:00.000Z",
    });

    expect(canTransitionStatus("new", "contacted")).toBe(true);
    expect(result.updatedRequest.status).toBe("contacted");
    expect(result.updatedRequest.updated_at).toBe("2026-12-31T08:00:00.000Z");
    expect(result.auditEvent).toEqual({
      request_id: req.id,
      event_type: "status_changed",
      old_status: "new",
      new_status: "contacted",
      provider_id: null,
      actor_id: activeStaff.id,
      created_at: "2026-12-31T08:00:00.000Z",
      metadata: { source: "staff_console" },
    });
  });

  it("allows contacted -> matched and records an audit event", () => {
    const req = makeRequest({ status: "contacted" });
    const result = executeStatusTransition({
      actor: activeStaff,
      request: req,
      targetStatus: "matched",
    });

    expect(result.updatedRequest.status).toBe("matched");
    expect(result.auditEvent.event_type).toBe("status_changed");
    expect(result.auditEvent.old_status).toBe("contacted");
    expect(result.auditEvent.new_status).toBe("matched");
    expect(result.auditEvent.actor_id).toBe(activeStaff.id);
  });

  it("allows matched -> closed and records an audit event", () => {
    const req = makeRequest({ status: "matched" });
    const result = executeStatusTransition({
      actor: activeStaff,
      request: req,
      targetStatus: "closed",
    });

    expect(result.updatedRequest.status).toBe("closed");
    expect(result.auditEvent.old_status).toBe("matched");
    expect(result.auditEvent.new_status).toBe("closed");
  });

  it("rejects skipping new -> matched", () => {
    expect(() =>
      executeStatusTransition({
        actor: activeStaff,
        request: makeRequest({ status: "new" }),
        targetStatus: "matched",
      })
    ).toThrowError(DomainRuleError);

    expect(canTransitionStatus("new", "matched")).toBe(false);
  });

  it("rejects skipping new -> closed and contacted -> closed", () => {
    expect(canTransitionStatus("new", "closed")).toBe(false);
    expect(canTransitionStatus("contacted", "closed")).toBe(false);
  });

  it("rejects backward transition matched -> contacted", () => {
    try {
      executeStatusTransition({
        actor: activeStaff,
        request: makeRequest({ status: "matched" }),
        targetStatus: "contacted",
      });
      expect.unreachable("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(DomainRuleError);
      expect((err as DomainRuleError).code).toBe("INVALID_STATUS_TRANSITION");
      expect((err as DomainRuleError).httpStatus).toBe(409);
    }
  });

  it("rejects reopening closed -> new and closed -> contacted", () => {
    for (const target of ["new", "contacted", "matched"] as const) {
      try {
        executeStatusTransition({
          actor: activeStaff,
          request: makeRequest({ status: "closed" }),
          targetStatus: target,
        });
        expect.unreachable(`Should reject closed -> ${target}`);
      } catch (err) {
        expect(err).toBeInstanceOf(DomainRuleError);
        expect((err as DomainRuleError).code).toBe("REQUEST_CLOSED");
        expect((err as DomainRuleError).httpStatus).toBe(409);
      }
    }
  });

  it("rejects status changes without active staff authentication", () => {
    expect(() =>
      executeStatusTransition({
        actor: null,
        request: makeRequest({ status: "new" }),
        targetStatus: "contacted",
      })
    ).toThrowError(/active staff/i);

    expect(() =>
      executeStatusTransition({
        actor: inactiveStaff,
        request: makeRequest({ status: "new" }),
        targetStatus: "contacted",
      })
    ).toThrowError(/active staff/i);
  });

  it("rejects transition when request does not exist", () => {
    try {
      executeStatusTransition({
        actor: activeStaff,
        request: null,
        targetStatus: "contacted",
      });
      expect.unreachable("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(DomainRuleError);
      expect((err as DomainRuleError).code).toBe("REQUEST_NOT_FOUND");
      expect((err as DomainRuleError).httpStatus).toBe(404);
    }
  });
});
