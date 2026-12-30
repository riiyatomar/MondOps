import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockRpc = vi.fn();
const mockGetAuthenticatedStaff = vi.fn();
const mockCreateServerSupabaseClient = vi.fn();
const mockFetchPaginatedRequests = vi.fn();
const mockFetchRequestDetail = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: () => mockCreateServerSupabaseClient(),
}));

vi.mock("@/lib/supabase/auth", () => ({
  getAuthenticatedStaff: () => mockGetAuthenticatedStaff(),
}));

vi.mock("@/lib/supabase/data", () => ({
  fetchPaginatedRequests: (...args: unknown[]) => mockFetchPaginatedRequests(...args),
  fetchRequestDetail: (...args: unknown[]) => mockFetchRequestDetail(...args),
}));

import { GET as listRequests, POST as createRequest } from "@/app/api/requests/route";
import { GET as getRequestDetail } from "@/app/api/requests/[id]/route";
import { PATCH as updateStatus } from "@/app/api/requests/[id]/status/route";
import { POST as assignProvider } from "@/app/api/requests/[id]/assign/route";

const VALID_REQUEST_ID = "22222222-2222-4222-8222-222222222201";
const VALID_PROVIDER_ID = "11111111-1111-4111-8111-111111111101";

function futureIsoDate(daysAhead = 3): string {
  return new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

describe("API Route Handlers — Security & Validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateServerSupabaseClient.mockResolvedValue({ rpc: mockRpc });
  });

  describe("POST /api/requests (public intake)", () => {
    it("creates a request with initial status 'new' and returns generated requestNumber", async () => {
      mockRpc.mockResolvedValueOnce({
        data: [
          {
            id: VALID_REQUEST_ID,
            request_number: "REQ-2026-0101",
            status: "new",
            created_at: "2026-12-31T00:00:00.000Z",
          },
        ],
        error: null,
      });

      const req = new NextRequest("http://localhost:3000/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Aarav Mehta",
          phone: "+91 98450 11001",
          serviceType: "Plumbing",
          cityArea: "Indiranagar, Bengaluru",
          preferredDate: futureIsoDate(2),
          language: "English",
          notes: "Kitchen leak",
        }),
      });

      const res = await createRequest(req);
      const body = await res.json();

      expect(res.status).toBe(201);
      expect(body.requestNumber).toBe("REQ-2026-0101");
      expect(body.status).toBe("new");
      expect(mockRpc).toHaveBeenCalledWith("create_service_request", {
        p_name: "Aarav Mehta",
        p_phone: "+91 98450 11001",
        p_service_type: "Plumbing",
        p_city_area: "Indiranagar, Bengaluru",
        p_preferred_date: futureIsoDate(2),
        p_language: "English",
        p_notes: "Kitchen leak",
      });
    });

    it("rejects client-supplied status/role tampering with 400", async () => {
      const req = new NextRequest("http://localhost:3000/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Aarav Mehta",
          phone: "+91 98450 11001",
          serviceType: "Plumbing",
          cityArea: "Indiranagar",
          preferredDate: futureIsoDate(2),
          language: "English",
          status: "closed",
          role: "staff",
        }),
      });

      const res = await createRequest(req);
      expect(res.status).toBe(400);
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("returns 400 for malformed JSON", async () => {
      const req = new NextRequest("http://localhost:3000/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not-json",
      });

      const res = await createRequest(req);
      expect(res.status).toBe(400);
    });

    it("returns 503 when Supabase is unconfigured", async () => {
      mockCreateServerSupabaseClient.mockResolvedValueOnce(null);

      const req = new NextRequest("http://localhost:3000/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Aarav Mehta",
          phone: "+91 98450 11001",
          serviceType: "Plumbing",
          cityArea: "Indiranagar",
          preferredDate: futureIsoDate(2),
          language: "English",
        }),
      });

      const res = await createRequest(req);
      expect(res.status).toBe(503);
    });
  });

  describe("Private staff endpoints enforce authentication & authorization", () => {
    it("blocks unauthenticated GET /api/requests with 401", async () => {
      mockGetAuthenticatedStaff.mockResolvedValueOnce({ status: "unauthenticated" });
      const res = await listRequests(
        new NextRequest("http://localhost:3000/api/requests")
      );
      expect(res.status).toBe(401);
      expect(mockFetchPaginatedRequests).not.toHaveBeenCalled();
    });

    it("blocks authenticated non-staff GET /api/requests with 403", async () => {
      mockGetAuthenticatedStaff.mockResolvedValueOnce({
        status: "forbidden",
        userEmail: "user@example.com",
      });
      const res = await listRequests(
        new NextRequest("http://localhost:3000/api/requests")
      );
      expect(res.status).toBe(403);
      expect(mockFetchPaginatedRequests).not.toHaveBeenCalled();
    });

    it("returns 400 for invalid UUID on GET /api/requests/[id]", async () => {
      mockGetAuthenticatedStaff.mockResolvedValueOnce({
        status: "authorized",
        supabase: { rpc: mockRpc },
      });
      const res = await getRequestDetail(
        new NextRequest("http://localhost:3000/api/requests/not-a-uuid"),
        { params: Promise.resolve({ id: "not-a-uuid" }) }
      );
      expect(res.status).toBe(400);
    });

    it("maps invalid RPC status transitions to 409 Conflict", async () => {
      mockRpc.mockResolvedValueOnce({
        data: null,
        error: { code: "P0001", message: "INVALID_STATUS_TRANSITION" },
      });
      mockGetAuthenticatedStaff.mockResolvedValueOnce({
        status: "authorized",
        supabase: { rpc: mockRpc },
      });

      const req = new NextRequest(
        `http://localhost:3000/api/requests/${VALID_REQUEST_ID}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "matched" }),
        }
      );

      const res = await updateStatus(req, {
        params: Promise.resolve({ id: VALID_REQUEST_ID }),
      });
      const body = await res.json();

      expect(res.status).toBe(409);
      expect(body.code).toBe("INVALID_STATUS_TRANSITION");
    });

    it("maps inactive provider assignment RPC error to 409 Conflict", async () => {
      mockRpc.mockResolvedValueOnce({
        data: null,
        error: { code: "P0001", message: "PROVIDER_INACTIVE" },
      });
      mockGetAuthenticatedStaff.mockResolvedValueOnce({
        status: "authorized",
        supabase: { rpc: mockRpc },
      });

      const req = new NextRequest(
        `http://localhost:3000/api/requests/${VALID_REQUEST_ID}/assign`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ providerId: VALID_PROVIDER_ID }),
        }
      );

      const res = await assignProvider(req, {
        params: Promise.resolve({ id: VALID_REQUEST_ID }),
      });
      const body = await res.json();

      expect(res.status).toBe(409);
      expect(body.code).toBe("PROVIDER_INACTIVE");
    });

    it("maps closed request reassignment RPC error to 409 Conflict", async () => {
      mockRpc.mockResolvedValueOnce({
        data: null,
        error: { code: "P0001", message: "REQUEST_CLOSED" },
      });
      mockGetAuthenticatedStaff.mockResolvedValueOnce({
        status: "authorized",
        supabase: { rpc: mockRpc },
      });

      const req = new NextRequest(
        `http://localhost:3000/api/requests/${VALID_REQUEST_ID}/assign`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ providerId: VALID_PROVIDER_ID }),
        }
      );

      const res = await assignProvider(req, {
        params: Promise.resolve({ id: VALID_REQUEST_ID }),
      });
      const body = await res.json();

      expect(res.status).toBe(409);
      expect(body.code).toBe("REQUEST_CLOSED");
    });

    it("does not leak internal database details on unexpected 500 errors", async () => {
      mockRpc.mockResolvedValueOnce({
        data: null,
        error: { code: "XX000", message: "secret internal postgres trace" },
      });
      mockGetAuthenticatedStaff.mockResolvedValueOnce({
        status: "authorized",
        supabase: { rpc: mockRpc },
      });

      const req = new NextRequest(
        `http://localhost:3000/api/requests/${VALID_REQUEST_ID}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "contacted" }),
        }
      );

      const res = await updateStatus(req, {
        params: Promise.resolve({ id: VALID_REQUEST_ID }),
      });
      const body = await res.json();

      expect(res.status).toBe(500);
      expect(body.code).toBe("DATABASE_ERROR");
      expect(JSON.stringify(body)).not.toContain("secret internal");
    });
  });
});
