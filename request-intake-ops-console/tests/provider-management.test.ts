import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockRpc = vi.fn();
const mockGetAuthenticatedStaff = vi.fn();
const mockGetAuthenticatedAdmin = vi.fn();

vi.mock("@/lib/supabase/auth", () => ({
  getAuthenticatedStaff: () => mockGetAuthenticatedStaff(),
  getAuthenticatedAdmin: () => mockGetAuthenticatedAdmin(),
}));

import {
  GET as listProviders,
  POST as createProvider,
} from "@/app/api/providers/route";
import {
  GET as getProvider,
  PATCH as updateProvider,
} from "@/app/api/providers/[id]/route";
import { PATCH as toggleProviderStatus } from "@/app/api/providers/[id]/status/route";
import { executeProviderAssignment } from "@/lib/domain/request-rules";
import { composeCityArea, splitCityArea } from "@/lib/utils";
import type { ProviderRow, ServiceRequestRow } from "@/types/database";

const PROVIDER_ID = "11111111-1111-4111-8111-111111111101";

const sampleProvider: ProviderRow = {
  id: PROVIDER_ID,
  name: "Rajesh Sharma",
  phone: "+91 98101 22301",
  service_type: "Plumbing",
  city_area: "Indiranagar, Bengaluru",
  language: "Both",
  is_active: true,
  created_at: "2026-12-01T00:00:00.000Z",
};

const sampleRequest: ServiceRequestRow = {
  id: "22222222-2222-4222-8222-222222222201",
  request_number: "REQ-2026-0001",
  name: "Aarav Mehta",
  phone: "+91 98450 11001",
  service_type: "Plumbing",
  city_area: "Indiranagar, Bengaluru",
  preferred_date: "2027-01-15",
  language: "English",
  notes: null,
  status: "contacted",
  assigned_provider_id: null,
  created_at: "2026-12-30T10:00:00.000Z",
  updated_at: "2026-12-30T10:00:00.000Z",
};

function makeAdminAuth() {
  return {
    status: "authorized",
    staff: { id: "admin-staff-1", role: "admin", is_active: true },
    supabase: { rpc: mockRpc },
  };
}

describe("Provider Management — City/Area helpers", () => {
  it("splits and recomposes city and optional area cleanly", () => {
    expect(splitCityArea("Indiranagar, Bengaluru")).toEqual({
      city: "Bengaluru",
      area: "Indiranagar",
    });
    expect(splitCityArea("Bengaluru")).toEqual({
      city: "Bengaluru",
      area: "",
    });
    expect(composeCityArea("Bengaluru", "Indiranagar")).toBe(
      "Indiranagar, Bengaluru"
    );
    expect(composeCityArea("Bengaluru", "")).toBe("Bengaluru");
  });
});

describe("Provider Management — RBAC & API endpoints", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks anonymous users from listing, creating, editing, and toggling providers", async () => {
    mockGetAuthenticatedStaff.mockResolvedValue({ status: "unauthenticated" });
    mockGetAuthenticatedAdmin.mockResolvedValue({ status: "unauthenticated" });

    expect(
      (await listProviders(new NextRequest("http://localhost/api/providers")))
        .status
    ).toBe(401);
    expect(
      (
        await getProvider(
          new NextRequest(`http://localhost/api/providers/${PROVIDER_ID}`),
          { params: Promise.resolve({ id: PROVIDER_ID }) }
        )
      ).status
    ).toBe(401);
    expect(
      (
        await createProvider(
          new NextRequest("http://localhost/api/providers", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({}),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await updateProvider(
          new NextRequest(`http://localhost/api/providers/${PROVIDER_ID}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({}),
          }),
          { params: Promise.resolve({ id: PROVIDER_ID }) }
        )
      ).status
    ).toBe(401);
    expect(
      (
        await toggleProviderStatus(
          new NextRequest(
            `http://localhost/api/providers/${PROVIDER_ID}/status`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ isActive: false }),
            }
          ),
          { params: Promise.resolve({ id: PROVIDER_ID }) }
        )
      ).status
    ).toBe(401);
  });

  it("prevents regular staff from creating, editing, or deactivating providers (403)", async () => {
    mockGetAuthenticatedAdmin.mockResolvedValue({
      status: "forbidden",
      userEmail: "staff@mondovia.in",
    });

    const createRes = await createProvider(
      new NextRequest("http://localhost/api/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Sneaky Provider",
          phone: "+91 99000 11111",
          serviceType: "Plumbing",
          city: "Bengaluru",
          language: "English",
        }),
      })
    );
    expect(createRes.status).toBe(403);
    expect((await createRes.json()).code).toBe("ADMIN_REQUIRED");

    const editRes = await updateProvider(
      new NextRequest(`http://localhost/api/providers/${PROVIDER_ID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Tampered",
          phone: "+91 99000 11111",
          serviceType: "Plumbing",
          city: "Bengaluru",
          language: "English",
        }),
      }),
      { params: Promise.resolve({ id: PROVIDER_ID }) }
    );
    expect(editRes.status).toBe(403);

    const toggleRes = await toggleProviderStatus(
      new NextRequest(`http://localhost/api/providers/${PROVIDER_ID}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: false }),
      }),
      { params: Promise.resolve({ id: PROVIDER_ID }) }
    );
    expect(toggleRes.status).toBe(403);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("allows admin to create a provider and composes city_area", async () => {
    mockGetAuthenticatedAdmin.mockResolvedValueOnce(makeAdminAuth());
    mockRpc.mockResolvedValueOnce({ data: sampleProvider, error: null });

    const res = await createProvider(
      new NextRequest("http://localhost/api/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Rajesh Sharma",
          phone: "+91 98101 22301",
          serviceType: "Plumbing",
          city: "Bengaluru",
          area: "Indiranagar",
          language: "Both",
        }),
      })
    );

    expect(res.status).toBe(201);
    expect(mockRpc).toHaveBeenCalledWith("admin_create_provider", {
      p_name: "Rajesh Sharma",
      p_phone: "+91 98101 22301",
      p_service_type: "Plumbing",
      p_city_area: "Indiranagar, Bengaluru",
      p_language: "Both",
      p_is_active: true,
    });
  });

  it("rejects duplicate provider submissions with 409", async () => {
    mockGetAuthenticatedAdmin.mockResolvedValueOnce(makeAdminAuth());
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { code: "23505", message: "DUPLICATE_PROVIDER" },
    });

    const res = await createProvider(
      new NextRequest("http://localhost/api/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Duplicate Name",
          phone: "+91 98101 22301",
          serviceType: "Plumbing",
          city: "Bengaluru",
          language: "English",
        }),
      })
    );

    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("DUPLICATE_PROVIDER");
  });

  it("rejects invalid phone numbers and tampered role fields with 400", async () => {
    mockGetAuthenticatedAdmin.mockResolvedValueOnce(makeAdminAuth());

    const res = await createProvider(
      new NextRequest("http://localhost/api/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "A",
          phone: "123",
          serviceType: "Plumbing",
          city: "B",
          language: "Both",
          role: "admin",
        }),
      })
    );

    expect(res.status).toBe(400);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("allows admin to edit a provider", async () => {
    mockGetAuthenticatedAdmin.mockResolvedValueOnce(makeAdminAuth());
    mockRpc.mockResolvedValueOnce({
      data: { ...sampleProvider, name: "Rajesh K. Sharma" },
      error: null,
    });

    const res = await updateProvider(
      new NextRequest(`http://localhost/api/providers/${PROVIDER_ID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Rajesh K. Sharma",
          phone: "+91 98101 22301",
          serviceType: "Plumbing",
          city: "Bengaluru",
          area: "HSR Layout",
          language: "Both",
        }),
      }),
      { params: Promise.resolve({ id: PROVIDER_ID }) }
    );

    expect(res.status).toBe(200);
    expect(mockRpc).toHaveBeenCalledWith("admin_update_provider", {
      p_provider_id: PROVIDER_ID,
      p_name: "Rajesh K. Sharma",
      p_phone: "+91 98101 22301",
      p_service_type: "Plumbing",
      p_city_area: "HSR Layout, Bengaluru",
      p_language: "Both",
    });
  });

  it("allows admin to deactivate and reactivate a provider", async () => {
    mockGetAuthenticatedAdmin.mockResolvedValueOnce(makeAdminAuth());
    mockRpc.mockResolvedValueOnce({
      data: { ...sampleProvider, is_active: false },
      error: null,
    });

    const deactivateRes = await toggleProviderStatus(
      new NextRequest(`http://localhost/api/providers/${PROVIDER_ID}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: false }),
      }),
      { params: Promise.resolve({ id: PROVIDER_ID }) }
    );
    expect(deactivateRes.status).toBe(200);
    expect((await deactivateRes.json()).provider.is_active).toBe(false);

    mockGetAuthenticatedAdmin.mockResolvedValueOnce(makeAdminAuth());
    mockRpc.mockResolvedValueOnce({
      data: { ...sampleProvider, is_active: true },
      error: null,
    });

    const activateRes = await toggleProviderStatus(
      new NextRequest(`http://localhost/api/providers/${PROVIDER_ID}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: true }),
      }),
      { params: Promise.resolve({ id: PROVIDER_ID }) }
    );
    expect(activateRes.status).toBe(200);
    expect((await activateRes.json()).provider.is_active).toBe(true);
  });

  it("blocks assigning deactivated providers and allows assigning reactivated ones", () => {
    const actor = { id: "staff-1", is_active: true };
    expect(() =>
      executeProviderAssignment({
        actor,
        request: sampleRequest,
        provider: { ...sampleProvider, is_active: false },
        assignmentId: "assign-1",
      })
    ).toThrowError(/Inactive providers cannot be assigned/i);

    const ok = executeProviderAssignment({
      actor,
      request: sampleRequest,
      provider: { ...sampleProvider, is_active: true },
      assignmentId: "assign-2",
    });
    expect(ok.updatedRequest.assigned_provider_id).toBe(PROVIDER_ID);
  });
});
