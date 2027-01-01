import type {
  ProviderLanguage,
  RequestLanguage,
  RequestStatus,
  ServiceType,
} from "@/lib/constants";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AuditEventType =
  | "request_created"
  | "status_changed"
  | "provider_assigned";

export type StaffRole = "staff" | "admin";

export interface ProviderRow {
  id: string;
  name: string;
  phone: string;
  service_type: ServiceType;
  city_area: string;
  language: ProviderLanguage;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface ProviderCounts {
  total: number;
  active: number;
  inactive: number;
}

export interface StaffMemberRow {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  role: StaffRole;
  is_active: boolean;
  created_at: string;
}

export interface ServiceRequestRow {
  id: string;
  request_number: string;
  name: string;
  phone: string;
  service_type: ServiceType;
  city_area: string;
  preferred_date: string;
  language: RequestLanguage;
  notes: string | null;
  status: RequestStatus;
  assigned_provider_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssignmentRow {
  id: string;
  request_id: string;
  provider_id: string;
  assigned_by: string;
  assigned_at: string;
}

export interface StatusEventRow {
  id: string;
  request_id: string;
  event_type: AuditEventType;
  old_status: RequestStatus | null;
  new_status: RequestStatus | null;
  provider_id: string | null;
  actor_id: string | null;
  created_at: string;
  metadata: Record<string, unknown>;
}

export interface ServiceRequestWithProvider extends ServiceRequestRow {
  assigned_provider: Pick<
    ProviderRow,
    "id" | "name" | "phone" | "service_type" | "city_area" | "language" | "is_active"
  > | null;
}

export interface AssignmentHistoryItem extends AssignmentRow {
  provider: Pick<
    ProviderRow,
    "id" | "name" | "phone" | "service_type" | "city_area" | "is_active"
  > | null;
  staff: Pick<StaffMemberRow, "id" | "full_name" | "email"> | null;
}

export interface StatusEventItem extends StatusEventRow {
  provider: Pick<ProviderRow, "id" | "name"> | null;
  actor: Pick<StaffMemberRow, "id" | "full_name" | "email"> | null;
}

export interface RequestDetailPayload {
  request: ServiceRequestWithProvider;
  assignments: AssignmentHistoryItem[];
  events: StatusEventItem[];
  providers: ProviderRow[];
}

export interface PaginatedRequestsResult {
  items: ServiceRequestWithProvider[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  cities: string[];
}
