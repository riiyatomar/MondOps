import { describe, expect, it } from "vitest";
import { sanitizePostgrestFilterTerm } from "@/lib/utils";
import {
  assignProviderSchema,
  createRequestServerSchema,
  listRequestsQuerySchema,
  updateStatusSchema,
  uuidSchema,
} from "@/lib/validation/schemas";

function futureIsoDate(daysAhead = 2): string {
  const date = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

describe("Zod validation schemas", () => {
  it("accepts a valid public service request payload", () => {
    const parsed = createRequestServerSchema.safeParse({
      name: "  Rohan Verma  ",
      phone: "+91 98450 12345",
      serviceType: "AC Repair",
      cityArea: "Koramangala, Bengaluru",
      preferredDate: futureIsoDate(3),
      language: "Hindi",
      notes: "Split AC cooling issue",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.name).toBe("Rohan Verma");
    }
  });

  it("rejects untrusted client-provided status or role fields", () => {
    const parsed = createRequestServerSchema.safeParse({
      name: "Rohan Verma",
      phone: "+91 98450 12345",
      serviceType: "Plumbing",
      cityArea: "Indiranagar",
      preferredDate: futureIsoDate(1),
      language: "English",
      status: "closed",
      role: "admin",
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects unsupported service types, invalid languages, and bad phones", () => {
    const parsed = createRequestServerSchema.safeParse({
      name: "A",
      phone: "123",
      serviceType: "Roofing",
      cityArea: "",
      preferredDate: "2020-01-01",
      language: "French",
    });

    expect(parsed.success).toBe(false);
  });

  it("validates UUIDs, status updates, and provider assignment payloads", () => {
    expect(uuidSchema.safeParse("not-a-uuid").success).toBe(false);
    expect(
      uuidSchema.safeParse("11111111-1111-4111-8111-111111111101").success
    ).toBe(true);
    expect(updateStatusSchema.safeParse({ status: "contacted" }).success).toBe(
      true
    );
    expect(updateStatusSchema.safeParse({ status: "archived" }).success).toBe(
      false
    );
    expect(
      assignProviderSchema.safeParse({
        providerId: "11111111-1111-4111-8111-111111111101",
      }).success
    ).toBe(true);
    expect(
      assignProviderSchema.safeParse({ providerId: "bad-id" }).success
    ).toBe(false);
  });

  it("coerces pagination parameters with safe defaults", () => {
    const parsed = listRequestsQuerySchema.safeParse({ page: "2" });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.page).toBe(2);
      expect(parsed.data.pageSize).toBe(10);
      expect(parsed.data.status).toBe("all");
    }
  });

  it("sanitizes PostgREST filter terms against syntax injection", () => {
    expect(
      sanitizePostgrestFilterTerm("Aarav,status.eq.closed(test)%:\\\"'{}*")
    ).toBe("Aarav status eq closed test");
    expect(sanitizePostgrestFilterTerm("  +91 98450 11001  ")).toBe(
      "+91 98450 11001"
    );
  });
});
