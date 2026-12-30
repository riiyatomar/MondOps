export const SERVICE_TYPES = [
  "Plumbing",
  "Electrical",
  "AC Repair",
  "Cleaning",
  "Carpentry",
  "Appliance Repair",
] as const;

export type ServiceType = (typeof SERVICE_TYPES)[number];

export const REQUEST_LANGUAGES = ["English", "Hindi"] as const;
export type RequestLanguage = (typeof REQUEST_LANGUAGES)[number];

export const PROVIDER_LANGUAGES = ["English", "Hindi", "Both"] as const;
export type ProviderLanguage = (typeof PROVIDER_LANGUAGES)[number];

export const REQUEST_STATUSES = [
  "new",
  "contacted",
  "matched",
  "closed",
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const STATUS_LABELS: Record<RequestStatus, string> = {
  new: "New",
  contacted: "Contacted",
  matched: "Matched",
  closed: "Closed",
};

export const STATUS_DESCRIPTIONS: Record<RequestStatus, string> = {
  new: "Awaiting initial outreach from operations staff.",
  contacted: "Customer contacted; ready to match with a provider.",
  matched: "Provider matched; awaiting service completion.",
  closed: "Request completed and permanently closed.",
};

/**
 * Strict forward-only lifecycle:
 * new -> contacted -> matched -> closed
 */
export const NEXT_ALLOWED_STATUS: Record<RequestStatus, RequestStatus | null> = {
  new: "contacted",
  contacted: "matched",
  matched: "closed",
  closed: null,
};

export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 50;
